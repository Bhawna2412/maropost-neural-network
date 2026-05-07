import "dotenv/config";
import { createServer } from "node:http";
import { classifyArtifacts } from "./artifactMapper.ts";
import { GalaxyClient } from "./galaxyClient.ts";
import {
  addIngestionJob,
  isQueueAvailable,
  startIngestionWorker,
  shutdownQueue,
  type IngestionJobData
} from "./queue/ingestionQueue.ts";
import { KnowledgeRepository } from "./repository.ts";
import type {
  ArtifactMappingResult,
  BranchId,
  ConnectorConfigRecord,
  IngestionPipelinePlanRecord,
  ManagedConfigRecord,
  MaropostProduct,
  ProductId,
  SourceArtifactRecord,
  TruthAssertionRecord,
  TruthConflictRecord,
  UatEvidenceRecord,
  UatJourneyRecord,
  UatRunRecord,
  UatTargetConfigRecord,
  UserRole,
  UatBrowserStep,
  UatEvidenceModality
} from "../../../packages/core/src/index.ts";

const port = Number.parseInt(process.env.PORT ?? "4310", 10);
const repository = new KnowledgeRepository();
const galaxyClient = new GalaxyClient();

// ---------------------------------------------------------------------------
// Response helpers
// ---------------------------------------------------------------------------

const sendJson = (response: import("node:http").ServerResponse, status: number, payload: unknown) => {
  response.writeHead(status, {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "content-type, authorization",
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, OPTIONS",
    "Content-Type": "application/json; charset=utf-8"
  });
  response.end(JSON.stringify(payload, null, 2));
};

const logIngestionStage = (event: {
  stage: string;
  connectorId?: string;
  runId?: string;
  productIds?: string[];
  mode?: "sync" | "queue";
  status?: string;
  message?: string;
}) => {
  console.log(
    JSON.stringify({
      area: "ingestion",
      ts: new Date().toISOString(),
      ...event
    })
  );
};

/** Standardised error envelope: { error, code, details? } */
const sendError = (
  response: import("node:http").ServerResponse,
  status: number,
  code: string,
  message: string,
  details?: unknown
) => {
  sendJson(response, status, { error: message, code, ...(details !== undefined ? { details } : {}) });
};

/** Wrap a list result with pagination metadata */
const paginated = <T>(items: T[], offset: number, limit: number) => ({
  items,
  meta: {
    offset,
    limit,
    count: items.length,
    hasMore: items.length >= limit
  }
});

// ---------------------------------------------------------------------------
// Auth placeholder
// ---------------------------------------------------------------------------

const ADMIN_TOKEN = process.env.ADMIN_TOKEN ?? null;

/**
 * Returns true if the request is authorised.
 * When ADMIN_TOKEN is not set, all requests are permitted (dev mode).
 * When set, write-mutating methods (POST / PATCH / PUT / DELETE) require
 * the header: Authorization: Bearer <ADMIN_TOKEN>
 */
const isAuthorised = (request: import("node:http").IncomingMessage): boolean => {
  if (!ADMIN_TOKEN) {
    return true; // open in dev — set ADMIN_TOKEN env var to enable enforcement
  }
  const method = request.method ?? "GET";
  if (method === "GET" || method === "OPTIONS" || method === "HEAD") {
    return true; // reads are public
  }
  const authHeader = request.headers.authorization ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
  return token === ADMIN_TOKEN;
};

const readJsonBody = async (request: import("node:http").IncomingMessage): Promise<Record<string, unknown>> =>
  new Promise((resolve, reject) => {
    let body = "";
    request.setEncoding("utf8");
    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) {
        reject(new Error("Request body is too large"));
        request.destroy();
      }
    });
    request.on("end", () => {
      if (!body.trim()) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(body) as unknown;
        resolve(parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {});
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    request.on("error", reject);
  });

const candidateStatuses = new Set(["candidate", "verified", "rejected"]);
const truthConflictStatuses = new Set(["open", "acknowledged", "resolved", "dismissed"]);

const reviewPayloadFromBody = (body: Record<string, unknown>) => {
  const status = typeof body.status === "string" ? body.status : "";
  if (!candidateStatuses.has(status)) {
    return null;
  }
  return {
    status: status as "candidate" | "verified" | "rejected",
    reviewedBy: typeof body.reviewedBy === "string" && body.reviewedBy.trim() ? body.reviewedBy.trim() : "admin",
    reviewNote: typeof body.reviewNote === "string" && body.reviewNote.trim() ? body.reviewNote.trim() : null
  };
};

const textBodyValue = (body: Record<string, unknown>, key: string) => (typeof body[key] === "string" ? body[key].trim() : "");
const optionalTextBodyValue = (body: Record<string, unknown>, key: string) => {
  const value = textBodyValue(body, key);
  return value ? value : null;
};
const generatedId = (prefix: string, label: string) =>
  `${prefix}-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 42) || Date.now().toString(36)}`;

const mappingResultFromBody = (
  artifactId: string,
  body: Record<string, unknown>,
  fallbackTitle = artifactId
): ArtifactMappingResult | null => {
  const mappingStatus = textBodyValue(body, "mappingStatus") as SourceArtifactRecord["mappingStatus"];
  if (!["unmapped", "mapped", "needs-review", "ignored"].includes(mappingStatus)) {
    return null;
  }
  const productId = optionalTextBodyValue(body, "productId") as ProductId | null;
  const moduleId = optionalTextBodyValue(body, "moduleId");
  const branchId = optionalTextBodyValue(body, "branchId") as BranchId | null;
  const mappingScope =
    (optionalTextBodyValue(body, "mappingScope") as SourceArtifactRecord["mappingScope"] | null) ??
    (mappingStatus === "ignored" ? "ignored" : productId ? "product" : "review");
  const ontologyPath = Array.isArray(body.ontologyPath)
    ? body.ontologyPath.filter((item) => typeof item === "string") as string[]
    : ["Maropost", productId ?? "Review Queue", branchId ?? "Unassigned", fallbackTitle];
  return {
    artifactId,
    productId,
    moduleId,
    branchId,
    mappingScope,
    mappingStatus,
    mappingConfidence: typeof body.mappingConfidence === "number" ? body.mappingConfidence : Number.parseFloat(textBodyValue(body, "mappingConfidence") || "0.9"),
    ontologyPath,
    rationale: textBodyValue(body, "rationale") || "Admin mapping update"
  };
};

const sourceArtifactFiltersFromUrl = (url: URL) => ({
  q: url.searchParams.get("q"),
  artifactType: url.searchParams.get("artifactType"),
  mappingStatus: url.searchParams.get("mappingStatus") as SourceArtifactRecord["mappingStatus"] | null,
  mappingScope: url.searchParams.get("mappingScope") as SourceArtifactRecord["mappingScope"] | null,
  connectorId: url.searchParams.get("connectorId"),
  sourceFamily: url.searchParams.get("sourceFamily") as SourceArtifactRecord["sourceFamily"] | null,
  productId: url.searchParams.get("productId") as SourceArtifactRecord["productId"],
  branchId: url.searchParams.get("branchId") as BranchId | null,
  moduleId: url.searchParams.get("moduleId"),
  sortBy: url.searchParams.get("sortBy") as "lastFetchedAt" | "discoveredAt" | "title" | "mappingStatus" | "mappingConfidence" | "artifactVersion" | "sourceFamily" | null,
  sortDirection: url.searchParams.get("sortDirection") as "asc" | "desc" | null
});

const productSummary = async () => {
  const state = await repository.getState();
  const sourceHealth = await repository.getSourceHealth();
  const featureTaskCounts = await repository.getFeatureTaskCounts();
  return {
    galaxyRoot: state.galaxyRoot,
    storageMode: state.storageMode,
    productCount: state.products.length,
    branchCount: state.products.reduce((sum, product) => sum + product.branches.length, 0),
    moduleCount: state.products.reduce((sum, product) => sum + product.modules.length, 0),
    uatEvidenceCount: state.uatEvidence.length,
    qualitySignalCount: state.qualitySignals.length,
    chunkCount: state.chunkCount,
    semanticRecordCount: (await repository.getSemanticCounts()).total,
    embeddingRecordCount: (await repository.getEmbeddingCounts()).total,
    featureCandidateCount: featureTaskCounts.featureCandidates,
    taskCandidateCount: featureTaskCounts.taskCandidates,
    relationshipCount: Object.values(state.relationshipCounts).reduce((sum, count) => sum + count, 0),
    connectorCount: state.connectorConfigs.length,
    sourceHealthCounts: sourceHealth.reduce<Record<string, number>>((counts, item) => {
      counts[item.health] = (counts[item.health] ?? 0) + 1;
      return counts;
    }, {})
  };
};

const runConnectorDiscovery = async (connector: ConnectorConfigRecord, options: { includeArtifacts?: boolean } = {}) => {
  const run = await repository.createIngestionRun(connector.id);
  logIngestionStage({
    stage: "discovery-start",
    connectorId: connector.id,
    runId: run.id,
    productIds: connector.productIds,
    mode: "sync"
  });
  try {
    const artifacts = await galaxyClient.discover(connector);
    run.discoveredCount = artifacts.length;
    run.storedCount = await repository.storeSourceArtifacts(artifacts);
    run.status = artifacts.length > 0 ? "success" : "warning";
    run.finishedAt = new Date().toISOString();
    const finishedRun = await repository.finishIngestionRun(run);
    logIngestionStage({
      stage: "discovery-finish",
      connectorId: connector.id,
      runId: finishedRun.id,
      status: finishedRun.status,
      productIds: connector.productIds,
      mode: "sync"
    });
    return {
      connectorId: connector.id,
      sourceFamily: connector.sourceFamily,
      status: finishedRun.status,
      run: finishedRun,
      ...(options.includeArtifacts ? { artifacts } : {})
    };
  } catch (error) {
    run.status = "failed";
    run.finishedAt = new Date().toISOString();
    run.error = error instanceof Error ? error.message : "Unknown ingestion error";
    const failedRun = await repository.finishIngestionRun(run);
    logIngestionStage({
      stage: "discovery-failed",
      connectorId: connector.id,
      runId: failedRun.id,
      status: "failed",
      productIds: connector.productIds,
      mode: "sync",
      message: failedRun.error ?? "unknown discovery error"
    });
    return {
      connectorId: connector.id,
      sourceFamily: connector.sourceFamily,
      status: "failed" as const,
      run: failedRun,
      error: failedRun.error
    };
  }
};

const runPostIngestionPipeline = async (scope: { connectorIds: string[]; sourceFamilies: ConnectorConfigRecord["sourceFamily"][]; productIds: ProductId[] }) => {
  const classifyRun = classifyArtifacts(await repository.getSourceArtifacts({ limit: 1000 }));
  const updated = await repository.updateArtifactMappings(classifyRun.results);
  const chunkingRun = await repository.chunkMappedArtifacts();
  const semanticRun = await repository.processChunkSemantics();
  const featureTaskRun = await repository.processFeatureTaskCandidates();
  const embeddingRun = await repository.processChunkEmbeddings();
  const linkGraphRun = await repository.buildLinkGraphFromArtifacts();
  const gapAnalysisRun = await repository.runGapAnalysis();
  const truthGovernanceRun = await repository.processTruthGovernance();
  return {
    scope,
    classify: { ...classifyRun, updated },
    chunking: chunkingRun,
    semantics: semanticRun,
    featureTasks: featureTaskRun,
    embeddings: embeddingRun,
    linkGraph: linkGraphRun,
    gapAnalysis: gapAnalysisRun,
    truthGovernance: truthGovernanceRun
  };
};

const connectorSelectionFromBody = (connectors: ConnectorConfigRecord[], body: Record<string, unknown>) => {
  const connectorIds = Array.isArray(body.connectorIds) ? body.connectorIds.filter((item): item is string => typeof item === "string") : [];
  const sourceFamilies = Array.isArray(body.sourceFamilies)
    ? body.sourceFamilies.filter((item): item is ConnectorConfigRecord["sourceFamily"] => typeof item === "string")
    : [];
  const productIds = Array.isArray(body.productIds) ? body.productIds.filter((item): item is ProductId => typeof item === "string") : [];
  const includePaused = body.includePaused === true;
  const includeDraft = body.includeDraft === true;
  const includeDisabled = body.includeDisabled === true;
  const selected = connectors.flatMap((connector) => {
    if (connectorIds.length > 0 && !connectorIds.includes(connector.id)) {
      return [];
    }
    if (sourceFamilies.length > 0 && !sourceFamilies.includes(connector.sourceFamily)) {
      return [];
    }
    const scopedProductIds =
      productIds.length > 0
        ? connector.productIds.filter((productId) => productIds.includes(productId))
        : connector.productIds;
    if (productIds.length > 0 && scopedProductIds.length === 0) {
      return [];
    }
    if (connectorIds.length > 0) {
      return [{ ...connector, productIds: scopedProductIds }];
    }
    if (!includeDisabled && !connector.enabled) {
      return [];
    }
    if (connector.state === "draft" && !includeDraft) {
      return [];
    }
    if (connector.state === "paused" && !includePaused) {
      return [];
    }
    return connector.state === "enabled" || includeDraft || includePaused ? [{ ...connector, productIds: scopedProductIds }] : [];
  });
  return { selected, connectorIds, sourceFamilies, productIds };
};

const scopeConnectorFromBody = (connector: ConnectorConfigRecord, body: Record<string, unknown>): ConnectorConfigRecord => {
  const productIds = Array.isArray(body.productIds) ? body.productIds.filter((item): item is ProductId => typeof item === "string") : [];
  if (productIds.length === 0) {
    return connector;
  }
  return {
    ...connector,
    productIds: connector.productIds.filter((productId) => productIds.includes(productId))
  };
};

const pipelineStages: IngestionPipelinePlanRecord["downstreamStages"] = [
  { id: "classify", label: "Classification", purpose: "Apply ontology mapping rules to raw source artifacts." },
  { id: "chunk", label: "Chunking", purpose: "Create evidence-backed chunks from mapped artifacts." },
  { id: "semantics", label: "Semantic Processing", purpose: "Extract intents, topics, entities, roles, features, and tasks." },
  { id: "feature-task-candidates", label: "Feature/Task Candidates", purpose: "Promote semantic signals into reviewable feature and task records." },
  { id: "embeddings", label: "Embeddings", purpose: "Prepare chunks for hybrid semantic retrieval." },
  { id: "link-graph", label: "Link Graph", purpose: "Materialize canonical, related, cross-product, and source relationships." },
  { id: "gap-analysis", label: "Gap Analysis", purpose: "Generate coverage, freshness, weak-evidence, and mapping review signals." },
  { id: "truth-governance", label: "Truth Governance", purpose: "Create truth assertions and conflicts from evidence and gap signals." }
];

const buildIngestionPipelinePlan = (connectors: ConnectorConfigRecord[], body: Record<string, unknown>): IngestionPipelinePlanRecord => {
  const { selected, connectorIds, sourceFamilies, productIds } = connectorSelectionFromBody(connectors, body);
  const selectedIds = new Set(selected.map((connector) => connector.id));
  const skippedConnectors = connectors
    .filter((connector) => !selectedIds.has(connector.id))
    .map((connector) => {
      const reason =
        connectorIds.length > 0 && !connectorIds.includes(connector.id)
          ? "Connector was not requested by connectorIds."
          : sourceFamilies.length > 0 && !sourceFamilies.includes(connector.sourceFamily)
            ? "Connector source family was not requested."
            : productIds.length > 0 && connector.productIds.every((productId) => !productIds.includes(productId))
              ? "Connector has no overlap with requested productIds."
            : !connector.enabled
              ? "Connector is disabled."
              : connector.state === "draft"
                ? "Connector is still draft."
                : connector.state === "paused"
                  ? "Connector is paused."
                  : connector.state === "failed"
                    ? "Connector is marked failed."
                    : "Connector was not selected.";
      return {
        connectorId: connector.id,
        label: connector.label,
        sourceFamily: connector.sourceFamily,
        reason
      };
    });
  const warnings = [
    ...(selected.length === 0 ? ["No connectors selected."] : []),
    ...selected.filter((connector) => connector.lastStatus === "failed").map((connector) => `${connector.label} last failed and should be reviewed before running.`),
    ...selected.filter((connector) => connector.state !== "enabled").map((connector) => `${connector.label} is ${connector.state}.`),
    ...selected.filter((connector) => connector.productIds.length === 0).map((connector) => `${connector.label} has no configured product scope.`)
  ];
  return {
    generatedAt: new Date().toISOString(),
    requestedScope: {
      connectorIds,
      sourceFamilies,
      productIds
    },
    selectedCount: selected.length,
    selectedConnectors: selected.map((connector) => ({
      connectorId: connector.id,
      label: connector.label,
      sourceFamily: connector.sourceFamily,
      state: connector.state,
      enabled: connector.enabled,
      productIds: connector.productIds,
      lastRunAt: connector.lastRunAt,
      lastStatus: connector.lastStatus
    })),
    skippedConnectors,
    downstreamStages: pipelineStages,
    warnings,
    nextAction:
      selected.length === 0
        ? "Select at least one enabled connector before running ingestion."
        : "POST the same selection to /api/ingestion/pipeline to execute discovery and downstream processing."
  };
};

const handleRequest = async (request: import("node:http").IncomingMessage, response: import("node:http").ServerResponse) => {
  if (!request.url || !request.method) {
    sendError(response, 400, "BAD_REQUEST", "Bad request");
    return;
  }

  if (request.method === "OPTIONS") {
    sendJson(response, 204, null);
    return;
  }

  if (!isAuthorised(request)) {
    sendError(response, 401, "UNAUTHORIZED", "Valid Authorization: Bearer <token> header required for write operations");
    return;
  }

  const url = new URL(request.url, `http://${request.headers.host ?? "127.0.0.1"}`);
  const path = url.pathname.replace(/\/$/, "") || "/";
  const state = await repository.getState();

  if (path === "/health" && request.method === "GET") {
    sendJson(response, 200, { status: "ok", service: "maropost-neural-network-api", ...(await productSummary()) });
    return;
  }

  if (path === "/api/overview" && request.method === "GET") {
    sendJson(response, 200, await productSummary());
    return;
  }

  if (path === "/api/bootstrap" && request.method === "GET") {
    sendJson(response, 200, state);
    return;
  }

  if (path === "/api/products" && request.method === "GET") {
    sendJson(response, 200, state.products);
    return;
  }

  const productAdminMatch = path.match(/^\/api\/products\/([^/]+)$/);
  if (productAdminMatch && request.method === "PATCH") {
    const body = await readJsonBody(request);
    const product = await repository.updateProductShell(productAdminMatch[1] as ProductId, {
      label: optionalTextBodyValue(body, "label") ?? undefined,
      galaxyHubUrl: optionalTextBodyValue(body, "galaxyHubUrl") ?? undefined,
      description: optionalTextBodyValue(body, "description") ?? undefined,
      status: optionalTextBodyValue(body, "status") as MaropostProduct["status"] | undefined,
      shellType: optionalTextBodyValue(body, "shellType") as MaropostProduct["shellType"] | undefined,
      visibilityStatus: optionalTextBodyValue(body, "visibilityStatus") as MaropostProduct["visibilityStatus"] | undefined
    });
    sendJson(response, product ? 200 : 404, product ?? { error: "Product not found" });
    return;
  }

  const productMatch = path.match(/^\/api\/products\/([^/]+)$/);
  if (productMatch && request.method === "GET") {
    const product = state.products.find((item) => item.id === productMatch[1]);
    sendJson(response, product ? 200 : 404, product ?? { error: "Product not found", code: "NOT_FOUND" });
    return;
  }

  const productBranchModulesMatch = path.match(/^\/api\/products\/([^/]+)\/branch-modules$/);
  if (productBranchModulesMatch && request.method === "GET") {
    const payload = await repository.getProductBranchModuleLinks(productBranchModulesMatch[1] as ProductId);
    sendJson(
      response,
      payload ? 200 : 404,
      payload ?? { error: "Product not found", code: "NOT_FOUND" }
    );
    return;
  }

  const productBranchAdminMatch = path.match(/^\/api\/products\/([^/]+)\/branches\/([^/]+)$/);
  if (productBranchAdminMatch && (request.method === "PUT" || request.method === "PATCH")) {
    const body = await readJsonBody(request);
    const branch = await repository.upsertProductBranch(productBranchAdminMatch[1] as ProductId, {
      id: productBranchAdminMatch[2] as BranchId,
      label: textBodyValue(body, "label") || productBranchAdminMatch[2],
      sourceFamily: (textBodyValue(body, "sourceFamily") || "galaxy-help") as MaropostProduct["branches"][number]["sourceFamily"],
      evidenceTier: (textBodyValue(body, "evidenceTier") || "tier-1") as MaropostProduct["branches"][number]["evidenceTier"],
      purpose: textBodyValue(body, "purpose") || "Managed source branch.",
      hubUrlPattern: textBodyValue(body, "hubUrlPattern") || "/",
      configured: typeof body.configured === "boolean" ? body.configured : true,
      discoveredCount: 0,
      health: (textBodyValue(body, "health") || "healthy") as MaropostProduct["branches"][number]["health"]
    });
    sendJson(response, branch ? 200 : 404, branch ?? { error: "Product not found" });
    return;
  }

  const productModuleAdminMatch = path.match(/^\/api\/products\/([^/]+)\/modules\/([^/]+)$/);
  if (productModuleAdminMatch && (request.method === "PUT" || request.method === "PATCH")) {
    const body = await readJsonBody(request);
    const module = await repository.upsertProductModule(productModuleAdminMatch[1] as ProductId, {
      id: productModuleAdminMatch[2],
      label: textBodyValue(body, "label") || productModuleAdminMatch[2],
      description: textBodyValue(body, "description") || "Managed product module."
    });
    sendJson(response, module ? 200 : 404, module ?? { error: "Product not found" });
    return;
  }

  const productKnowledgeMatch = path.match(/^\/api\/products\/([^/]+)\/knowledge$/);
  if (productKnowledgeMatch && request.method === "GET") {
    const productKnowledge = await repository.getProductKnowledge(productKnowledgeMatch[1] as ProductId);
    sendJson(response, productKnowledge ? 200 : 404, productKnowledge ?? { error: "Product not found" });
    return;
  }

  if (path === "/api/branches" && request.method === "GET") {
    sendJson(
      response,
      200,
      state.products.flatMap((product) =>
        product.branches.map((branch) => ({
          ...branch,
          productId: product.id,
          productLabel: product.label,
          resolvedHubUrl: branch.hubUrlPattern.startsWith("/")
            ? `${state.galaxyRoot.replace(/\/$/, "")}${branch.hubUrlPattern}`
            : branch.hubUrlPattern
        }))
      )
    );
    return;
  }

  if (path === "/api/evidence/uat" && request.method === "GET") {
    sendJson(response, 200, await repository.getUatEvidence());
    return;
  }

  if (path === "/api/uat/targets" && request.method === "GET") {
    sendJson(response, 200, await repository.getUatTargets());
    return;
  }

  if (path === "/api/uat/targets" && request.method === "POST") {
    const body = await readJsonBody(request);
    const productId = textBodyValue(body, "productId") as ProductId;
    const label = textBodyValue(body, "label");
    const baseUrl = textBodyValue(body, "baseUrl");
    if (!productId || !label || !baseUrl) {
      sendJson(response, 400, { error: "Expected productId, label, and baseUrl" });
      return;
    }
    const target = await repository.upsertUatTarget({
      id: textBodyValue(body, "id") || generatedId("uat-target", `${productId}-${label}`),
      productId,
      moduleId: optionalTextBodyValue(body, "moduleId"),
      label,
      baseUrl,
      environment: (textBodyValue(body, "environment") || "uat") as UatTargetConfigRecord["environment"],
      authStrategy: (textBodyValue(body, "authStrategy") || "credential-ref") as UatTargetConfigRecord["authStrategy"],
      credentialRef: optionalTextBodyValue(body, "credentialRef"),
      crawlScope: body.crawlScope && typeof body.crawlScope === "object" && !Array.isArray(body.crawlScope) ? (body.crawlScope as Record<string, unknown>) : {},
      status: (textBodyValue(body, "status") || "draft") as UatTargetConfigRecord["status"],
      credentialSchema: body.credentialSchema && typeof body.credentialSchema === "object" && !Array.isArray(body.credentialSchema) ? (body.credentialSchema as any) : null
    });
    sendJson(response, 200, target);
    return;
  }

  if (path === "/api/uat/journeys" && request.method === "GET") {
    sendJson(response, 200, await repository.getUatJourneys());
    return;
  }

  if (path === "/api/uat/journeys" && request.method === "POST") {
    const body = await readJsonBody(request);
    const targetId = textBodyValue(body, "targetId");
    const productId = textBodyValue(body, "productId") as ProductId;
    const feature = textBodyValue(body, "feature");
    const task = textBodyValue(body, "task");
    const startUrl = textBodyValue(body, "startUrl");
    if (!targetId || !productId || !feature || !task || !startUrl) {
      sendJson(response, 400, { error: "Expected targetId, productId, feature, task, and startUrl" });
      return;
    }
    const journey = await repository.upsertUatJourney({
      id: textBodyValue(body, "id") || generatedId("uat-journey", `${productId}-${feature}-${task}`),
      targetId,
      productId,
      moduleId: optionalTextBodyValue(body, "moduleId"),
      feature,
      task,
      role: (textBodyValue(body, "role") || "admin") as UserRole,
      startUrl,
      uiPath: textBodyValue(body, "uiPath") || startUrl,
      expectedOutcome: textBodyValue(body, "expectedOutcome") || "Observed behavior matches configured journey expectation.",
      crawlDepth: Number.parseInt(textBodyValue(body, "crawlDepth") || "2", 10),
      status: (textBodyValue(body, "status") || "draft") as UatJourneyRecord["status"],
      browserPayload: Array.isArray(body.browserPayload) ? (body.browserPayload as UatBrowserStep[]) : null,
      automationStatus: (textBodyValue(body, "automationStatus") || "not-automated") as UatJourneyRecord["automationStatus"]
    });
    sendJson(response, 200, journey);
    return;
  }

  const uatJourneyBrowserPayloadMatch = path.match(/^\/api\/uat\/journeys\/([^/]+)\/browser-payload$/);
  if (uatJourneyBrowserPayloadMatch && request.method === "PATCH") {
    const journeyId = decodeURIComponent(uatJourneyBrowserPayloadMatch[1]);
    const body = await readJsonBody(request);
    const steps = Array.isArray(body.steps) ? body.steps as UatBrowserStep[] : null;
    const automationStatus = typeof body.automationStatus === "string" ? body.automationStatus as UatJourneyRecord["automationStatus"] : undefined;
    const journeys = await repository.getUatJourneys();
    const existing = journeys.find((j) => j.id === journeyId);
    if (!existing) {
      sendError(response, 404, "NOT_FOUND", "UAT journey not found");
      return;
    }
    const updated = await repository.upsertUatJourney({
      ...existing,
      browserPayload: steps ?? existing.browserPayload,
      automationStatus: automationStatus ?? existing.automationStatus
    });
    sendJson(response, 200, updated);
    return;
  }

  if (path === "/api/uat/runs" && request.method === "GET") {
    sendJson(response, 200, await repository.getUatRuns());
    return;
  }

  if (path === "/api/uat/runs" && request.method === "POST") {
    const body = await readJsonBody(request);
    const targetId = textBodyValue(body, "targetId");
    if (!targetId) {
      sendJson(response, 400, { error: "Expected targetId" });
      return;
    }
    const run: UatRunRecord = await repository.createUatRun({
      targetId,
      journeyId: optionalTextBodyValue(body, "journeyId"),
      metadata: body.metadata && typeof body.metadata === "object" && !Array.isArray(body.metadata) ? (body.metadata as Record<string, unknown>) : { queuedBy: "admin" }
    });
    sendJson(response, 200, run);
    return;
  }

  if (path === "/api/uat/observations" && request.method === "GET") {
    const productId = url.searchParams.get("productId") as ProductId | null;
    const limit = Number.parseInt(url.searchParams.get("limit") ?? "20", 10);
    const offset = Number.parseInt(url.searchParams.get("offset") ?? "0", 10);
    const all = await repository.getUatEvidence();
    const filtered = productId ? all.filter((o) => o.productId === productId) : all;
    const page = filtered.slice(offset, offset + limit);
    sendJson(response, 200, { items: page, total: filtered.length, limit, offset });
    return;
  }

  // Compatibility aliases used by planning handoff and older tooling.
  if ((path === "/api/uat-evidence" || path === "/api/evidence-records") && request.method === "GET") {
    const productId = url.searchParams.get("productId") as ProductId | null;
    const all = await repository.getUatEvidence();
    const filtered = productId ? all.filter((o) => o.productId === productId) : all;
    sendJson(response, 200, filtered);
    return;
  }

  if (path === "/api/uat/observations" && request.method === "POST") {
    const body = await readJsonBody(request);
    const productId = textBodyValue(body, "productId") as ProductId;
    const moduleId = textBodyValue(body, "moduleId");
    const feature = textBodyValue(body, "feature");
    const task = textBodyValue(body, "task");
    if (!productId || !moduleId || !feature || !task) {
      sendJson(response, 400, { error: "Expected productId, moduleId, feature, and task" });
      return;
    }
    const observation = await repository.createUatObservation({
      id: textBodyValue(body, "id") || generatedId("uat", `${productId}-${moduleId}-${feature}-${task}-${Date.now()}`),
      productId,
      moduleId,
      feature,
      task,
      role: (textBodyValue(body, "role") || "admin") as UserRole,
      uiPath: textBodyValue(body, "uiPath") || "Unspecified",
      environment: (textBodyValue(body, "environment") || "uat") as UatEvidenceRecord["environment"],
      buildVersion: textBodyValue(body, "buildVersion") || "unknown",
      observedBehavior: textBodyValue(body, "observedBehavior") || "Observation captured without detailed notes.",
      expectedBehavior: textBodyValue(body, "expectedBehavior") || "Expected behavior not specified.",
      result: (textBodyValue(body, "result") || "unknown") as UatEvidenceRecord["result"],
      reviewStatus: (textBodyValue(body, "reviewStatus") || "unreviewed") as UatEvidenceRecord["reviewStatus"],
      freshness: (textBodyValue(body, "freshness") || "unknown") as UatEvidenceRecord["freshness"],
      sourceUrl: optionalTextBodyValue(body, "sourceUrl"),
      runId: optionalTextBodyValue(body, "runId"),
      modality: body.modality && typeof body.modality === "object" && !Array.isArray(body.modality)
        ? (body.modality as UatEvidenceModality)
        : null
    });
    sendJson(response, observation ? 200 : 500, observation ?? { error: "Failed to save UAT observation" });
    return;
  }

  if (path === "/api/quality-signals" && request.method === "GET") {
    sendJson(response, 200, state.qualitySignals);
    return;
  }

  if ((path === "/api/gap-analysis/signals" || path === "/api/knowledge-quality/signals") && request.method === "GET") {
    sendJson(response, 200, await repository.getQualitySignals());
    return;
  }

  if (path === "/api/gap-analysis" && request.method === "GET") {
    sendJson(response, 200, await repository.getQualitySignals());
    return;
  }

  if (path === "/api/truth/assertions" && request.method === "GET") {
    sendJson(
      response,
      200,
      await repository.getTruthAssertions({
        productId: url.searchParams.get("productId") as ProductId | null,
        moduleId: url.searchParams.get("moduleId"),
        status: url.searchParams.get("status") as TruthAssertionRecord["status"] | null,
        limit: Number.parseInt(url.searchParams.get("limit") ?? "50", 10)
      })
    );
    return;
  }

  if (path === "/api/truth/conflicts" && request.method === "GET") {
    sendJson(
      response,
      200,
      await repository.getTruthConflicts({
        productId: url.searchParams.get("productId") as ProductId | null,
        moduleId: url.searchParams.get("moduleId"),
        status: url.searchParams.get("status") as TruthConflictRecord["status"] | null,
        limit: Number.parseInt(url.searchParams.get("limit") ?? "50", 10)
      })
    );
    return;
  }

  const truthConflictStatusMatch = path.match(/^\/api\/truth\/conflicts\/([^/]+)\/status$/);
  if (truthConflictStatusMatch && request.method === "PATCH") {
    const body = await readJsonBody(request);
    const status = textBodyValue(body, "status") as TruthConflictRecord["status"];
    if (!truthConflictStatuses.has(status)) {
      sendJson(response, 400, { error: "Expected status to be one of open, acknowledged, resolved, dismissed" });
      return;
    }
    const conflict = await repository.updateTruthConflictStatus(decodeURIComponent(truthConflictStatusMatch[1]), {
      status,
      reviewedBy: textBodyValue(body, "reviewedBy") || "admin",
      reviewNote: optionalTextBodyValue(body, "reviewNote")
    });
    sendJson(response, conflict ? 200 : 404, conflict ?? { error: "Truth conflict not found" });
    return;
  }

  if (path === "/api/endpoints" && request.method === "GET") {
    sendJson(response, 200, state.apiEndpointRegistry);
    return;
  }

  if (path === "/api/config" && request.method === "GET") {
    sendJson(response, 200, await repository.getManagedConfigs());
    return;
  }

  if (path === "/api/config" && request.method === "POST") {
    const body = await readJsonBody(request);
    const id = textBodyValue(body, "id");
    const area = textBodyValue(body, "area") as ManagedConfigRecord["area"];
    const label = textBodyValue(body, "label");
    if (!id || !area || !label) {
      sendJson(response, 400, { error: "Expected id, area, and label" });
      return;
    }
    const configInput: Omit<ManagedConfigRecord, "updatedAt"> & { changeNote?: string | null } = {
      id,
      area,
      label,
      state: (textBodyValue(body, "state") || "draft") as ManagedConfigRecord["state"],
      version: Number.parseInt(textBodyValue(body, "version") || "1", 10),
      config: body.config && typeof body.config === "object" && !Array.isArray(body.config) ? (body.config as Record<string, unknown>) : {},
      updatedBy: textBodyValue(body, "updatedBy") || "admin",
      changeNote: optionalTextBodyValue(body, "changeNote")
    };
    const config = await repository.upsertManagedConfig(configInput as any);
    sendJson(response, 200, config);
    return;
  }

  // ── /api/configs (plural alias + draft/publish workflow) ──────────────────

  if (path === "/api/configs" && request.method === "GET") {
    sendJson(response, 200, await repository.getManagedConfigs());
    return;
  }

  /** Roadmap/handoff name for the same managed configuration list as `GET /api/configs`. */
  if (path === "/api/managed-configs" && request.method === "GET") {
    sendJson(response, 200, await repository.getManagedConfigs());
    return;
  }

  if (path === "/api/configs/draft" && request.method === "POST") {
    const body = await readJsonBody(request);
    const id = textBodyValue(body, "id");
    const area = textBodyValue(body, "area") as ManagedConfigRecord["area"];
    const label = textBodyValue(body, "label");
    if (!id || !area || !label) {
      sendJson(response, 400, { error: "Expected id, area, and label", code: "MISSING_FIELDS" });
      return;
    }
    const configInput: Omit<ManagedConfigRecord, "updatedAt"> & { changeNote?: string | null } = {
      id,
      area,
      label,
      state: "draft",
      version: Number.parseInt(textBodyValue(body, "version") || "1", 10),
      config: body.config && typeof body.config === "object" && !Array.isArray(body.config) ? (body.config as Record<string, unknown>) : {},
      updatedBy: textBodyValue(body, "updatedBy") || "admin",
      changeNote: null
    };
    const config = await repository.upsertManagedConfig(configInput as any);
    sendJson(response, 200, config);
    return;
  }

  if (path === "/api/configs/publish" && request.method === "POST") {
    const body = await readJsonBody(request);
    const id = textBodyValue(body, "id");
    const area = textBodyValue(body, "area") as ManagedConfigRecord["area"];
    const label = textBodyValue(body, "label");
    const changeNote = textBodyValue(body, "changeNote");
    if (!id || !area || !label) {
      sendJson(response, 400, { error: "Expected id, area, and label", code: "MISSING_FIELDS" });
      return;
    }
    if (!changeNote || changeNote.trim().length === 0) {
      sendJson(response, 400, {
        error: "A changeNote is required when publishing a configuration.",
        code: "CHANGE_NOTE_REQUIRED"
      });
      return;
    }
    const configInput: Omit<ManagedConfigRecord, "updatedAt"> & { changeNote?: string | null } = {
      id,
      area,
      label,
      state: "published",
      version: Number.parseInt(textBodyValue(body, "version") || "1", 10),
      config: body.config && typeof body.config === "object" && !Array.isArray(body.config) ? (body.config as Record<string, unknown>) : {},
      updatedBy: textBodyValue(body, "updatedBy") || "admin",
      changeNote: changeNote.trim()
    };
    const config = await repository.upsertManagedConfig(configInput as any);
    sendJson(response, 200, config);
    return;
  }

  if (path === "/api/connectors" && request.method === "GET") {
    sendJson(response, 200, await repository.getConnectorConfigs());
    return;
  }

  if (path === "/api/connectors" && request.method === "POST") {
    const body = await readJsonBody(request);
    const id = textBodyValue(body, "id");
    const label = textBodyValue(body, "label");
    const baseUrl = textBodyValue(body, "baseUrl");
    if (!id || !label || !baseUrl) {
      sendJson(response, 400, { error: "Expected id, label, and baseUrl" });
      return;
    }
    const connector = await repository.upsertConnectorConfig({
      id,
      sourceFamily: (textBodyValue(body, "sourceFamily") || "galaxy-help") as ConnectorConfigRecord["sourceFamily"],
      label,
      baseUrl,
      authType: (textBodyValue(body, "authType") || "bearer") as ConnectorConfigRecord["authType"],
      state: (textBodyValue(body, "state") || "draft") as ConnectorConfigRecord["state"],
      enabled: typeof body.enabled === "boolean" ? body.enabled : false,
      productIds: Array.isArray(body.productIds) ? (body.productIds.filter((item) => typeof item === "string") as ProductId[]) : [],
      schedule: textBodyValue(body, "schedule") || "manual",
      lastRunAt: null,
      lastStatus: "never-run"
    });
    sendJson(response, 200, connector);
    return;
  }

  const connectorAdminMatch = path.match(/^\/api\/connectors\/([^/]+)$/);
  if (connectorAdminMatch && request.method === "PATCH") {
    const body = await readJsonBody(request);
    const connector = await repository.updateConnectorConfig(connectorAdminMatch[1], {
      sourceFamily: optionalTextBodyValue(body, "sourceFamily") as ConnectorConfigRecord["sourceFamily"] | undefined,
      label: optionalTextBodyValue(body, "label") ?? undefined,
      baseUrl: optionalTextBodyValue(body, "baseUrl") ?? undefined,
      authType: optionalTextBodyValue(body, "authType") as ConnectorConfigRecord["authType"] | undefined,
      state: optionalTextBodyValue(body, "state") as ConnectorConfigRecord["state"] | undefined,
      enabled: typeof body.enabled === "boolean" ? body.enabled : undefined,
      productIds: Array.isArray(body.productIds) ? (body.productIds.filter((item) => typeof item === "string") as ProductId[]) : undefined,
      schedule: optionalTextBodyValue(body, "schedule") ?? undefined,
      changedBy: optionalTextBodyValue(body, "changedBy"),
      changeNote: optionalTextBodyValue(body, "changeNote")
    } as Record<string, unknown>);
    sendJson(response, connector ? 200 : 404, connector ?? { error: "Connector not found" });
    return;
  }

  const configAuditMatch = path.match(/^\/api\/configs\/([^/]+)\/audit-events$/);
  if (configAuditMatch && request.method === "GET") {
    const limit = Number.parseInt(url.searchParams.get("limit") ?? "50", 10);
    sendJson(response, 200, await repository.getGovernanceAuditEvents({
      entityId: decodeURIComponent(configAuditMatch[1]),
      entityType: "managed-config",
      limit
    }));
    return;
  }

  const connectorAuditMatch = path.match(/^\/api\/connectors\/([^/]+)\/audit-events$/);
  if (connectorAuditMatch && request.method === "GET") {
    const limit = Number.parseInt(url.searchParams.get("limit") ?? "50", 10);
    sendJson(response, 200, await repository.getGovernanceAuditEvents({
      entityId: decodeURIComponent(connectorAuditMatch[1]),
      entityType: "connector",
      limit
    }));
    return;
  }

  if (path === "/api/governance/audit-events" && request.method === "GET") {
    const limit = Number.parseInt(url.searchParams.get("limit") ?? "50", 10);
    const entityType = url.searchParams.get("entityType") as "managed-config" | "connector" | null;
    sendJson(response, 200, await repository.getGovernanceAuditEvents({ entityType: entityType ?? undefined, limit }));
    return;
  }

  if (path === "/api/ingestion/runs" && request.method === "GET") {
    sendJson(
      response,
      200,
      await repository.getIngestionRuns({
        connectorId: url.searchParams.get("connectorId"),
        limit: Number.parseInt(url.searchParams.get("limit") ?? "50", 10)
      })
    );
    return;
  }

  const connectorRunsMatch = path.match(/^\/api\/connectors\/([^/]+)\/runs$/);
  if (connectorRunsMatch && request.method === "GET") {
    sendJson(
      response,
      200,
      await repository.getIngestionRuns({
        connectorId: connectorRunsMatch[1],
        limit: Number.parseInt(url.searchParams.get("limit") ?? "25", 10)
      })
    );
    return;
  }

  if (path === "/api/source-coverage" && request.method === "GET") {
    sendJson(response, 200, await repository.getSourceCoverage());
    return;
  }

  if (path === "/api/source-coverage/blockers" && request.method === "GET") {
    sendJson(response, 200, await repository.getSourceCoverageBlockers());
    return;
  }

  if (path === "/api/source-health" && request.method === "GET") {
    sendJson(response, 200, await repository.getSourceHealth());
    return;
  }

  if (path === "/api/operations/snapshot" && request.method === "GET") {
    sendJson(response, 200, await repository.getOperationsSnapshot());
    return;
  }

  if (path === "/api/source-artifacts" && request.method === "GET") {
    const offset = Number.parseInt(url.searchParams.get("offset") ?? "0", 10);
    const limit = Number.parseInt(url.searchParams.get("limit") ?? "50", 10);
    const items = await repository.getSourceArtifacts({ ...sourceArtifactFiltersFromUrl(url), offset, limit });
    sendJson(response, 200, paginated(items, offset, limit));
    return;
  }

  if (path === "/api/source-artifacts/review-queue" && request.method === "GET") {
    const offset = Number.parseInt(url.searchParams.get("offset") ?? "0", 10);
    const limit = Number.parseInt(url.searchParams.get("limit") ?? "50", 10);
    // getSourceArtifactReviewQueue already returns { items, total, offset, limit, facets, ... }
    sendJson(response, 200, await repository.getSourceArtifactReviewQueue({ ...sourceArtifactFiltersFromUrl(url), offset, limit }));
    return;
  }

  if (path === "/api/source-artifacts/facets" && request.method === "GET") {
    sendJson(response, 200, await repository.getSourceArtifactFacetCounts(sourceArtifactFiltersFromUrl(url)));
    return;
  }

  if (path === "/api/source-artifacts/counts" && request.method === "GET") {
    sendJson(response, 200, await repository.getSourceArtifactCounts());
    return;
  }

  if (path === "/api/source-artifacts/mapping-counts" && request.method === "GET") {
    sendJson(response, 200, await repository.getSourceMappingCounts());
    return;
  }

  if (path === "/api/chunks" && request.method === "GET") {
    sendJson(
      response,
      200,
      await repository.getChunks({
        productId: url.searchParams.get("productId") as SourceArtifactRecord["productId"],
        limit: Number.parseInt(url.searchParams.get("limit") ?? "25", 10)
      })
    );
    return;
  }

  if (path === "/api/semantics" && request.method === "GET") {
    sendJson(
      response,
      200,
      await repository.getChunkSemantics({
        productId: url.searchParams.get("productId") as SourceArtifactRecord["productId"],
        limit: Number.parseInt(url.searchParams.get("limit") ?? "25", 10)
      })
    );
    return;
  }

  if (path === "/api/semantics/counts" && request.method === "GET") {
    sendJson(response, 200, await repository.getSemanticCounts());
    return;
  }

  if (path === "/api/embeddings" && request.method === "GET") {
    sendJson(
      response,
      200,
      await repository.getChunkEmbeddings({
        productId: url.searchParams.get("productId") as SourceArtifactRecord["productId"],
        limit: Number.parseInt(url.searchParams.get("limit") ?? "25", 10)
      })
    );
    return;
  }

  if (path === "/api/embeddings/counts" && request.method === "GET") {
    sendJson(response, 200, await repository.getEmbeddingCounts());
    return;
  }

  if (path === "/api/features" && request.method === "GET") {
    const offset = Number.parseInt(url.searchParams.get("offset") ?? "0", 10);
    const limit = Number.parseInt(url.searchParams.get("limit") ?? "50", 10);
    const items = await repository.getFeatureCandidates({
      productId: url.searchParams.get("productId") as SourceArtifactRecord["productId"],
      moduleId: url.searchParams.get("moduleId"),
      status: url.searchParams.get("status") as "candidate" | "verified" | "rejected" | null,
      limit
    });
    sendJson(response, 200, paginated(items, offset, limit));
    return;
  }

  const featureMatch = path.match(/^\/api\/features\/([^/]+)$/);
  if (featureMatch && request.method === "GET") {
    const feature = await repository.getFeatureById(decodeURIComponent(featureMatch[1]));
    if (!feature) {
      sendError(response, 404, "NOT_FOUND", "Feature not found");
      return;
    }
    sendJson(response, 200, feature);
    return;
  }

  if (path === "/api/tasks" && request.method === "GET") {
    const offset = Number.parseInt(url.searchParams.get("offset") ?? "0", 10);
    const limit = Number.parseInt(url.searchParams.get("limit") ?? "50", 10);
    const items = await repository.getTaskCandidates({
      productId: url.searchParams.get("productId") as SourceArtifactRecord["productId"],
      moduleId: url.searchParams.get("moduleId"),
      status: url.searchParams.get("status") as "candidate" | "verified" | "rejected" | null,
      limit
    });
    sendJson(response, 200, paginated(items, offset, limit));
    return;
  }

  const featureReviewMatch = path.match(/^\/api\/features\/([^/]+)\/review$/);
  if (featureReviewMatch && request.method === "PATCH") {
    const review = reviewPayloadFromBody(await readJsonBody(request));
    if (!review) {
      sendJson(response, 400, { error: "Expected status to be one of candidate, verified, rejected" });
      return;
    }
    const result = await repository.reviewFeatureCandidate(decodeURIComponent(featureReviewMatch[1]), review);
    if (result) {
      sendJson(response, 200, result);
    } else {
      sendJson(response, 404, { error: "Feature candidate not found", code: "NOT_FOUND" });
    }
    return;
  }

  const taskReviewMatch = path.match(/^\/api\/tasks\/([^/]+)\/review$/);
  if (taskReviewMatch && request.method === "PATCH") {
    const review = reviewPayloadFromBody(await readJsonBody(request));
    if (!review) {
      sendJson(response, 400, { error: "Expected status to be one of candidate, verified, rejected" });
      return;
    }
    const result = await repository.reviewTaskCandidate(decodeURIComponent(taskReviewMatch[1]), review);
    sendJson(response, result ? 200 : 404, result ?? { error: "Task candidate not found" });
    return;
  }

  if (path === "/api/search" && request.method === "GET") {
    const q = url.searchParams.get("q") ?? "";
    if (!q.trim()) {
      sendError(response, 400, "MISSING_QUERY", "Query parameter 'q' is required");
      return;
    }
    sendJson(
      response,
      200,
      await repository.searchChunks(q, {
        productId: url.searchParams.get("productId") as SourceArtifactRecord["productId"],
        branchId: url.searchParams.get("branchId") as BranchId | null,
        moduleId: url.searchParams.get("moduleId"),
        evidenceTier: url.searchParams.get("evidenceTier"),
        freshness: url.searchParams.get("freshness"),
        role: url.searchParams.get("role") as UserRole | null,
        limit: Number.parseInt(url.searchParams.get("limit") ?? "10", 10)
      })
    );
    return;
  }

  if (path === "/api/answer-plan" && request.method === "GET") {
    const q = url.searchParams.get("q") ?? "";
    if (!q.trim()) {
      sendError(response, 400, "MISSING_QUERY", "Query parameter 'q' is required");
      return;
    }
    sendJson(
      response,
      200,
      await repository.planAnswer(q, {
        productId: url.searchParams.get("productId") as SourceArtifactRecord["productId"],
        role: url.searchParams.get("role") as UserRole | null,
        limit: Number.parseInt(url.searchParams.get("limit") ?? "50", 10)
      })
    );
    return;
  }

  if (path === "/api/answer" && request.method === "GET") {
    const q = url.searchParams.get("q") ?? "";
    if (!q.trim()) {
      sendError(response, 400, "MISSING_QUERY", "Query parameter 'q' is required");
      return;
    }
    sendJson(
      response,
      200,
      await repository.answerQuestion(q, {
        productId: url.searchParams.get("productId") as SourceArtifactRecord["productId"],
        branchId: url.searchParams.get("branchId") as BranchId | null,
        moduleId: url.searchParams.get("moduleId"),
        evidenceTier: url.searchParams.get("evidenceTier"),
        freshness: url.searchParams.get("freshness"),
        role: url.searchParams.get("role") as UserRole | null,
        limit: Number.parseInt(url.searchParams.get("limit") ?? "8", 10)
      })
    );
    return;
  }

  if (path === "/api/link-relationships" && request.method === "GET") {
    sendJson(response, 200, await repository.getRelationships({ limit: Number.parseInt(url.searchParams.get("limit") ?? "50", 10) }));
    return;
  }

  if (path === "/api/link-relationships/counts" && request.method === "GET") {
    sendJson(response, 200, await repository.getRelationshipCounts());
    return;
  }

  if (path === "/api/link-relationships/build" && request.method === "POST") {
    sendJson(response, 200, await repository.buildLinkGraphFromArtifacts());
    return;
  }

  if (path === "/api/source-artifacts/chunk" && request.method === "POST") {
    sendJson(response, 200, await repository.chunkMappedArtifacts());
    return;
  }

  if (path === "/api/semantics/process" && request.method === "POST") {
    sendJson(response, 200, await repository.processChunkSemantics());
    return;
  }

  if (path === "/api/embeddings/process" && request.method === "POST") {
    sendJson(response, 200, await repository.processChunkEmbeddings());
    return;
  }

  if (path === "/api/feature-task-candidates/process" && request.method === "POST") {
    sendJson(response, 200, await repository.processFeatureTaskCandidates());
    return;
  }

  if (path === "/api/gap-analysis/run" && request.method === "POST") {
    sendJson(response, 200, await repository.runGapAnalysis());
    return;
  }

  if (path === "/api/truth/evaluate" && request.method === "POST") {
    sendJson(response, 200, await repository.processTruthGovernance());
    return;
  }

  if (path === "/api/source-artifacts/classify" && request.method === "POST") {
    const artifacts = await repository.getSourceArtifacts({ limit: 1000 });
    const run = classifyArtifacts(artifacts);
    const updated = await repository.updateArtifactMappings(run.results);
    sendJson(response, 200, { ...run, updated });
    return;
  }

  if (path === "/api/source-artifacts/mappings/bulk" && (request.method === "PATCH" || request.method === "POST")) {
    const body = await readJsonBody(request);
    const items = Array.isArray(body.items) ? body.items : [];
    const defaultReviewedBy = textBodyValue(body, "reviewedBy") || "admin";
    const defaultReviewNote = optionalTextBodyValue(body, "reviewNote");
    const invalidItems: Array<{ index: number; code: string; message: string }> = [];
    const mappings = items
      .map((item, index) => {
        if (!item || typeof item !== "object" || Array.isArray(item)) {
          invalidItems.push({ index, code: "INVALID_ITEM", message: "Each item must be an object." });
          return null;
        }
        const record = item as Record<string, unknown>;
        const artifactId = textBodyValue(record, "artifactId");
        if (!artifactId) {
          invalidItems.push({ index, code: "MISSING_ARTIFACT_ID", message: "Each item requires artifactId." });
          return null;
        }
        const mapping = mappingResultFromBody(artifactId, record);
        if (!mapping) {
          invalidItems.push({
            index,
            code: "INVALID_MAPPING_PAYLOAD",
            message: "Expected valid mapping payload with supported mappingStatus and structured fields."
          });
          return null;
        }
        return {
          mapping,
          reviewedBy: textBodyValue(record, "reviewedBy") || defaultReviewedBy,
          reviewNote: optionalTextBodyValue(record, "reviewNote") ?? defaultReviewNote
        };
      })
      .filter((item): item is { mapping: ArtifactMappingResult; reviewedBy: string; reviewNote: string | null } => Boolean(item));
    if (mappings.length === 0 || invalidItems.length > 0) {
      sendJson(response, 400, {
        error: "Bulk mapping request contains invalid items.",
        code: invalidItems.length > 0 ? "INVALID_ITEMS" : "EMPTY_ITEMS",
        details: {
          validItemCount: mappings.length,
          invalidItemCount: invalidItems.length,
          invalidItems
        }
      });
      return;
    }
    sendJson(response, 200, await repository.updateSourceArtifactMappingsWithReview(mappings));
    return;
  }

  const sourceArtifactReviewEventsMatch = path.match(/^\/api\/source-artifacts\/([^/]+)\/review-events$/);
  if (sourceArtifactReviewEventsMatch && request.method === "GET") {
    sendJson(response, 200, await repository.getSourceArtifactReviewEvents(decodeURIComponent(sourceArtifactReviewEventsMatch[1])));
    return;
  }

  const sourceArtifactVersionsMatch = path.match(/^\/api\/source-artifacts\/([^/]+)\/versions$/);
  if (sourceArtifactVersionsMatch && request.method === "GET") {
    sendJson(response, 200, await repository.getSourceArtifactVersions(decodeURIComponent(sourceArtifactVersionsMatch[1])));
    return;
  }

  const sourceArtifactMappingMatch = path.match(/^\/api\/source-artifacts\/([^/]+)\/mapping$/);
  if (sourceArtifactMappingMatch && request.method === "PATCH") {
    const artifactId = decodeURIComponent(sourceArtifactMappingMatch[1]);
    const existing = await repository.getSourceArtifact(artifactId);
    if (!existing) {
      sendError(response, 404, "SOURCE_ARTIFACT_NOT_FOUND", "Source artifact not found");
      return;
    }
    const body = await readJsonBody(request);
    const mapping = mappingResultFromBody(artifactId, body, existing.title);
    if (!mapping) {
      sendError(response, 400, "INVALID_MAPPING_PAYLOAD", "Expected valid mapping payload with supported mappingStatus");
      return;
    }
    const artifact = await repository.updateSourceArtifactMappingWithReview(mapping, {
      reviewedBy: textBodyValue(body, "reviewedBy") || "admin",
      reviewNote: optionalTextBodyValue(body, "reviewNote")
    });
    sendJson(response, artifact ? 200 : 404, artifact ?? { error: "Source artifact not found" });
    return;
  }

  const sourceArtifactMatch = path.match(/^\/api\/source-artifacts\/([^/]+)$/);
  if (sourceArtifactMatch && request.method === "GET") {
    const artifact = await repository.getSourceArtifact(decodeURIComponent(sourceArtifactMatch[1]));
    sendJson(response, artifact ? 200 : 404, artifact ?? { error: "Source artifact not found" });
    return;
  }

  if (path === "/api/stacked-apps" && request.method === "GET") {
    sendJson(response, 200, state.stackedApps);
    return;
  }

  const ingestionMatch = path.match(/^\/api\/ingestion\/connectors\/([^/]+)\/discover$/);
  if (ingestionMatch && request.method === "POST") {
    const connector = (await repository.getConnectorConfigs()).find((config) => config.id === ingestionMatch[1]);
    if (!connector) {
      sendJson(response, 404, { error: "Connector not found" });
      return;
    }
    const body = await readJsonBody(request);
    const scopedConnector = scopeConnectorFromBody(connector, body);
    if (scopedConnector.productIds.length === 0 && Array.isArray(body.productIds) && body.productIds.length > 0) {
      sendJson(response, 400, { error: "Connector has no overlap with requested productIds." });
      return;
    }
    const result = await runConnectorDiscovery(scopedConnector, { includeArtifacts: true });
    sendJson(response, result.status === "failed" ? 502 : 200, result);
    return;
  }

  const pipelineMatch = path.match(/^\/api\/ingestion\/connectors\/([^/]+)\/pipeline$/);
  if (pipelineMatch && request.method === "POST") {
    const connector = (await repository.getConnectorConfigs()).find((config) => config.id === pipelineMatch[1]);
    if (!connector) {
      sendError(response, 404, "CONNECTOR_NOT_FOUND", `Connector not found: ${pipelineMatch[1]}`);
      return;
    }

    const body = await readJsonBody(request);
    const scopedConnector = scopeConnectorFromBody(connector, body);
    if (scopedConnector.productIds.length === 0 && Array.isArray(body.productIds) && body.productIds.length > 0) {
      sendError(response, 400, "SCOPE_MISMATCH", "Connector has no overlap with requested productIds.");
      return;
    }

    if (isQueueAvailable()) {
      // Async path — enqueue and return 202 immediately
      const run = await repository.createQueuedRun(scopedConnector.id);
      await addIngestionJob(scopedConnector.id, run.id, scopedConnector.productIds);
      sendJson(response, 202, {
        status: "queued",
        runId: run.id,
        connectorId: scopedConnector.id,
        message: "Ingestion job queued. Poll GET /api/ingestion/runs to track progress."
      });
    } else {
      // Sync fallback — REDIS_URL not configured
      const scope = {
        connectorIds: [scopedConnector.id],
        sourceFamilies: [scopedConnector.sourceFamily],
        productIds: scopedConnector.productIds
      };
      const discovery = await runConnectorDiscovery(scopedConnector);
      if (discovery.status === "failed") {
        sendJson(response, 502, { discovery });
        return;
      }
      sendJson(response, 200, {
        discovery,
        pipeline: await runPostIngestionPipeline(scope)
      });
    }
    return;
  }

  if (path === "/api/ingestion/plan" && request.method === "POST") {
    sendJson(response, 200, buildIngestionPipelinePlan(await repository.getConnectorConfigs(), await readJsonBody(request)));
    return;
  }

  // ---------------------------------------------------------------------------
  // POST /api/ingestion/trigger
  //
  // Non-blocking entry point for the Galaxy ingestion pipeline.
  //   1. Insert an `ingestion_runs` row with status=queued.
  //   2. Enqueue a BullMQ job carrying { connectorId, runId } (3 retries,
  //      exponential backoff — see ingestionQueue.defaultJobOptions).
  //   3. Return 202 Accepted with the runId — does NOT await the worker.
  //
  // The worker (configured below in startIngestionWorker) is responsible for
  // transitioning the run through processing → success | failed.
  // ---------------------------------------------------------------------------
  if (path === "/api/ingestion/trigger" && request.method === "POST") {
    const body = await readJsonBody(request);
    const connectorId = typeof body.connectorId === "string" ? body.connectorId : null;
    if (!connectorId) {
      sendError(response, 400, "MISSING_CONNECTOR_ID", "Request body must include a string `connectorId`.");
      return;
    }

    const connector = (await repository.getConnectorConfigs()).find((c) => c.id === connectorId);
    if (!connector) {
      sendError(response, 404, "CONNECTOR_NOT_FOUND", `Connector not found: ${connectorId}`);
      return;
    }

    const productIds = Array.isArray(body.productIds)
      ? body.productIds.filter((id): id is ProductId => typeof id === "string")
      : connector.productIds;

    if (!isQueueAvailable()) {
      sendError(
        response,
        503,
        "QUEUE_UNAVAILABLE",
        "REDIS_URL is not configured; async ingestion is disabled. Use /api/ingestion/connectors/:id/pipeline for synchronous mode."
      );
      return;
    }

    // Persist the queued run BEFORE enqueueing so the runId returned to the
    // caller is guaranteed to exist in Postgres.
    const run = await repository.createQueuedRun(connectorId);
    await addIngestionJob(connectorId, run.id, productIds);

    sendJson(response, 202, {
      status: "queued",
      runId: run.id,
      connectorId,
      acceptedAt: run.startedAt,
      message: "Ingestion accepted. Poll GET /api/ingestion/runs to track progress."
    });
    return;
  }

  if ((path === "/api/ingestion/discover" || path === "/api/ingestion/pipeline") && request.method === "POST") {
    const body = await readJsonBody(request);
    const connectors = await repository.getConnectorConfigs();
    const { selected, connectorIds, sourceFamilies, productIds } = connectorSelectionFromBody(connectors, body);
    if (selected.length === 0) {
      sendError(
        response, 400,
        "NO_CONNECTORS_SELECTED",
        connectorIds.length > 0 ? "No matching connectors found." : "No enabled connectors selected."
      );
      return;
    }

    // Discover-only path is always synchronous (lightweight metadata fetch)
    if (path === "/api/ingestion/discover") {
      const discovery = [];
      for (const connector of selected) {
        discovery.push(await runConnectorDiscovery(connector, { includeArtifacts: true }));
      }
      const failedCount = discovery.filter((item) => item.status === "failed").length;
      sendJson(response, failedCount > 0 ? 207 : 200, {
        selectedCount: selected.length,
        failedCount,
        requestedScope: { connectorIds, sourceFamilies, productIds },
        discovery
      });
      return;
    }

    // Pipeline path — queue one job per connector when Redis is available
    if (isQueueAvailable()) {
      const queued = await Promise.all(
        selected.map(async (connector) => {
          const run = await repository.createQueuedRun(connector.id);
          await addIngestionJob(connector.id, run.id, connector.productIds);
          return { connectorId: connector.id, runId: run.id, status: "queued" };
        })
      );
      sendJson(response, 202, {
        status: "queued",
        selectedCount: selected.length,
        jobs: queued,
        requestedScope: { connectorIds, sourceFamilies, productIds },
        message: "Ingestion jobs queued. Poll GET /api/ingestion/runs to track progress."
      });
    } else {
      // Sync fallback
      const discovery = [];
      for (const connector of selected) {
        discovery.push(await runConnectorDiscovery(connector));
      }
      const failedCount = discovery.filter((item) => item.status === "failed").length;
      const payload = {
        selectedCount: selected.length,
        failedCount,
        requestedScope: { connectorIds, sourceFamilies, productIds },
        discovery,
        ...(failedCount < selected.length
          ? { pipeline: await runPostIngestionPipeline({ connectorIds, sourceFamilies, productIds }) }
          : {})
      };
      sendJson(response, failedCount > 0 ? 207 : 200, payload);
    }
    return;
  }

  sendError(response, 404, "ROUTE_NOT_FOUND", `Route not found: ${request.method} ${path}`);
};

const server = createServer((request, response) => {
  handleRequest(request, response).catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "Internal server error";
    sendError(response, 500, "INTERNAL_ERROR", message);
  });
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Maropost Neural Network API listening on http://127.0.0.1:${port}`);
});

// ---------------------------------------------------------------------------
// BullMQ worker — starts automatically when REDIS_URL is set
// ---------------------------------------------------------------------------

if (isQueueAvailable()) {
  startIngestionWorker(async (jobData: IngestionJobData) => {
    const { connectorId, runId, productIds } = jobData;

    // Transition: queued → processing.
    // Logged explicitly so background output proves the worker has started
    // crawling before the HTTP 202 response is even read by the caller.
    logIngestionStage({ stage: "worker-processing", connectorId, runId, productIds, mode: "queue", status: "processing" });
    await repository.updateRunStatus(runId, "processing");

    const connectors = await repository.getConnectorConfigs();
    const connector = connectors.find((c) => c.id === connectorId);
    if (!connector) {
      const msg = `Connector not found: ${connectorId}`;
      await repository.updateRunStatus(runId, "failed", { error: msg });
      // Re-throw so BullMQ records the attempt and applies exponential backoff
      // (3 attempts, 5s base — see ingestionQueue.defaultJobOptions).
      throw new Error(msg);
    }

    // Apply optional product scope from the queued job
    const scopedConnector =
      productIds && productIds.length > 0
        ? { ...connector, productIds: connector.productIds.filter((id) => productIds.includes(id)) }
        : connector;

    // Discovery — reuses the same runId already in the DB
    let discoveredCount = 0;
    let storedCount = 0;
    try {
      const artifacts = await galaxyClient.discover(scopedConnector);
      discoveredCount = artifacts.length;
      storedCount = await repository.storeSourceArtifacts(artifacts);
    } catch (discoverErr) {
      const errMsg = discoverErr instanceof Error ? discoverErr.message : "Discovery error";
      await repository.updateRunStatus(runId, "failed", { error: errMsg });
      logIngestionStage({ stage: "worker-discovery-failed", connectorId, runId, productIds, mode: "queue", status: "failed", message: errMsg });
      // Throw so BullMQ retries with exponential backoff
      throw discoverErr instanceof Error ? discoverErr : new Error(errMsg);
    }

    // Post-ingestion pipeline (classify → chunk → semantic → embeddings → link graph → gap analysis → truth)
    try {
      const scope = {
        connectorIds: [connectorId],
        sourceFamilies: [scopedConnector.sourceFamily],
        productIds: scopedConnector.productIds
      };
      await runPostIngestionPipeline(scope);
    } catch (pipelineErr) {
      const errMsg = pipelineErr instanceof Error ? pipelineErr.message : "Pipeline error";
      // Discovery succeeded but pipeline failed — mark warning so the data isn't lost
      await repository.updateRunStatus(runId, "warning", {
        discoveredCount,
        storedCount,
        error: errMsg
      });
      logIngestionStage({ stage: "worker-pipeline-warning", connectorId, runId, productIds, mode: "queue", status: "warning", message: errMsg });
      return;
    }

    // Final status: success === completed in spec terminology.
    const finalStatus = discoveredCount > 0 ? "success" : "warning";
    await repository.updateRunStatus(runId, finalStatus, { discoveredCount, storedCount });
    logIngestionStage({ stage: "worker-finish", connectorId, runId, productIds, mode: "queue", status: finalStatus });
  });
} else {
  console.log("[queue] REDIS_URL not set — ingestion worker disabled; pipeline routes run synchronously.");
  logIngestionStage({
    stage: "queue-disabled",
    mode: "sync",
    status: "synchronous-fallback",
    message: "REDIS_URL not set; ingestion pipeline routes execute in-process."
  });
}

// Graceful shutdown
const shutdown = async () => {
  console.log("[server] Shutting down...");
  await shutdownQueue();
  server.close(() => process.exit(0));
};
process.on("SIGTERM", () => { void shutdown(); });
process.on("SIGINT",  () => { void shutdown(); });
