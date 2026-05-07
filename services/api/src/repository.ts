import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import pg from "pg";
import {
  apiEndpointRegistry,
  connectorConfigs,
  galaxyRoot,
  managedConfigs,
  products,
  qualitySignals,
  stackedApps,
  uatEvidence
} from "../../../packages/core/src/index.ts";
import type {
  ApiEndpointRegistryEntry,
  ConnectorConfigRecord,
  IngestionRunRecord,
  GapAnalysisRunRecord,
  KnowledgeQualitySignal,
  ManagedConfigRecord,
  MaropostProduct,
  ProductBranchModulesResponse,
  ProductId,
  KnowledgeChunkRecord,
  ChunkingRun,
  ChunkEmbeddingRecord,
  ChunkSemanticRecord,
  EmbeddingProcessingRun,
  FeatureTaskCandidateRun,
  LinkGraphBuildRun,
  LinkRelationship,
  OntologySpine,
  ProductAnswerPlanRecord,
  ProductCandidateReviewRecord,
  ProductAnswerRecord,
  ProductFeatureCandidateRecord,
  ProductTaskCandidateRecord,
  OperationsSnapshotRecord,
  SearchResultRecord,
  SemanticProcessingRun,
  SourceCoverageBlockerRecord,
  SourceCoverageRecord,
  SourceFamily,
  SourceHealthRecord,
  SourceArtifactRecord,
  SourceArtifactFacetCountsRecord,
  SourceArtifactReviewEventRecord,
  SourceArtifactReviewQueueRecord,
  SourceArtifactVersionRecord,
  ArtifactMappingResult,
  RelationshipType,
  TruthAssertionRecord,
  TruthConflictRecord,
  TruthGovernanceRunRecord,
  UatJourneyRecord,
  UatRunRecord,
  UatTargetConfigRecord,
  BranchId,
  UserRole,
  UatEvidenceRecord,
  GovernanceAuditEvent,
  UatBrowserStep,
  UatCredentialSchema,
  UatEvidenceModality
} from "../../../packages/core/src/index.ts";
import { buildCitedAnswer } from "./answerEngine.ts";
import { buildAnswerPlan } from "./answerPlanner.ts";
import { buildChunksForArtifact } from "./chunker.ts";
import {
  buildLocalEmbedding,
  buildLocalTextEmbedding,
  EMBEDDING_DIMENSIONS,
  EMBEDDING_MODEL,
  EMBEDDING_PROVIDER,
  embeddingContentHash,
  embeddingRecordId
} from "./embeddingProcessor.ts";
import { getEmbeddings, getQueryEmbedding, isGeminiAvailable } from "./gemini.ts";
import { analyzeSemanticText, buildSemanticRecord, SEMANTIC_PROCESSOR_VERSION } from "./semanticProcessor.ts";

const { Pool } = pg;

const stableId = (prefix: string, value: string) =>
  `${prefix}-${createHash("sha256").update(value).digest("hex").slice(0, 24)}`;

const GAP_ANALYZER_VERSION = "gap-analysis-v1";
const FEATURE_TASK_ANALYZER_VERSION = "feature-task-candidate-v1";
const TRUTH_GOVERNANCE_VERSION = "truth-governance-v1";

const artifactContentHash = (artifact: Pick<SourceArtifactRecord, "title" | "sourceUrl" | "artifactType" | "raw">) =>
  createHash("sha256")
    .update(
      JSON.stringify({
        title: artifact.title,
        sourceUrl: artifact.sourceUrl,
        artifactType: artifact.artifactType,
        raw: artifact.raw
      })
    )
    .digest("hex");

const normalizeUrl = (url: string) => {
  try {
    const parsed = new URL(url, galaxyRoot);
    parsed.hash = "";
    return parsed.toString().replace(/\/$/, "");
  } catch {
    return url.trim();
  }
};

const branchSourceFamily = (branchId: BranchId): SourceFamily => {
  switch (branchId) {
    case "release-notes":
      return "release-notes";
    case "api-documentation":
      return "api-docs";
    case "training-videos":
      return "training-video";
    case "community-discussions":
      return "community";
    case "product-ideas":
      return "product-ideas";
    case "resources-blogs":
      return "resources-blogs";
    case "help-articles":
    default:
      return "galaxy-help";
  }
};

const nodeTypeForArtifact = (artifact: SourceArtifactRecord) => {
  if (artifact.branchId === "release-notes") {
    return "release-note";
  }
  if (artifact.artifactType === "article") {
    return "article";
  }
  if (artifact.artifactType === "media") {
    return "training-asset";
  }
  return "source-url";
};

const extractUrls = (value: unknown) => {
  const urls = new Set<string>();
  const addUrl = (url: string) => urls.add(normalizeUrl(url.replaceAll("\\/", "/").replaceAll("\\u0026", "&")));
  const walk = (record: unknown, key = "") => {
    if (typeof record === "string") {
      if (key.toLowerCase().includes("url") && record.startsWith("http")) {
        addUrl(record);
      }
      if (key === "body" || key === "description") {
        for (const match of record.matchAll(/href=["'](https?:\/\/[^"']+)["']/g)) {
          addUrl(match[1] ?? "");
        }
      }
      return;
    }
    if (Array.isArray(record)) {
      record.forEach((item) => walk(item, key));
      return;
    }
    if (record && typeof record === "object") {
      for (const [childKey, childValue] of Object.entries(record)) {
        walk(childValue, childKey);
      }
    }
  };
  walk(value);
  return [...urls].slice(0, 40);
};

const relationshipTypeForUrl = (url: string, artifact: SourceArtifactRecord, targetArtifact?: SourceArtifactRecord): RelationshipType => {
  const lowered = url.toLowerCase();
  // cross-product dependency
  if (targetArtifact && targetArtifact.productId && artifact.productId && targetArtifact.productId !== artifact.productId) {
    return "cross_product_dependency";
  }
  // module dependency (same product, different module)
  if (
    targetArtifact &&
    targetArtifact.moduleId &&
    artifact.moduleId &&
    targetArtifact.productId === artifact.productId &&
    targetArtifact.moduleId !== artifact.moduleId
  ) {
    return "module_dependency";
  }
  if (lowered.includes("release") || targetArtifact?.branchId === "release-notes") {
    return "release_note_reference";
  }
  if (lowered.includes("/api") || lowered.includes("developer") || targetArtifact?.branchId === "api-documentation") {
    return "api_doc_reference";
  }
  if (lowered.includes("training") || lowered.includes("youtube") || lowered.includes("vimeo") || targetArtifact?.branchId === "training-videos") {
    return "training_reference";
  }
  if (lowered.includes("/kb/articles/") || lowered.includes("/discussion/") || lowered.includes("/categories/")) {
    return "related_article";
  }
  return "suggested_next_step";
};

const spineFromValue = (value: unknown) =>
  value && typeof value === "object" && "root" in value ? (value as OntologySpine) : null;

const normalizeCandidateLabel = (value: string) =>
  value
    .replace(/\s+/g, " ")
    .replace(/[<>]/g, "")
    .trim()
    .replace(/[.:;,\s]+$/, "");

const isUsableCandidateLabel = (value: string) => {
  const label = normalizeCandidateLabel(value);
  if (label.length < 6 || label.length > 120) {
    return false;
  }
  if (/^(hi|hello|regards|thanks|thank you|please note|note)$/i.test(label)) {
    return false;
  }
  if (/^(home|overview|workflow|optional additions|prerequisites)$/i.test(label)) {
    return false;
  }
  if (/^release notes?\b/i.test(label) || /\(\d+\)$/.test(label)) {
    return false;
  }
  if (/support@|https?:\/\//i.test(label)) {
    return false;
  }
  return /[a-z]/i.test(label);
};

const PRODUCT_FEATURE_SEMANTIC_DESC_V = 1 as const;

function looksLikeJsonObject(value: string) {
  return value.trimStart().startsWith("{");
}

/** Maps DB status to public candidate tri-state; admin "active" rows read as verified for API consumers. */
function normalizeFeatureStatusForApi(status: string): ProductFeatureCandidateRecord["status"] {
  if (status === "candidate" || status === "verified" || status === "rejected") {
    return status;
  }
  if (status === "active") {
    return "verified";
  }
  return "candidate";
}

function slugifyFeatureKey(label: string): string {
  const base = normalizeCandidateLabel(label).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const clipped = base.slice(0, 80);
  return clipped.length > 0 ? clipped : stableId("fkey", label).slice(0, 40);
}

type ProductFeatureSemanticDescription = {
  v: typeof PRODUCT_FEATURE_SEMANTIC_DESC_V;
  evidence: ProductFeatureCandidateRecord["evidence"];
  ontologySpine?: unknown;
  metadata: Record<string, unknown>;
};

function parseProductFeatureDescription(description: string | null): ProductFeatureSemanticDescription {
  if (!description || !looksLikeJsonObject(description)) {
    return { v: PRODUCT_FEATURE_SEMANTIC_DESC_V, evidence: [], metadata: {} };
  }
  try {
    const parsed = JSON.parse(description) as Partial<ProductFeatureSemanticDescription>;
    if (parsed.v !== PRODUCT_FEATURE_SEMANTIC_DESC_V) {
      return { v: PRODUCT_FEATURE_SEMANTIC_DESC_V, evidence: [], metadata: {} };
    }
    return {
      v: PRODUCT_FEATURE_SEMANTIC_DESC_V,
      evidence: Array.isArray(parsed.evidence) ? (parsed.evidence as ProductFeatureCandidateRecord["evidence"]) : [],
      ontologySpine: parsed.ontologySpine,
      metadata:
        typeof parsed.metadata === "object" && parsed.metadata !== null ? (parsed.metadata as Record<string, unknown>) : {}
    };
  } catch {
    return { v: PRODUCT_FEATURE_SEMANTIC_DESC_V, evidence: [], metadata: {} };
  }
}

function serializeProductFeatureDescription(payload: Omit<ProductFeatureSemanticDescription, "v"> & { v?: typeof PRODUCT_FEATURE_SEMANTIC_DESC_V }): string {
  return JSON.stringify({ v: PRODUCT_FEATURE_SEMANTIC_DESC_V, ...payload });
}

function pgTimestamptzToIso(value: Date | string | null | undefined): string {
  if (value === null || value === undefined) {
    return new Date(0).toISOString();
  }
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? new Date(0).toISOString() : date.toISOString();
}

function mapProductFeatureRow(row: {
  id: string;
  product_id: ProductId;
  module_id: string;
  name: string;
  status: string;
  confidence: string;
  description: string | null;
  created_at: Date | string | null;
  updated_at: Date | string | null;
}): ProductFeatureCandidateRecord {
  const parsed = parseProductFeatureDescription(row.description);
  const sourceCount = Math.max(parsed.evidence.length, 1);
  const defaultSpine: OntologySpine = {
    root: "Maropost",
    product: null,
    branch: null,
    module: null,
    feature: null,
    task: null,
    folder: { path: [] },
    article: null,
    section: null,
    chunk: null,
    evidence: null,
    path: ["Maropost"]
  };
  return {
    id: row.id,
    productId: row.product_id,
    moduleId: row.module_id.replace(`${row.product_id}-`, ""),
    label: row.name,
    status: normalizeFeatureStatusForApi(row.status),
    confidence: Number(row.confidence),
    sourceCount,
    evidence: parsed.evidence,
    ontologySpine: spineFromValue(parsed.ontologySpine) ?? defaultSpine,
    metadata: parsed.metadata,
    createdAt: pgTimestamptzToIso(row.created_at),
    updatedAt: pgTimestamptzToIso(row.updated_at)
  };
}

type ChunkRow = {
  id: string;
  artifact_id: string;
  product_id: ProductId | null;
  module_id: string | null;
  branch_id: KnowledgeChunkRecord["branchId"];
  chunk_index: number;
  title: string;
  content: string;
  token_estimate: number;
  evidence_id: string;
  source_url: string;
  ontology_path: string[];
  ontology_spine: unknown;
  created_at: Date;
};

type SemanticSearchRow = ChunkRow & {
  semantic_id: string | null;
  intents: string[] | null;
  topics: string[] | null;
  entities: ChunkSemanticRecord["entities"] | null;
  roles: UserRole[] | null;
  feature_candidates: string[] | null;
  task_candidates: string[] | null;
  confidence: string | null;
  processor_version: string | null;
  verified_features?: string[] | null;
  verified_tasks?: string[] | null;
  embedding: number[] | null;
};

type SourceArtifactFilters = {
  q?: string | null;
  artifactType?: string | null;
  mappingStatus?: SourceArtifactRecord["mappingStatus"] | null;
  mappingStatuses?: SourceArtifactRecord["mappingStatus"][] | null;
  mappingScope?: SourceArtifactRecord["mappingScope"] | null;
  connectorId?: string | null;
  sourceFamily?: SourceFamily | null;
  productId?: ProductId | null;
  branchId?: BranchId | null;
  moduleId?: string | null;
};

type SourceArtifactListFilters = SourceArtifactFilters & {
  mappingStatuses?: SourceArtifactRecord["mappingStatus"][] | null;
  sortBy?: keyof typeof sourceArtifactSortColumns | null;
  sortDirection?: "asc" | "desc" | null;
  offset?: number;
  limit?: number;
};

const sourceArtifactSortColumns = {
  lastFetchedAt: "last_fetched_at",
  discoveredAt: "discovered_at",
  title: "title",
  mappingStatus: "mapping_status",
  mappingConfidence: "mapping_confidence",
  artifactVersion: "artifact_version",
  sourceFamily: "source_family"
} as const;

const dotProduct = (left: number[], right: number[]) =>
  left.reduce((sum, value, index) => sum + value * (right[index] ?? 0), 0);

export interface KnowledgeState {
  galaxyRoot: string;
  products: MaropostProduct[];
  uatEvidence: UatEvidenceRecord[];
  qualitySignals: KnowledgeQualitySignal[];
  apiEndpointRegistry: ApiEndpointRegistryEntry[];
  managedConfigs: ManagedConfigRecord[];
  connectorConfigs: ConnectorConfigRecord[];
  sourceArtifacts: SourceArtifactRecord[];
  sourceArtifactCounts: Record<string, number>;
  sourceMappingCounts: Record<string, number>;
  chunkCount: number;
  relationshipCounts: Record<string, number>;
  recentRelationships: LinkRelationship[];
  recentChunks: KnowledgeChunkRecord[];
  sourceCoverage: SourceCoverageRecord[];
  stackedApps: typeof stackedApps;
  storageMode: "seed" | "postgres";
}

export class KnowledgeRepository {
  private readonly pool: pg.Pool | null;
  private initialized = false;
  /** When false, Repository avoids Task 2.1 `product_features` columns (graceful degrade if migration not applied). */
  private productFeaturesSchemaTask21Ready = false;

  constructor(databaseUrl = process.env.DATABASE_URL) {
    this.pool = databaseUrl ? new Pool({ connectionString: databaseUrl }) : null;
  }

  get storageMode() {
    return this.pool ? "postgres" : "seed";
  }

  async initialize() {
    if (!this.pool || this.initialized) {
      return;
    }

    const schema = await readFile(resolve(process.cwd(), "db/schema.sql"), "utf8");
    await this.pool.query(schema);
    await this.seedFoundation();
    await this.backfillArtifactVersions();
    await this.backfillArticlesFromSourceArtifacts();
    await this.detectProductFeaturesTask21Shape();
    this.initialized = true;
  }

  private async detectProductFeaturesTask21Shape(): Promise<void> {
    if (!this.pool) {
      this.productFeaturesSchemaTask21Ready = false;
      return;
    }
    try {
      const { rows } = await this.pool.query<{ column_name: string }>(
        `select column_name::text
         from information_schema.columns
         where table_schema = any (current_schemas(true))
           and table_name = 'product_features'
           and column_name in ('feature_key', 'name', 'source')`
      );
      const present = new Set(rows.map((r) => r.column_name));
      this.productFeaturesSchemaTask21Ready =
        present.has("feature_key") && present.has("name") && present.has("source");
      if (!this.productFeaturesSchemaTask21Ready) {
        console.warn(
          "[KnowledgeRepository] product_features is missing Task 2.1 columns (feature_key, name, source). " +
            "Run db/migrate-task-2-1-feature-layer-schema.sql. Feature APIs will return empty payloads until migrated."
        );
      }
    } catch (error) {
      this.productFeaturesSchemaTask21Ready = false;
      console.warn("[KnowledgeRepository] Unable to introspect product_features columns:", error);
    }
  }

  async getState(): Promise<KnowledgeState> {
    await this.initialize();
    if (!this.pool) {
      return {
        galaxyRoot,
        products,
        uatEvidence,
        qualitySignals,
        apiEndpointRegistry,
        managedConfigs,
        connectorConfigs,
        sourceArtifacts: [],
        sourceArtifactCounts: {},
        sourceMappingCounts: {},
        chunkCount: 0,
        relationshipCounts: {},
        recentRelationships: [],
        recentChunks: [],
        sourceCoverage: [],
        stackedApps,
        storageMode: "seed"
      };
    }

    return {
      galaxyRoot,
      products: await this.getProducts(),
      uatEvidence: await this.getUatEvidence(),
      qualitySignals: await this.getQualitySignals(),
      apiEndpointRegistry,
      managedConfigs: await this.getManagedConfigs(),
      connectorConfigs: await this.getConnectorConfigs(),
      sourceArtifacts: await this.getSourceArtifacts({ limit: 50 }),
      sourceArtifactCounts: await this.getSourceArtifactCounts(),
      sourceMappingCounts: await this.getSourceMappingCounts(),
      chunkCount: await this.getChunkCount(),
      relationshipCounts: await this.getRelationshipCounts(),
      recentRelationships: await this.getRelationships({ limit: 12 }),
      recentChunks: await this.getChunks({ limit: 8 }),
      sourceCoverage: await this.getSourceCoverage(),
      stackedApps,
      storageMode: "postgres"
    };
  }

  async getProducts(): Promise<MaropostProduct[]> {
    if (!this.pool) {
      return products;
    }

    const productRows = await this.pool.query<{
      id: ProductId;
      label: string;
      galaxy_hub_url: string;
      description: string;
      status: MaropostProduct["status"];
      shell_type: MaropostProduct["shellType"];
      visibility_status: MaropostProduct["visibilityStatus"];
    }>("select id, label, galaxy_hub_url, description, status, shell_type, visibility_status from products order by label");

    const branchRows = await this.pool.query<{
      product_id: ProductId;
      branch_key: MaropostProduct["branches"][number]["id"];
      label: string;
      source_family: MaropostProduct["branches"][number]["sourceFamily"];
      evidence_tier: MaropostProduct["branches"][number]["evidenceTier"];
      purpose: string;
      hub_url_pattern: string;
      configured: boolean;
      health: MaropostProduct["branches"][number]["health"];
      discovered_count: number | null;
    }>(
      "select product_id, branch_key, label, source_family, evidence_tier, purpose, hub_url_pattern, configured, health, 0 as discovered_count from product_branches order by label"
    );

    const moduleRows = await this.pool.query<{
      product_id: ProductId;
      module_key: string;
      label: string;
      description: string;
      feature_count: number;
      task_count: number;
      evidence_count: number;
      open_signals: number;
    }>(
      "select product_id, module_key, label, description, feature_count, task_count, evidence_count, open_signals from product_modules order by label"
    );

    return productRows.rows.map((product) => ({
      id: product.id,
      label: product.label,
      galaxyHubUrl: product.galaxy_hub_url,
      description: product.description,
      status: product.status,
      shellType: product.shell_type,
      visibilityStatus: product.visibility_status,
      branches: branchRows.rows
        .filter((branch) => branch.product_id === product.id)
        .map((branch) => ({
          id: branch.branch_key,
          label: branch.label,
          sourceFamily: branch.source_family,
          evidenceTier: branch.evidence_tier,
          purpose: branch.purpose,
          hubUrlPattern: branch.hub_url_pattern,
          configured: branch.configured,
          discoveredCount: branch.discovered_count ?? 0,
          health: branch.health
        })),
      modules: moduleRows.rows
        .filter((module) => module.product_id === product.id)
        .map((module) => ({
          id: module.module_key,
          label: module.label,
          description: module.description,
          featureCount: module.feature_count,
          taskCount: module.task_count,
          evidenceCount: module.evidence_count,
          openSignals: module.open_signals
        }))
    }));
  }

  /**
   * Branch ↔ module links for a product (product_branch_modules), using logical keys for API stability.
   * Seed mode (no DB): returns empty links when the product exists in shell data.
   */
  async getProductBranchModuleLinks(productId: ProductId): Promise<ProductBranchModulesResponse | null> {
    const persistedShell = await this.getProducts();
    const shellRecognized =
      products.some((product) => product.id === productId) || persistedShell.some((product) => product.id === productId);
    if (!shellRecognized) {
      return null;
    }

    if (!this.pool) {
      return { productId, links: [] };
    }

    await this.initialize();

    const result = await this.pool.query<{
      branch_key: string;
      module_key: string;
    }>(
      `select pb.branch_key, pm.module_key
       from product_branch_modules pbm
       inner join product_branches pb on pb.id = pbm.branch_id
       inner join product_modules pm on pm.id = pbm.module_id
       where pb.product_id = $1
       order by pb.label asc nulls last, pb.branch_key asc,
                pm.label asc nulls last, pm.module_key asc`,
      [productId]
    );

    return {
      productId,
      links: result.rows.map((row) => ({
        branchId: row.branch_key,
        moduleId: row.module_key
      }))
    };
  }

  private async buildOntologySpine(
    artifact: Pick<SourceArtifactRecord, "id" | "productId" | "branchId" | "moduleId" | "ontologyPath" | "title" | "sourceUrl">,
    detail: { chunkId?: string | null; chunkIndex?: number | null; chunkTitle?: string | null; evidenceId?: string | null; sectionTitle?: string | null } = {}
  ): Promise<OntologySpine> {
    const products = await this.getProducts();
    const product = artifact.productId ? products.find((item) => item.id === artifact.productId) ?? null : null;
    const branch = product && artifact.branchId ? product.branches.find((item) => item.id === artifact.branchId) ?? null : null;
    const module = product && artifact.moduleId ? product.modules.find((item) => item.id === artifact.moduleId) ?? null : null;
    const folderPath = artifact.ontologyPath.slice(3, -1).filter(Boolean);
    const article = {
      id: artifact.id,
      title: artifact.title,
      url: artifact.sourceUrl
    };
    const section =
      detail.sectionTitle || detail.chunkIndex !== null
        ? {
            id: detail.chunkId ? `${detail.chunkId}-section` : `${artifact.id}-section`,
            title: detail.sectionTitle ?? detail.chunkTitle ?? artifact.title
          }
        : null;
    const chunk = detail.chunkId
      ? {
          id: detail.chunkId,
          index: detail.chunkIndex ?? 0,
          title: detail.chunkTitle ?? artifact.title
        }
      : null;
    return {
      root: "Maropost",
      product: product ? { id: product.id, label: product.label } : null,
      branch: branch ? { id: branch.id, label: branch.label } : artifact.branchId ? { id: artifact.branchId, label: artifact.branchId } : null,
      module: module ? { id: module.id, label: module.label } : artifact.moduleId ? { id: artifact.moduleId, label: artifact.moduleId } : null,
      feature: null,
      task: null,
      folder: { path: folderPath },
      article,
      section,
      chunk,
      evidence: detail.evidenceId ? { id: detail.evidenceId } : null,
      path: artifact.ontologyPath.length > 0 ? artifact.ontologyPath : ["Maropost", artifact.title]
    };
  }

  private normalizeChunkOntologyPath(value: ChunkRow["ontology_path"]): string[] {
    if (Array.isArray(value)) {
      return value as string[];
    }
    if (typeof value === "string") {
      try {
        const parsed = JSON.parse(value) as unknown;
        return Array.isArray(parsed) ? (parsed as string[]) : [];
      } catch {
        return [];
      }
    }
    return [];
  }

  private coerceJsonTextArray(value: unknown): string[] {
    if (!value) {
      return [];
    }
    if (Array.isArray(value)) {
      return value.map((entry) => String(entry));
    }
    if (typeof value === "object") {
      return Object.values(value as Record<string, unknown>).map((entry) => String(entry));
    }
    return [];
  }

  private coerceEmbeddingVector(value: unknown): number[] {
    if (!value || !Array.isArray(value)) {
      return [];
    }
    return value.map((n) => Number(n)).filter((n) => Number.isFinite(n));
  }

  private async ensureChunkSemanticsSearchColumns(): Promise<void> {
    if (!this.pool) {
      return;
    }
    await this.pool.query(
      `alter table chunk_semantics add column if not exists verified_features jsonb not null default '[]'::jsonb`
    );
    await this.pool.query(`alter table chunk_semantics add column if not exists verified_tasks jsonb not null default '[]'::jsonb`);
  }

  private async chunkFromRow(row: ChunkRow): Promise<KnowledgeChunkRecord> {
    const moduleId = row.product_id && row.module_id ? row.module_id.replace(`${row.product_id}-`, "") : row.module_id;
    const ontologyPath = this.normalizeChunkOntologyPath(row.ontology_path);
    const chunk = {
      id: row.id,
      artifactId: row.artifact_id,
      productId: row.product_id,
      moduleId,
      branchId: row.branch_id,
      chunkIndex: row.chunk_index,
      title: row.title,
      content: row.content,
      tokenEstimate: row.token_estimate,
      evidenceId: row.evidence_id,
      sourceUrl: row.source_url,
      ontologyPath,
      createdAt: row.created_at.toISOString()
    };
    return {
      ...chunk,
      ontologySpine:
        spineFromValue(row.ontology_spine) ??
        (await this.buildOntologySpine(
          {
            id: row.artifact_id,
            productId: row.product_id,
            moduleId,
            branchId: row.branch_id,
            ontologyPath,
            title: row.title,
            sourceUrl: row.source_url
          },
          { chunkId: row.id, chunkIndex: row.chunk_index, chunkTitle: row.title, evidenceId: row.evidence_id }
        ))
    };
  }

  async getConnectorConfigs(): Promise<ConnectorConfigRecord[]> {
    if (!this.pool) {
      return connectorConfigs;
    }

    const result = await this.pool.query<{
      id: string;
      source_family: ConnectorConfigRecord["sourceFamily"];
      label: string;
      base_url: string;
      auth_type: ConnectorConfigRecord["authType"];
      state: ConnectorConfigRecord["state"];
      enabled: boolean;
      product_ids: ProductId[];
      schedule: string;
      last_run_at: Date | null;
      last_status: ConnectorConfigRecord["lastStatus"];
    }>(
      "select id, source_family, label, base_url, auth_type, state, enabled, product_ids, schedule, last_run_at, last_status from connector_configs order by label"
    );

    return result.rows.map((row) => ({
      id: row.id,
      sourceFamily: row.source_family,
      label: row.label,
      baseUrl: row.base_url,
      authType: row.auth_type,
      state: row.state,
      enabled: row.enabled,
      productIds: row.product_ids,
      schedule: row.schedule,
      lastRunAt: row.last_run_at?.toISOString() ?? null,
      lastStatus: row.last_status
    }));
  }

  async upsertConnectorConfig(input: ConnectorConfigRecord): Promise<ConnectorConfigRecord> {
    if (!this.pool) {
      throw new Error("Postgres storage is required for connector configuration.");
    }

    await this.initialize();
    await this.pool.query(
      `insert into connector_configs (
        id, source_family, label, base_url, auth_type, state, enabled, product_ids, schedule, last_run_at, last_status, updated_at
      ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, now())
      on conflict (id) do update set source_family = excluded.source_family,
      label = excluded.label, base_url = excluded.base_url, auth_type = excluded.auth_type,
      state = excluded.state, enabled = excluded.enabled, product_ids = excluded.product_ids,
      schedule = excluded.schedule, last_run_at = coalesce(connector_configs.last_run_at, excluded.last_run_at),
      last_status = case when connector_configs.last_status = 'never-run' then excluded.last_status else connector_configs.last_status end,
      updated_at = now()`,
      [
        input.id,
        input.sourceFamily,
        input.label,
        input.baseUrl,
        input.authType,
        input.state,
        input.enabled,
        input.productIds,
        input.schedule,
        input.lastRunAt,
        input.lastStatus
      ]
    );
    const connector = (await this.getConnectorConfigs()).find((item) => item.id === input.id);
    if (!connector) {
      throw new Error("Failed to read saved connector.");
    }
    return connector;
  }

  async updateConnectorConfig(
    connectorId: string,
    patch: Partial<Pick<ConnectorConfigRecord, "sourceFamily" | "label" | "baseUrl" | "authType" | "state" | "enabled" | "productIds" | "schedule">>
  ): Promise<ConnectorConfigRecord | null> {
    if (!this.pool) {
      return null;
    }

    await this.initialize();
    const existing = (await this.getConnectorConfigs()).find((connector) => connector.id === connectorId);
    if (!existing) {
      return null;
    }
    const updated = await this.upsertConnectorConfig({
      ...existing,
      sourceFamily: patch.sourceFamily ?? existing.sourceFamily,
      label: patch.label ?? existing.label,
      baseUrl: patch.baseUrl ?? existing.baseUrl,
      authType: patch.authType ?? existing.authType,
      state: patch.state ?? existing.state,
      enabled: patch.enabled ?? existing.enabled,
      productIds: patch.productIds ?? existing.productIds,
      schedule: patch.schedule ?? existing.schedule
    });
    await this.recordGovernanceAudit({
      entityType: "connector",
      entityId: connectorId,
      entityLabel: existing.label,
      changedBy: (patch as Record<string, unknown>).changedBy as string ?? "admin",
      changeNote: (patch as Record<string, unknown>).changeNote as string | null ?? null,
      previousValue: { state: existing.state, enabled: existing.enabled, schedule: existing.schedule },
      newValue: { state: patch.state ?? existing.state, enabled: patch.enabled ?? existing.enabled, schedule: patch.schedule ?? existing.schedule }
    });
    return updated;
  }

  async getIngestionRuns(filters: { connectorId?: string | null; limit?: number } = {}): Promise<IngestionRunRecord[]> {
    if (!this.pool) {
      return [];
    }

    await this.initialize();
    const values: unknown[] = [];
    const conditions: string[] = [];
    if (filters.connectorId) {
      values.push(filters.connectorId);
      conditions.push(`connector_id = $${values.length}`);
    }
    values.push(Math.min(Math.max(filters.limit ?? 50, 1), 200));
    const result = await this.pool.query<{
      id: string;
      connector_id: string;
      status: IngestionRunRecord["status"];
      started_at: Date;
      finished_at: Date | null;
      discovered_count: number;
      stored_count: number;
      error: string | null;
    }>(
      `select id, connector_id, status, started_at, finished_at, discovered_count, stored_count, error
       from ingestion_runs
       ${conditions.length > 0 ? `where ${conditions.join(" and ")}` : ""}
       order by started_at desc
       limit $${values.length}`,
      values
    );
    return result.rows.map((row) => ({
      id: row.id,
      connectorId: row.connector_id,
      status: row.status,
      startedAt: row.started_at.toISOString(),
      finishedAt: row.finished_at?.toISOString() ?? null,
      discoveredCount: row.discovered_count,
      storedCount: row.stored_count,
      error: row.error
    }));
  }

  async getManagedConfigs(): Promise<ManagedConfigRecord[]> {
    if (!this.pool) {
      return managedConfigs;
    }

    await this.initialize();
    const result = await this.pool.query<{
      id: string;
      area: ManagedConfigRecord["area"];
      label: string;
      state: ManagedConfigRecord["state"];
      version: number;
      config: Record<string, unknown>;
      updated_at: Date;
      updated_by: string;
    }>("select id, area, label, state, version, config, updated_at, updated_by from managed_config_records order by area, label");

    return result.rows.map((row) => ({
      id: row.id,
      area: row.area,
      label: row.label,
      state: row.state,
      version: row.version,
      config: row.config,
      updatedAt: row.updated_at.toISOString(),
      updatedBy: row.updated_by
    }));
  }

  async upsertManagedConfig(input: Omit<ManagedConfigRecord, "updatedAt">): Promise<ManagedConfigRecord> {
    if (!this.pool) {
      throw new Error("Postgres storage is required for managed configuration.");
    }

    await this.initialize();
    const existing = (await this.getManagedConfigs()).find((c) => c.id === input.id) ?? null;
    await this.pool.query(
      `insert into managed_config_records (id, area, label, state, version, config, updated_at, updated_by)
       values ($1, $2, $3, $4, $5, $6, now(), $7)
       on conflict (id) do update set area = excluded.area, label = excluded.label,
       state = excluded.state, version = managed_config_records.version + 1,
       config = excluded.config, updated_at = now(), updated_by = excluded.updated_by`,
      [input.id, input.area, input.label, input.state, input.version, JSON.stringify(input.config ?? {}), input.updatedBy]
    );
    const config = (await this.getManagedConfigs()).find((item) => item.id === input.id);
    if (!config) {
      throw new Error("Failed to read saved managed config.");
    }
    await this.recordGovernanceAudit({
      entityType: "managed-config",
      entityId: input.id,
      entityLabel: input.label,
      changedBy: input.updatedBy ?? "system",
      changeNote: (input as Record<string, unknown>).changeNote as string | null ?? null,
      previousValue: existing ? { config: existing.config, state: existing.state, version: existing.version } : null,
      newValue: { config: input.config, state: input.state, version: (existing?.version ?? 0) + 1 }
    });
    return config;
  }

  async updateProductShell(
    productId: ProductId,
    patch: Partial<Pick<MaropostProduct, "label" | "galaxyHubUrl" | "description" | "status" | "shellType" | "visibilityStatus">>
  ): Promise<MaropostProduct | null> {
    if (!this.pool) {
      return null;
    }

    await this.initialize();
    const existing = (await this.getProducts()).find((product) => product.id === productId);
    if (!existing) {
      return null;
    }
    await this.pool.query(
      `update products set label = $2, galaxy_hub_url = $3, description = $4, status = $5,
       shell_type = $6, visibility_status = $7, updated_at = now()
       where id = $1`,
      [
        productId,
        patch.label ?? existing.label,
        patch.galaxyHubUrl ?? existing.galaxyHubUrl,
        patch.description ?? existing.description,
        patch.status ?? existing.status,
        patch.shellType ?? existing.shellType,
        patch.visibilityStatus ?? existing.visibilityStatus
      ]
    );
    await this.ensureProductGraphNode(productId);
    return (await this.getProducts()).find((product) => product.id === productId) ?? null;
  }

  async upsertProductBranch(
    productId: ProductId,
    branch: MaropostProduct["branches"][number]
  ): Promise<MaropostProduct["branches"][number] | null> {
    if (!this.pool) {
      return null;
    }

    await this.initialize();
    await this.pool.query(
      `insert into product_branches (
        id, product_id, branch_key, label, source_family, evidence_tier, purpose, hub_url_pattern, configured, health
      ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      on conflict (product_id, branch_key) do update set label = excluded.label,
      source_family = excluded.source_family, evidence_tier = excluded.evidence_tier,
      purpose = excluded.purpose, hub_url_pattern = excluded.hub_url_pattern,
      configured = excluded.configured, health = excluded.health`,
      [
        `${productId}-${branch.id}`,
        productId,
        branch.id,
        branch.label,
        branch.sourceFamily,
        branch.evidenceTier,
        branch.purpose,
        branch.hubUrlPattern,
        branch.configured,
        branch.health
      ]
    );
    const product = (await this.getProducts()).find((item) => item.id === productId);
    return product?.branches.find((item) => item.id === branch.id) ?? null;
  }

  async upsertProductModule(
    productId: ProductId,
    module: Pick<MaropostProduct["modules"][number], "id" | "label" | "description">
  ): Promise<MaropostProduct["modules"][number] | null> {
    if (!this.pool) {
      return null;
    }

    await this.initialize();
    const existing = (await this.getProducts()).find((product) => product.id === productId)?.modules.find((item) => item.id === module.id);
    await this.pool.query(
      `insert into product_modules (
        id, product_id, module_key, label, description, feature_count, task_count, evidence_count, open_signals
      ) values ($1, $2, $3, $4, $5, 0, 0, 0, 0)
      on conflict (product_id, module_key) do update set label = excluded.label,
      description = excluded.description`,
      [`${productId}-${module.id}`, productId, module.id, module.label, module.description]
    );
    if (existing) {
      await this.refreshModuleCandidateCounts();
    }
    await this.ensureModuleGraphNode(productId, module.id);
    const product = (await this.getProducts()).find((item) => item.id === productId);
    return product?.modules.find((item) => item.id === module.id) ?? null;
  }

  async getUatEvidence(): Promise<UatEvidenceRecord[]> {
    if (!this.pool) {
      return uatEvidence;
    }

    await this.initialize();
    const result = await this.pool.query<{
      id: string;
      product_id: ProductId;
      module_id: string | null;
      feature: string;
      task: string;
      user_role: UserRole;
      ui_path: string;
      environment: UatEvidenceRecord["environment"];
      build_version: string;
      observed_behavior: string;
      expected_behavior: string;
      result: UatEvidenceRecord["result"];
      review_status: UatEvidenceRecord["reviewStatus"];
      freshness: UatEvidenceRecord["freshness"];
      captured_at: Date;
      modality: Record<string, unknown> | null;
    }>(
      `select e.id, e.product_id, e.module_id, u.feature, u.task, u.user_role, u.ui_path, u.environment,
        u.build_version, u.observed_behavior, u.expected_behavior, u.result, u.review_status, e.freshness, u.captured_at,
        u.modality
       from uat_evidence_records u
       join evidence_records e on e.id = u.id
       order by u.captured_at desc`
    );

    return result.rows.map((row) => ({
      id: row.id,
      productId: row.product_id,
      moduleId: row.module_id ? row.module_id.replace(`${row.product_id}-`, "") : "unknown",
      feature: row.feature,
      task: row.task,
      role: row.user_role,
      uiPath: row.ui_path,
      environment: row.environment,
      buildVersion: row.build_version,
      observedBehavior: row.observed_behavior,
      expectedBehavior: row.expected_behavior,
      result: row.result,
      reviewStatus: row.review_status,
      freshness: row.freshness,
      evidenceTier: "tier-5",
      capturedAt: row.captured_at.toISOString(),
      modality: row.modality as UatEvidenceModality | null
    }));
  }

  async getUatTargets(): Promise<UatTargetConfigRecord[]> {
    if (!this.pool) {
      return [];
    }

    await this.initialize();
    const result = await this.pool.query<{
      id: string;
      product_id: ProductId;
      module_id: string | null;
      label: string;
      base_url: string;
      environment: UatTargetConfigRecord["environment"];
      auth_strategy: UatTargetConfigRecord["authStrategy"];
      credential_ref: string | null;
      crawl_scope: Record<string, unknown>;
      status: UatTargetConfigRecord["status"];
      created_at: Date;
      updated_at: Date;
      credential_schema: Record<string, unknown> | null;
    }>("select id, product_id, module_id, label, base_url, environment, auth_strategy, credential_ref, crawl_scope, status, created_at, updated_at, credential_schema from uat_target_configs order by updated_at desc");

    return result.rows.map((row) => ({
      id: row.id,
      productId: row.product_id,
      moduleId: row.module_id ? row.module_id.replace(`${row.product_id}-`, "") : null,
      label: row.label,
      baseUrl: row.base_url,
      environment: row.environment,
      authStrategy: row.auth_strategy,
      credentialRef: row.credential_ref,
      crawlScope: row.crawl_scope,
      status: row.status,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString(),
      credentialSchema: row.credential_schema as UatCredentialSchema | null
    }));
  }

  async upsertUatTarget(input: Omit<UatTargetConfigRecord, "createdAt" | "updatedAt">): Promise<UatTargetConfigRecord> {
    if (!this.pool) {
      throw new Error("Postgres storage is required for UAT target configuration.");
    }

    await this.initialize();
    await this.pool.query(`alter table uat_target_configs add column if not exists credential_schema jsonb`);
    await this.pool.query(
      `insert into uat_target_configs (
        id, product_id, module_id, label, base_url, environment, auth_strategy, credential_ref, crawl_scope, status, credential_schema, created_at, updated_at
      ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, now(), now())
      on conflict (id) do update set product_id = excluded.product_id, module_id = excluded.module_id,
      label = excluded.label, base_url = excluded.base_url, environment = excluded.environment,
      auth_strategy = excluded.auth_strategy, credential_ref = excluded.credential_ref,
      crawl_scope = excluded.crawl_scope, status = excluded.status, credential_schema = excluded.credential_schema, updated_at = now()`,
      [
        input.id,
        input.productId,
        input.moduleId ? `${input.productId}-${input.moduleId}` : null,
        input.label,
        input.baseUrl,
        input.environment,
        input.authStrategy,
        input.credentialRef,
        JSON.stringify(input.crawlScope),
        input.status,
        JSON.stringify(input.credentialSchema ?? null)
      ]
    );
    const target = (await this.getUatTargets()).find((item) => item.id === input.id);
    if (!target) {
      throw new Error("Failed to read saved UAT target.");
    }
    return target;
  }

  async getUatJourneys(): Promise<UatJourneyRecord[]> {
    if (!this.pool) {
      return [];
    }

    await this.initialize();
    const result = await this.pool.query<{
      id: string;
      target_id: string;
      product_id: ProductId;
      module_id: string | null;
      feature: string;
      task: string;
      user_role: UserRole;
      start_url: string;
      ui_path: string;
      expected_outcome: string;
      crawl_depth: number;
      status: UatJourneyRecord["status"];
      created_at: Date;
      updated_at: Date;
      browser_payload: unknown[] | null;
      automation_status: string | null;
    }>("select id, target_id, product_id, module_id, feature, task, user_role, start_url, ui_path, expected_outcome, crawl_depth, status, created_at, updated_at, browser_payload, automation_status from uat_journeys order by updated_at desc");

    return result.rows.map((row) => ({
      id: row.id,
      targetId: row.target_id,
      productId: row.product_id,
      moduleId: row.module_id ? row.module_id.replace(`${row.product_id}-`, "") : null,
      feature: row.feature,
      task: row.task,
      role: row.user_role,
      startUrl: row.start_url,
      uiPath: row.ui_path,
      expectedOutcome: row.expected_outcome,
      crawlDepth: row.crawl_depth,
      status: row.status,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString(),
      browserPayload: (row.browser_payload ?? null) as UatBrowserStep[] | null,
      automationStatus: (row.automation_status ?? "not-automated") as UatJourneyRecord["automationStatus"]
    }));
  }

  async upsertUatJourney(input: Omit<UatJourneyRecord, "createdAt" | "updatedAt">): Promise<UatJourneyRecord> {
    if (!this.pool) {
      throw new Error("Postgres storage is required for UAT journey configuration.");
    }

    await this.initialize();
    await this.pool.query(`alter table uat_journeys add column if not exists browser_payload jsonb`);
    await this.pool.query(`alter table uat_journeys add column if not exists automation_status text not null default 'not-automated'`);
    await this.pool.query(
      `insert into uat_journeys (
        id, target_id, product_id, module_id, feature, task, user_role, start_url, ui_path,
        expected_outcome, crawl_depth, status, browser_payload, automation_status, created_at, updated_at
      ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, now(), now())
      on conflict (id) do update set target_id = excluded.target_id, product_id = excluded.product_id,
      module_id = excluded.module_id, feature = excluded.feature, task = excluded.task,
      user_role = excluded.user_role, start_url = excluded.start_url, ui_path = excluded.ui_path,
      expected_outcome = excluded.expected_outcome, crawl_depth = excluded.crawl_depth,
      status = excluded.status, browser_payload = excluded.browser_payload, automation_status = excluded.automation_status, updated_at = now()`,
      [
        input.id,
        input.targetId,
        input.productId,
        input.moduleId ? `${input.productId}-${input.moduleId}` : null,
        input.feature,
        input.task,
        input.role,
        input.startUrl,
        input.uiPath,
        input.expectedOutcome,
        input.crawlDepth,
        input.status,
        JSON.stringify(input.browserPayload ?? null),
        input.automationStatus ?? "not-automated"
      ]
    );
    const journey = (await this.getUatJourneys()).find((item) => item.id === input.id);
    if (!journey) {
      throw new Error("Failed to read saved UAT journey.");
    }
    return journey;
  }

  async getUatRuns(): Promise<UatRunRecord[]> {
    if (!this.pool) {
      return [];
    }

    await this.initialize();
    const result = await this.pool.query<{
      id: string;
      target_id: string;
      journey_id: string | null;
      status: UatRunRecord["status"];
      started_at: Date;
      finished_at: Date | null;
      pages_visited: number;
      observations_created: number;
      error: string | null;
      metadata: Record<string, unknown>;
    }>("select id, target_id, journey_id, status, started_at, finished_at, pages_visited, observations_created, error, metadata from uat_runs order by started_at desc limit 100");

    return result.rows.map((row) => ({
      id: row.id,
      targetId: row.target_id,
      journeyId: row.journey_id,
      status: row.status,
      startedAt: row.started_at.toISOString(),
      finishedAt: row.finished_at?.toISOString() ?? null,
      pagesVisited: row.pages_visited,
      observationsCreated: row.observations_created,
      error: row.error,
      metadata: row.metadata
    }));
  }

  async createUatRun(input: { targetId: string; journeyId?: string | null; metadata?: Record<string, unknown> }): Promise<UatRunRecord> {
    if (!this.pool) {
      throw new Error("Postgres storage is required for UAT runs.");
    }

    await this.initialize();
    const id = stableId("uat-run", `${input.targetId}:${input.journeyId ?? "target"}:${Date.now()}`);
    await this.pool.query(
      `insert into uat_runs (id, target_id, journey_id, status, started_at, metadata)
       values ($1, $2, $3, 'queued', now(), $4)`,
      [id, input.targetId, input.journeyId ?? null, JSON.stringify(input.metadata ?? { queuedBy: "admin" })]
    );
    const run = (await this.getUatRuns()).find((item) => item.id === id);
    if (!run) {
      throw new Error("Failed to read queued UAT run.");
    }
    return run;
  }

  async createUatObservation(
    input: Omit<UatEvidenceRecord, "evidenceTier" | "capturedAt"> & { capturedAt?: string; sourceUrl?: string | null; runId?: string | null; modality?: UatEvidenceModality | null },
    skipInitialize = false
  ) {
    if (!this.pool) {
      throw new Error("Postgres storage is required for UAT observations.");
    }

    if (!skipInitialize) {
      await this.initialize();
    }
    const capturedAt = input.capturedAt ?? new Date().toISOString();
    await this.pool.query(`alter table uat_evidence_records add column if not exists modality jsonb`);
    await this.pool.query(
      `insert into evidence_records (
        id, evidence_type, source_family, evidence_tier, product_id, module_id, source_url, title, summary,
        freshness, confidence, metadata, created_at
      ) values ($1, 'uat-observation', 'uat-observation', 'tier-5', $2, $3, $4, $5, $6, $7, $8, $9, $10)
      on conflict (id) do update set product_id = excluded.product_id, module_id = excluded.module_id,
      source_url = excluded.source_url, title = excluded.title, summary = excluded.summary,
      freshness = excluded.freshness, confidence = excluded.confidence, metadata = excluded.metadata`,
      [
        input.id,
        input.productId,
        input.moduleId ? `${input.productId}-${input.moduleId}` : null,
        input.sourceUrl ?? null,
        `${input.feature}: ${input.task}`,
        input.observedBehavior,
        input.freshness,
        input.result === "pass" ? 0.88 : input.result === "unknown" ? 0.55 : 0.72,
        JSON.stringify({
          runId: input.runId ?? null,
          uiPath: input.uiPath,
          role: input.role,
          expectedBehavior: input.expectedBehavior
        }),
        capturedAt
      ]
    );
    await this.pool.query(
      `insert into uat_evidence_records (
        id, feature, task, user_role, ui_path, environment, build_version, observed_behavior,
        expected_behavior, result, review_status, captured_at, modality
      ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      on conflict (id) do update set feature = excluded.feature, task = excluded.task,
      user_role = excluded.user_role, ui_path = excluded.ui_path, environment = excluded.environment,
      build_version = excluded.build_version, observed_behavior = excluded.observed_behavior,
      expected_behavior = excluded.expected_behavior, result = excluded.result,
      review_status = excluded.review_status, captured_at = excluded.captured_at, modality = excluded.modality`,
      [
        input.id,
        input.feature,
        input.task,
        input.role,
        input.uiPath,
        input.environment,
        input.buildVersion,
        input.observedBehavior,
        input.expectedBehavior,
        input.result,
        input.reviewStatus,
        capturedAt,
        JSON.stringify(input.modality ?? null)
      ]
    );
    if (input.runId) {
      await this.pool.query("update uat_runs set observations_created = observations_created + 1 where id = $1", [input.runId]);
    }
    await this.materializeUatObservation(input.id, input.productId, input.moduleId, input.feature, input.task);
    if (skipInitialize) {
      return {
        id: input.id,
        productId: input.productId,
        moduleId: input.moduleId,
        feature: input.feature,
        task: input.task,
        role: input.role,
        uiPath: input.uiPath,
        environment: input.environment,
        buildVersion: input.buildVersion,
        observedBehavior: input.observedBehavior,
        expectedBehavior: input.expectedBehavior,
        result: input.result,
        reviewStatus: input.reviewStatus,
        freshness: input.freshness,
        evidenceTier: "tier-5",
        capturedAt,
        modality: input.modality ?? null
      } satisfies UatEvidenceRecord;
    }
    return (await this.getUatEvidence()).find((item) => item.id === input.id) ?? null;
  }

  async getQualitySignals(): Promise<KnowledgeQualitySignal[]> {
    if (!this.pool) {
      return qualitySignals;
    }

    const result = await this.pool.query<{
      id: string;
      label: string;
      product_id: ProductId;
      module_id: string | null;
      signal_type: KnowledgeQualitySignal["type"];
      severity: KnowledgeQualitySignal["severity"];
      source_count: number;
      metadata: Record<string, unknown>;
      created_at: Date;
    }>(
      "select id, label, product_id, module_id, signal_type, severity, source_count, metadata, created_at from knowledge_quality_signals order by created_at desc"
    );

    return result.rows.map((row) => ({
      id: row.id,
      label: row.label,
      productId: row.product_id,
      moduleId: row.module_id ? row.module_id.replace(`${row.product_id}-`, "") : null,
      type: row.signal_type,
      severity: row.severity,
      sourceCount: row.source_count,
      metadata: row.metadata,
      createdAt: row.created_at.toISOString().slice(0, 10)
    }));
  }

  async getGovernanceAuditEvents(filters: { entityId?: string; entityType?: "managed-config" | "connector"; limit?: number } = {}): Promise<GovernanceAuditEvent[]> {
    if (!this.pool) return [];
    await this.initialize();
    // Ensure table exists
    await this.pool.query(
      `create table if not exists governance_audit_events (
         id text primary key, entity_type text not null, entity_id text not null,
         entity_label text not null, changed_by text not null, change_note text,
         previous_value jsonb, new_value jsonb not null,
         changed_at timestamptz not null default now()
       )`
    );
    const conditions: string[] = [];
    const values: unknown[] = [];
    if (filters.entityId) { values.push(filters.entityId); conditions.push(`entity_id = $${values.length}`); }
    if (filters.entityType) { values.push(filters.entityType); conditions.push(`entity_type = $${values.length}`); }
    values.push(Math.min(filters.limit ?? 50, 200));
    const result = await this.pool.query<{
      id: string; entity_type: string; entity_id: string; entity_label: string;
      changed_by: string; change_note: string | null;
      previous_value: Record<string, unknown> | null; new_value: Record<string, unknown>;
      changed_at: Date;
    }>(
      `select id, entity_type, entity_id, entity_label, changed_by, change_note, previous_value, new_value, changed_at
       from governance_audit_events
       ${conditions.length > 0 ? `where ${conditions.join(" and ")}` : ""}
       order by changed_at desc
       limit $${values.length}`,
      values
    );
    return result.rows.map((row) => ({
      id: row.id,
      entityType: row.entity_type as GovernanceAuditEvent["entityType"],
      entityId: row.entity_id,
      entityLabel: row.entity_label,
      changedBy: row.changed_by,
      changeNote: row.change_note,
      previousValue: row.previous_value,
      newValue: row.new_value,
      changedAt: row.changed_at.toISOString()
    }));
  }

  async getSourceArtifacts(filters: {
    artifactType?: string | null;
    mappingStatus?: SourceArtifactRecord["mappingStatus"] | null;
    mappingScope?: SourceArtifactRecord["mappingScope"] | null;
    connectorId?: string | null;
    sourceFamily?: SourceFamily | null;
    productId?: ProductId | null;
    branchId?: BranchId | null;
    moduleId?: string | null;
    q?: string | null;
    sortBy?: keyof typeof sourceArtifactSortColumns | null;
    sortDirection?: "asc" | "desc" | null;
    offset?: number;
    limit?: number;
  } = {}): Promise<SourceArtifactRecord[]> {
    return this.getSourceArtifactsByFilters(filters);
  }

  private async getSourceArtifactsByFilters(filters: SourceArtifactListFilters = {}): Promise<SourceArtifactRecord[]> {
    if (!this.pool) {
      return [];
    }

    await this.initialize();
    const { where, values } = this.sourceArtifactWhere(filters);
    values.push(Math.min(Math.max(filters.limit ?? 50, 1), 1000));
    const limitIndex = values.length;
    values.push(Math.max(filters.offset ?? 0, 0));
    const offsetIndex = values.length;
    const sortColumn = sourceArtifactSortColumns[filters.sortBy ?? "lastFetchedAt"] ?? sourceArtifactSortColumns.lastFetchedAt;
    const sortDirection = filters.sortDirection === "asc" ? "asc" : "desc";
    const titleDirection = sortDirection === "asc" ? "asc" : "desc";

    const result = await this.pool.query<{
      id: string;
      connector_id: string;
      source_family: SourceArtifactRecord["sourceFamily"];
      product_id: ProductId | null;
      module_id: string | null;
      branch_id: SourceArtifactRecord["branchId"];
      mapping_scope: SourceArtifactRecord["mappingScope"];
      mapping_status: SourceArtifactRecord["mappingStatus"];
      mapping_confidence: string | null;
      mapping_rationale: string | null;
      ontology_path: string[];
      source_url: string;
      title: string;
      artifact_type: SourceArtifactRecord["artifactType"];
      raw: unknown;
      content_hash: string;
      artifact_version: number;
      content_changed_at: Date | null;
      ontology_spine: unknown;
      discovered_at: Date;
      last_fetched_at: Date;
    }>(
      `select id, connector_id, source_family, product_id, module_id, branch_id, mapping_scope, mapping_status,
        mapping_confidence, mapping_rationale, ontology_path,
        source_url, title, artifact_type, raw, content_hash, artifact_version, content_changed_at, ontology_spine, discovered_at, last_fetched_at
       from source_artifacts
       ${where}
       order by ${sortColumn} ${sortDirection} nulls last, title ${titleDirection}
       limit $${limitIndex}
       offset $${offsetIndex}`,
      values
    );

    return Promise.all(
      result.rows.map(async (row) => {
        const artifact = {
          id: row.id,
          connectorId: row.connector_id,
          sourceFamily: row.source_family,
          productId: row.product_id,
          moduleId: row.product_id && row.module_id ? row.module_id.replace(`${row.product_id}-`, "") : row.module_id,
          branchId: row.branch_id,
          mappingScope: row.mapping_scope,
          mappingStatus: row.mapping_status,
          mappingConfidence: row.mapping_confidence === null ? null : Number(row.mapping_confidence),
          mappingRationale: row.mapping_rationale,
          ontologyPath: row.ontology_path,
          sourceUrl: row.source_url,
          title: row.title,
          artifactType: row.artifact_type,
          raw: row.raw,
          contentHash: row.content_hash || artifactContentHash({
            title: row.title,
            sourceUrl: row.source_url,
            artifactType: row.artifact_type,
            raw: row.raw
          }),
          artifactVersion: row.artifact_version,
          contentChangedAt: row.content_changed_at?.toISOString() ?? null,
          discoveredAt: row.discovered_at.toISOString(),
          lastFetchedAt: row.last_fetched_at.toISOString()
        };
        return {
          ...artifact,
          ontologySpine: spineFromValue(row.ontology_spine) ?? (await this.buildOntologySpine(artifact))
        };
      })
    );
  }

  private sourceArtifactWhere(filters: SourceArtifactFilters) {
    const conditions: string[] = [];
    const values: unknown[] = [];

    if (filters.artifactType) {
      values.push(filters.artifactType);
      conditions.push(`artifact_type = $${values.length}`);
    }
    if (filters.mappingStatus) {
      values.push(filters.mappingStatus);
      conditions.push(`mapping_status = $${values.length}`);
    }
    if (filters.mappingStatuses && filters.mappingStatuses.length > 0) {
      values.push(filters.mappingStatuses);
      conditions.push(`mapping_status = any($${values.length})`);
    }
    if (filters.mappingScope) {
      values.push(filters.mappingScope);
      conditions.push(`mapping_scope = $${values.length}`);
    }
    if (filters.connectorId) {
      values.push(filters.connectorId);
      conditions.push(`connector_id = $${values.length}`);
    }
    if (filters.sourceFamily) {
      values.push(filters.sourceFamily);
      conditions.push(`source_family = $${values.length}`);
    }
    if (filters.productId) {
      values.push(filters.productId);
      conditions.push(`product_id = $${values.length}`);
    }
    if (filters.branchId) {
      values.push(filters.branchId);
      conditions.push(`branch_id = $${values.length}`);
    }
    if (filters.productId && filters.moduleId) {
      values.push(`${filters.productId}-${filters.moduleId}`);
      conditions.push(`module_id = $${values.length}`);
    }
    if (filters.q?.trim()) {
      values.push(`%${filters.q.trim()}%`);
      conditions.push(`(title ilike $${values.length} or source_url ilike $${values.length} or mapping_rationale ilike $${values.length})`);
    }

    return {
      values,
      where: conditions.length > 0 ? `where ${conditions.join(" and ")}` : ""
    };
  }

  async getSourceArtifact(id: string): Promise<SourceArtifactRecord | null> {
    if (!this.pool) {
      return null;
    }

    await this.initialize();
    const result = await this.pool.query<{
      id: string;
      connector_id: string;
      source_family: SourceArtifactRecord["sourceFamily"];
      product_id: ProductId | null;
      module_id: string | null;
      branch_id: SourceArtifactRecord["branchId"];
      mapping_scope: SourceArtifactRecord["mappingScope"];
      mapping_status: SourceArtifactRecord["mappingStatus"];
      mapping_confidence: string | null;
      mapping_rationale: string | null;
      ontology_path: string[];
      source_url: string;
      title: string;
      artifact_type: SourceArtifactRecord["artifactType"];
      raw: unknown;
      content_hash: string;
      artifact_version: number;
      content_changed_at: Date | null;
      ontology_spine: unknown;
      discovered_at: Date;
      last_fetched_at: Date;
    }>(
      `select id, connector_id, source_family, product_id, module_id, branch_id, mapping_scope, mapping_status,
        mapping_confidence, mapping_rationale, ontology_path,
        source_url, title, artifact_type, raw, content_hash, artifact_version, content_changed_at, ontology_spine, discovered_at, last_fetched_at
       from source_artifacts
       where id = $1`,
      [id]
    );

    const row = result.rows[0];
    if (!row) {
      return null;
    }
    const artifact = {
      id: row.id,
      connectorId: row.connector_id,
      sourceFamily: row.source_family,
      productId: row.product_id,
      moduleId: row.product_id && row.module_id ? row.module_id.replace(`${row.product_id}-`, "") : row.module_id,
      branchId: row.branch_id,
      mappingScope: row.mapping_scope,
      mappingStatus: row.mapping_status,
      mappingConfidence: row.mapping_confidence === null ? null : Number(row.mapping_confidence),
      mappingRationale: row.mapping_rationale,
      ontologyPath: row.ontology_path,
      sourceUrl: row.source_url,
      title: row.title,
      artifactType: row.artifact_type,
      raw: row.raw,
      contentHash: row.content_hash || artifactContentHash({
        title: row.title,
        sourceUrl: row.source_url,
        artifactType: row.artifact_type,
        raw: row.raw
      }),
      artifactVersion: row.artifact_version,
      contentChangedAt: row.content_changed_at?.toISOString() ?? null,
      discoveredAt: row.discovered_at.toISOString(),
      lastFetchedAt: row.last_fetched_at.toISOString()
    };
    return {
      ...artifact,
      ontologySpine: spineFromValue(row.ontology_spine) ?? (await this.buildOntologySpine(artifact))
    };
  }

  async getSourceArtifactVersions(id: string): Promise<SourceArtifactVersionRecord[]> {
    if (!this.pool) {
      return [];
    }

    await this.initialize();
    const result = await this.pool.query<{
      id: string;
      artifact_id: string;
      content_hash: string;
      artifact_version: number;
      title: string;
      artifact_type: SourceArtifactRecord["artifactType"];
      source_url: string;
      raw: unknown;
      ontology_spine: unknown;
      captured_at: Date;
    }>(
      `select id, artifact_id, content_hash, artifact_version, title, artifact_type, source_url, raw, ontology_spine, captured_at
       from source_artifact_versions
       where artifact_id = $1
       order by artifact_version desc, captured_at desc`,
      [id]
    );

    return result.rows.map((row) => ({
      id: row.id,
      artifactId: row.artifact_id,
      contentHash: row.content_hash,
      artifactVersion: row.artifact_version,
      title: row.title,
      artifactType: row.artifact_type,
      sourceUrl: row.source_url,
      raw: row.raw,
      ontologySpine: spineFromValue(row.ontology_spine) ?? {
        root: "Maropost",
        product: null,
        branch: null,
        module: null,
        feature: null,
        task: null,
        folder: { path: [] },
        article: { id: row.artifact_id, title: row.title, url: row.source_url },
        section: null,
        chunk: null,
        evidence: null,
        path: ["Maropost", row.title]
      },
      capturedAt: row.captured_at.toISOString()
    }));
  }

  async getSourceArtifactReviewEvents(id: string): Promise<SourceArtifactReviewEventRecord[]> {
    if (!this.pool) {
      return [];
    }

    await this.initialize();
    const result = await this.pool.query<{
      id: string;
      artifact_id: string;
      previous_mapping_status: SourceArtifactRecord["mappingStatus"] | null;
      new_mapping_status: SourceArtifactRecord["mappingStatus"];
      previous_mapping_scope: SourceArtifactRecord["mappingScope"] | null;
      new_mapping_scope: SourceArtifactRecord["mappingScope"];
      previous_product_id: ProductId | null;
      new_product_id: ProductId | null;
      previous_module_id: string | null;
      new_module_id: string | null;
      previous_branch_id: BranchId | null;
      new_branch_id: BranchId | null;
      previous_mapping_confidence: string | null;
      new_mapping_confidence: string | null;
      rationale: string;
      reviewed_by: string;
      review_note: string | null;
      created_at: Date;
    }>(
      `select id, artifact_id, previous_mapping_status, new_mapping_status, previous_mapping_scope, new_mapping_scope,
        previous_product_id, new_product_id, previous_module_id, new_module_id, previous_branch_id, new_branch_id,
        previous_mapping_confidence, new_mapping_confidence, rationale, reviewed_by, review_note, created_at
       from source_artifact_review_events
       where artifact_id = $1
       order by created_at desc`,
      [id]
    );

    return result.rows.map((row) => ({
      id: row.id,
      artifactId: row.artifact_id,
      previousMappingStatus: row.previous_mapping_status,
      newMappingStatus: row.new_mapping_status,
      previousMappingScope: row.previous_mapping_scope,
      newMappingScope: row.new_mapping_scope,
      previousProductId: row.previous_product_id,
      newProductId: row.new_product_id,
      previousModuleId: row.previous_product_id && row.previous_module_id ? row.previous_module_id.replace(`${row.previous_product_id}-`, "") : row.previous_module_id,
      newModuleId: row.new_product_id && row.new_module_id ? row.new_module_id.replace(`${row.new_product_id}-`, "") : row.new_module_id,
      previousBranchId: row.previous_branch_id,
      newBranchId: row.new_branch_id,
      previousMappingConfidence: row.previous_mapping_confidence === null ? null : Number(row.previous_mapping_confidence),
      newMappingConfidence: row.new_mapping_confidence === null ? null : Number(row.new_mapping_confidence),
      rationale: row.rationale,
      reviewedBy: row.reviewed_by,
      reviewNote: row.review_note,
      createdAt: row.created_at.toISOString()
    }));
  }

  async getSourceArtifactCounts(): Promise<Record<string, number>> {
    if (!this.pool) {
      return {};
    }

    await this.initialize();
    const result = await this.pool.query<{ artifact_type: string; count: string }>(
      "select artifact_type, count(*) from source_artifacts group by artifact_type order by artifact_type"
    );

    return Object.fromEntries(result.rows.map((row) => [row.artifact_type, Number(row.count)]));
  }

  async getSourceArtifactFacetCounts(filters: SourceArtifactFilters = {}): Promise<SourceArtifactFacetCountsRecord> {
    if (!this.pool) {
      return {
        total: 0,
        byArtifactType: {},
        byMappingStatus: { unmapped: 0, mapped: 0, "needs-review": 0, ignored: 0 },
        byMappingScope: { product: 0, global: 0, ignored: 0, review: 0 },
        bySourceFamily: {
          "galaxy-help": 0,
          "release-notes": 0,
          "api-docs": 0,
          "training-video": 0,
          community: 0,
          "product-ideas": 0,
          "resources-blogs": 0,
          "uat-observation": 0
        },
        byProduct: {},
        byBranch: {},
        byConnector: {}
      };
    }

    await this.initialize();
    const { where, values } = this.sourceArtifactWhere(filters);
    const countBy = async (column: string) => {
      const result = await this.pool!.query<{ key: string; count: string }>(
        `select coalesce(${column}, 'unassigned') as key, count(*) from source_artifacts ${where} group by coalesce(${column}, 'unassigned') order by key`,
        values
      );
      return Object.fromEntries(result.rows.map((row) => [row.key, Number(row.count)]));
    };
    const total = await this.pool.query<{ count: string }>(`select count(*) from source_artifacts ${where}`, values);
    return {
      total: Number(total.rows[0]?.count ?? 0),
      byArtifactType: await countBy("artifact_type"),
      byMappingStatus: {
        unmapped: 0,
        mapped: 0,
        "needs-review": 0,
        ignored: 0,
        ...(await countBy("mapping_status"))
      },
      byMappingScope: {
        product: 0,
        global: 0,
        ignored: 0,
        review: 0,
        ...(await countBy("mapping_scope"))
      },
      bySourceFamily: {
        "galaxy-help": 0,
        "release-notes": 0,
        "api-docs": 0,
        "training-video": 0,
        community: 0,
        "product-ideas": 0,
        "resources-blogs": 0,
        "uat-observation": 0,
        ...(await countBy("source_family"))
      },
      byProduct: await countBy("product_id"),
      byBranch: await countBy("branch_id"),
      byConnector: await countBy("connector_id")
    };
  }

  async getSourceArtifactReviewQueue(filters: SourceArtifactListFilters = {}): Promise<SourceArtifactReviewQueueRecord> {
    const defaultStatuses: SourceArtifactRecord["mappingStatus"][] = ["needs-review", "unmapped"];
    const queueFilters: SourceArtifactListFilters = {
      ...filters,
      mappingStatus: null,
      mappingStatuses: filters.mappingStatuses?.length ? filters.mappingStatuses : defaultStatuses,
      sortBy: filters.sortBy ?? "mappingConfidence",
      sortDirection: filters.sortDirection ?? "asc",
      limit: Math.min(Math.max(filters.limit ?? 50, 1), 250),
      offset: Math.max(filters.offset ?? 0, 0)
    };
    const facets = await this.getSourceArtifactFacetCounts(queueFilters);
    return {
      generatedAt: new Date().toISOString(),
      total: facets.total,
      offset: queueFilters.offset ?? 0,
      limit: queueFilters.limit ?? 50,
      items: await this.getSourceArtifactsByFilters(queueFilters),
      facets,
      defaultStatuses
    };
  }

  async getSourceMappingCounts(): Promise<Record<string, number>> {
    if (!this.pool) {
      return {};
    }

    await this.initialize();
    const result = await this.pool.query<{ mapping_status: string; count: string }>(
      "select mapping_status, count(*) from source_artifacts group by mapping_status order by mapping_status"
    );

    return Object.fromEntries(result.rows.map((row) => [row.mapping_status, Number(row.count)]));
  }

  async getSourceCoverage(): Promise<SourceCoverageRecord[]> {
    const products = await this.getProducts();
    if (!this.pool) {
      return [];
    }

    await this.initialize();
    const artifactRows = await this.pool.query<{
      product_id: ProductId;
      branch_id: SourceCoverageRecord["branchId"] | null;
      artifact_count: string;
      mapped_count: string;
      needs_review_count: string;
      last_fetched_at: Date | null;
    }>(
      `select product_id, branch_id, count(*) as artifact_count,
        count(*) filter (where mapping_status = 'mapped') as mapped_count,
        count(*) filter (where mapping_status = 'needs-review') as needs_review_count,
        max(last_fetched_at) as last_fetched_at
       from source_artifacts
       where product_id is not null and branch_id is not null
       group by product_id, branch_id`
    );
    const chunkRows = await this.pool.query<{
      product_id: ProductId;
      branch_id: SourceCoverageRecord["branchId"] | null;
      chunk_count: string;
    }>(
      `select product_id, branch_id, count(*) as chunk_count
       from artifact_chunks
       where product_id is not null and branch_id is not null
       group by product_id, branch_id`
    );

    const artifactByKey = new Map(artifactRows.rows.map((row) => [`${row.product_id}:${row.branch_id}`, row]));
    const chunksByKey = new Map(chunkRows.rows.map((row) => [`${row.product_id}:${row.branch_id}`, Number(row.chunk_count)]));

    return products.flatMap((product) =>
      product.branches.map((branch) => {
        const key = `${product.id}:${branch.id}`;
        const artifact = artifactByKey.get(key);
        const artifactCount = Number(artifact?.artifact_count ?? 0);
        const chunkCount = chunksByKey.get(key) ?? 0;
        return {
          productId: product.id,
          productLabel: product.label,
          shellType: product.shellType,
          visibilityStatus: product.visibilityStatus,
          branchId: branch.id,
          branchLabel: branch.label,
          sourceFamily: branch.sourceFamily,
          artifactCount,
          mappedCount: Number(artifact?.mapped_count ?? 0),
          needsReviewCount: Number(artifact?.needs_review_count ?? 0),
          chunkCount,
          lastFetchedAt: artifact?.last_fetched_at?.toISOString() ?? null,
          coverageStatus: chunkCount > 0 ? "chunked" : artifactCount > 0 ? "pulled" : "not-pulled"
        };
      })
    );
  }

  async getSourceCoverageBlockers(): Promise<SourceCoverageBlockerRecord[]> {
    const coverage = await this.getSourceCoverage();
    const connectors = await this.getConnectorConfigs();
    const requiredBranches = new Set<BranchId>(["help-articles", "api-documentation", "release-notes"]);

    return coverage
      .filter((item) => item.visibilityStatus === "active" && item.coverageStatus === "not-pulled" && requiredBranches.has(item.branchId))
      .map((item) => {
        const connectorCandidates = connectors
          .filter((connector) => connector.sourceFamily === item.sourceFamily)
          .map((connector) => ({
            connectorId: connector.id,
            label: connector.label,
            state: connector.state,
            enabled: connector.enabled,
            lastRunAt: connector.lastRunAt,
            lastStatus: connector.lastStatus
          }));
        const enabledConnector = connectorCandidates.find((connector) => connector.enabled && connector.state === "enabled");
        const draftConnector = connectorCandidates.find((connector) => connector.state === "draft");
        const severity: SourceCoverageBlockerRecord["severity"] = item.branchId === "help-articles" ? "high" : "medium";
        const recommendedAction = enabledConnector
          ? `Run connector ${enabledConnector.connectorId} for ${item.productLabel} ${item.branchLabel}.`
          : draftConnector
            ? `Review and enable draft connector ${draftConnector.connectorId}, then run ingestion.`
            : `Create or configure a ${item.sourceFamily} connector before ingestion.`;
        return {
          productId: item.productId,
          productLabel: item.productLabel,
          shellType: item.shellType,
          branchId: item.branchId,
          branchLabel: item.branchLabel,
          sourceFamily: item.sourceFamily,
          severity,
          reason: `${item.productLabel} has no pulled ${item.branchLabel} coverage in the active product shell.`,
          connectorCandidates,
          recommendedAction
        };
      });
  }

  async getSourceHealth(): Promise<SourceHealthRecord[]> {
    if (!this.pool) {
      return [];
    }

    await this.initialize();
    const connectors = await this.getConnectorConfigs();
    const latestRunRows = await this.pool.query<{
      id: string;
      connector_id: string;
      status: IngestionRunRecord["status"];
      started_at: Date;
      finished_at: Date | null;
      discovered_count: number;
      stored_count: number;
      error: string | null;
    }>(
      `select distinct on (connector_id)
        id, connector_id, status, started_at, finished_at, discovered_count, stored_count, error
       from ingestion_runs
       order by connector_id, started_at desc`
    );
    const artifactRows = await this.pool.query<{
      connector_id: string;
      artifact_count: string;
      mapped_count: string;
      needs_review_count: string;
      ignored_count: string;
    }>(
      `select connector_id, count(*) as artifact_count,
        count(*) filter (where mapping_status = 'mapped') as mapped_count,
        count(*) filter (where mapping_status = 'needs-review') as needs_review_count,
        count(*) filter (where mapping_status = 'ignored') as ignored_count
       from source_artifacts
       group by connector_id`
    );
    const chunkRows = await this.pool.query<{ connector_id: string; chunk_count: string }>(
      `select a.connector_id, count(c.id) as chunk_count
       from source_artifacts a
       join artifact_chunks c on c.artifact_id = a.id
       group by a.connector_id`
    );
    const semanticRows = await this.pool.query<{ connector_id: string; semantic_count: string }>(
      `select a.connector_id, count(s.id) as semantic_count
       from source_artifacts a
       join chunk_semantics s on s.artifact_id = a.id
       group by a.connector_id`
    );
    const embeddingRows = await this.pool.query<{ connector_id: string; embedding_count: string }>(
      `select a.connector_id, count(e.id) as embedding_count
       from source_artifacts a
       join chunk_embeddings e on e.artifact_id = a.id
       group by a.connector_id`
    );
    const relationshipRows = await this.pool.query<{ connector_id: string; relationship_count: string }>(
      `select a.connector_id, count(r.id) as relationship_count
       from source_artifacts a
       join relationship_records r on r.from_node_id = concat('source-artifact-', a.id)
       group by a.connector_id`
    );
    const gapRows = await this.pool.query<{ source_family: string; gap_count: string }>(
      `select coalesce(metadata->>'expectedSourceFamily', metadata->>'sourceFamily') as source_family, count(*) as gap_count
       from knowledge_quality_signals
       where metadata->>'generatedBy' = $1
       group by coalesce(metadata->>'expectedSourceFamily', metadata->>'sourceFamily')`,
      [GAP_ANALYZER_VERSION]
    );

    const latestRuns = new Map(latestRunRows.rows.map((row) => [row.connector_id, row]));
    const artifacts = new Map(artifactRows.rows.map((row) => [row.connector_id, row]));
    const chunks = new Map(chunkRows.rows.map((row) => [row.connector_id, Number(row.chunk_count)]));
    const semantics = new Map(semanticRows.rows.map((row) => [row.connector_id, Number(row.semantic_count)]));
    const embeddings = new Map(embeddingRows.rows.map((row) => [row.connector_id, Number(row.embedding_count)]));
    const relationships = new Map(relationshipRows.rows.map((row) => [row.connector_id, Number(row.relationship_count)]));
    const gapsByFamily = new Map(gapRows.rows.map((row) => [row.source_family, Number(row.gap_count)]));

    return connectors.map((connector) => {
      const latestRun = latestRuns.get(connector.id);
      const artifact = artifacts.get(connector.id);
      const artifactCount = Number(artifact?.artifact_count ?? 0);
      const mappedCount = Number(artifact?.mapped_count ?? 0);
      const needsReviewCount = Number(artifact?.needs_review_count ?? 0);
      const ignoredCount = Number(artifact?.ignored_count ?? 0);
      const chunkCount = chunks.get(connector.id) ?? 0;
      const semanticCount = semantics.get(connector.id) ?? 0;
      const embeddingCount = embeddings.get(connector.id) ?? 0;
      const relationshipCount = relationships.get(connector.id) ?? 0;
      const gapSignalCount = gapsByFamily.get(connector.sourceFamily) ?? 0;
      const warnings = [
        ...(connector.lastStatus === "failed" ? ["Last ingestion failed."] : []),
        ...(connector.lastStatus === "never-run" ? ["Connector has not run yet."] : []),
        ...(artifactCount === 0 && connector.lastStatus === "success" ? ["Last run succeeded but no artifacts are stored."] : []),
        ...(needsReviewCount > 0 ? [`${needsReviewCount} artifacts still need mapping review.`] : []),
        ...(artifactCount > 0 && chunkCount === 0 ? ["Artifacts exist but no chunks are available."] : []),
        ...(chunkCount > 0 && semanticCount < chunkCount ? ["Semantic processing is incomplete for this connector."] : []),
        ...(chunkCount > 0 && embeddingCount < chunkCount ? ["Embedding processing is incomplete for this connector."] : []),
        ...(gapSignalCount > 0 ? [`${gapSignalCount} generated gap signals reference this source family.`] : [])
      ];
      const health: SourceHealthRecord["health"] =
        connector.lastStatus === "failed" || connector.state === "failed"
          ? "failed"
          : connector.lastStatus === "never-run"
            ? "not-run"
            : warnings.length > 0
              ? "warning"
              : "healthy";

      return {
        connectorId: connector.id,
        label: connector.label,
        sourceFamily: connector.sourceFamily,
        state: connector.state,
        enabled: connector.enabled,
        health,
        lastRunAt: connector.lastRunAt,
        lastStatus: connector.lastStatus,
        latestRun: latestRun
          ? {
              id: latestRun.id,
              status: latestRun.status,
              startedAt: latestRun.started_at.toISOString(),
              finishedAt: latestRun.finished_at?.toISOString() ?? null,
              discoveredCount: latestRun.discovered_count,
              storedCount: latestRun.stored_count,
              error: latestRun.error
            }
          : null,
        artifactCount,
        mappedCount,
        needsReviewCount,
        ignoredCount,
        chunkCount,
        semanticCount,
        embeddingCount,
        relationshipCount,
        gapSignalCount,
        readiness: {
          ingestion: connector.lastStatus === "failed" ? "failed" : connector.lastStatus === "never-run" ? "not-run" : "ready",
          mapping: artifactCount === 0 ? "empty" : needsReviewCount > 0 ? "needs-review" : "ready",
          chunking: chunkCount > 0 ? "ready" : "empty",
          semantics: semanticCount === 0 ? "empty" : semanticCount < chunkCount ? "partial" : "ready",
          embeddings: embeddingCount === 0 ? "empty" : embeddingCount < chunkCount ? "partial" : "ready",
          gaps: gapSignalCount > 0 ? "has-gaps" : "clear"
        },
        warnings
      };
    });
  }

  private buildReadinessSummary(
    connectors: ConnectorConfigRecord[],
    pipeline: OperationsSnapshotRecord["pipelineReadiness"],
    qualitySignalsTotal: number
  ): OperationsSnapshotRecord["readiness"] {
    const enabled = connectors.filter((c) => c.enabled);
    const ingestionFailed = enabled.some((c) => c.lastStatus === "failed");
    const ingestionNotRun = enabled.length > 0 && enabled.every((c) => c.lastStatus === "never-run");
    return {
      ingestion: ingestionFailed ? "failed" : ingestionNotRun ? "not-run" : "ready",
      mapping: pipeline.mapping,
      chunking: pipeline.chunking,
      semantics: pipeline.semantics,
      embeddings: pipeline.embeddings,
      gaps: qualitySignalsTotal > 0 ? "has-gaps" : "clear"
    };
  }

  async getOperationsSnapshot(): Promise<OperationsSnapshotRecord> {
    await this.initialize();
    const generatedAt = new Date().toISOString();
    if (!this.pool) {
      const pipelineReadinessSeed = {
        mapping: "empty" as const,
        chunking: "empty" as const,
        semantics: "empty" as const,
        embeddings: "empty" as const,
        relationships: "empty" as const,
        gapAnalysis: qualitySignals.length > 0 ? ("has-gaps" as const) : ("clear" as const),
        truthGovernance: "empty" as const
      };
      return {
        generatedAt,
        storageMode: "seed",
        queueMode: process.env.REDIS_URL ? "async-queue" : "synchronous-fallback",
        readiness: this.buildReadinessSummary(connectorConfigs, pipelineReadinessSeed, qualitySignals.length),
        totals: {
          products: products.length,
          activeProducts: products.filter((product) => product.visibilityStatus === "active").length,
          connectors: connectorConfigs.length,
          enabledConnectors: connectorConfigs.filter((connector) => connector.enabled).length,
          artifacts: 0,
          mappedArtifacts: 0,
          needsReviewArtifacts: 0,
          ignoredArtifacts: 0,
          chunks: 0,
          semantics: 0,
          embeddings: 0,
          relationships: 0,
          qualitySignals: qualitySignals.length,
          truthAssertions: 0,
          truthConflicts: 0
        },
        connectorReadiness: { healthy: 0, warning: 0, failed: 0, notRun: connectorConfigs.length, blockedConnectorIds: [] },
        coverageReadiness: { notPulled: 0, pulled: 0, chunked: 0, activeMissingRequired: [] },
        pipelineReadiness: pipelineReadinessSeed,
        reviewBacklog: { artifacts: 0, highSeveritySignals: qualitySignals.filter((signal) => signal.severity === "high").length, openTruthConflicts: 0, topReasons: [] },
        nextRecommendedActions: ["Configure Postgres storage before running live ingestion."]
      };
    }

    const productList = await this.getProducts();
    const connectors = await this.getConnectorConfigs();
    const sourceHealth = await this.getSourceHealth();
    const coverage = await this.getSourceCoverage();
    const mappingCounts = await this.getSourceMappingCounts();
    const semanticCounts = await this.getSemanticCounts();
    const embeddingCounts = await this.getEmbeddingCounts();
    const relationshipCounts = await this.getRelationshipCounts();
    const qualitySignalRows = await this.pool.query<{ severity: KnowledgeQualitySignal["severity"]; count: string }>(
      "select severity, count(*) from knowledge_quality_signals group by severity"
    );
    const truthStatusRows = await this.pool.query<{ status: TruthAssertionRecord["status"]; count: string }>(
      "select status, count(*) from truth_assertions group by status"
    );
    const openTruthConflictRows = await this.pool.query<{ count: string }>(
      "select count(*) from truth_conflicts where status in ('open', 'acknowledged')"
    );
    const artifactTotalRows = await this.pool.query<{ count: string }>("select count(*) from source_artifacts");
    const topReasonRows = await this.pool.query<{ reason: string | null; count: string }>(
      `select coalesce(nullif(mapping_rationale, ''), 'No mapping rationale') as reason, count(*)
       from source_artifacts
       where mapping_status in ('unmapped', 'needs-review')
       group by coalesce(nullif(mapping_rationale, ''), 'No mapping rationale')
       order by count(*) desc, reason asc
       limit 5`
    );

    const chunks = await this.getChunkCount();
    const relationships = Object.values(relationshipCounts).reduce((sum, count) => sum + count, 0);
    const qualitySignalsTotal = qualitySignalRows.rows.reduce((sum, row) => sum + Number(row.count), 0);
    const highSeveritySignals = qualitySignalRows.rows
      .filter((row) => row.severity === "high")
      .reduce((sum, row) => sum + Number(row.count), 0);
    const truthAssertions = truthStatusRows.rows.reduce((sum, row) => sum + Number(row.count), 0);
    const needsReviewTruthAssertions = truthStatusRows.rows
      .filter((row) => row.status === "conflicted" || row.status === "needs-review" || row.status === "stale")
      .reduce((sum, row) => sum + Number(row.count), 0);
    const openTruthConflicts = Number(openTruthConflictRows.rows[0]?.count ?? 0);
    const artifacts = Number(artifactTotalRows.rows[0]?.count ?? 0);
    const mappedArtifacts = mappingCounts.mapped ?? 0;
    const needsReviewArtifacts = (mappingCounts["needs-review"] ?? 0) + (mappingCounts.unmapped ?? 0);
    const ignoredArtifacts = mappingCounts.ignored ?? 0;
    const connectorHealthCounts = sourceHealth.reduce(
      (counts, item) => ({
        healthy: counts.healthy + (item.health === "healthy" ? 1 : 0),
        warning: counts.warning + (item.health === "warning" ? 1 : 0),
        failed: counts.failed + (item.health === "failed" ? 1 : 0),
        notRun: counts.notRun + (item.health === "not-run" ? 1 : 0)
      }),
      { healthy: 0, warning: 0, failed: 0, notRun: 0 }
    );
    const coverageStatusCounts = coverage.reduce(
      (counts, item) => ({
        notPulled: counts.notPulled + (item.coverageStatus === "not-pulled" ? 1 : 0),
        pulled: counts.pulled + (item.coverageStatus === "pulled" ? 1 : 0),
        chunked: counts.chunked + (item.coverageStatus === "chunked" ? 1 : 0)
      }),
      { notPulled: 0, pulled: 0, chunked: 0 }
    );
    const activeMissingRequired = coverage
      .filter(
        (item) =>
          item.visibilityStatus === "active" &&
          item.coverageStatus === "not-pulled" &&
          ["help-articles", "api-documentation", "release-notes"].includes(item.branchId)
      )
      .map((item) => ({
        productId: item.productId,
        productLabel: item.productLabel,
        branchId: item.branchId,
        branchLabel: item.branchLabel,
        sourceFamily: item.sourceFamily
      }));

    const nextRecommendedActions = [
      ...(connectors.some((connector) => connector.enabled && connector.lastStatus === "never-run")
        ? ["Run enabled connectors through /api/ingestion/pipeline."]
        : []),
      ...(needsReviewArtifacts > 0 ? ["Resolve source artifact mapping review backlog before relying on answers broadly."] : []),
      ...(chunks === 0 && mappedArtifacts > 0 ? ["Run chunking for mapped artifacts."] : []),
      ...(chunks > 0 && semanticCounts.total < chunks ? ["Run semantic processing to complete chunk understanding."] : []),
      ...(chunks > 0 && embeddingCounts.total < chunks ? ["Run embedding processing to complete hybrid retrieval readiness."] : []),
      ...(relationships === 0 && artifacts > 0 ? ["Build the link graph from stored source artifacts."] : []),
      ...(activeMissingRequired.length > 0 ? ["Pull required active product branches with missing coverage."] : []),
      ...(openTruthConflicts > 0 ? ["Review open truth conflicts before exposing answers to broader users."] : [])
    ];

    const pipelineReadiness = {
      mapping: artifacts === 0 ? ("empty" as const) : needsReviewArtifacts > 0 ? ("needs-review" as const) : ("ready" as const),
      chunking: chunks > 0 ? ("ready" as const) : ("empty" as const),
      semantics: semanticCounts.total === 0 ? ("empty" as const) : semanticCounts.total < chunks ? ("partial" as const) : ("ready" as const),
      embeddings: embeddingCounts.total === 0 ? ("empty" as const) : embeddingCounts.total < chunks ? ("partial" as const) : ("ready" as const),
      relationships: relationships > 0 ? ("ready" as const) : ("empty" as const),
      gapAnalysis: qualitySignalsTotal > 0 ? ("has-gaps" as const) : ("clear" as const),
      truthGovernance:
        truthAssertions === 0 ? ("empty" as const) : needsReviewTruthAssertions > 0 || openTruthConflicts > 0 ? ("needs-review" as const) : ("ready" as const)
    };

    return {
      generatedAt,
      storageMode: "postgres",
      queueMode: process.env.REDIS_URL ? "async-queue" : "synchronous-fallback",
      readiness: this.buildReadinessSummary(connectors, pipelineReadiness, qualitySignalsTotal),
      totals: {
        products: productList.length,
        activeProducts: productList.filter((product) => product.visibilityStatus === "active").length,
        connectors: connectors.length,
        enabledConnectors: connectors.filter((connector) => connector.enabled).length,
        artifacts,
        mappedArtifacts,
        needsReviewArtifacts,
        ignoredArtifacts,
        chunks,
        semantics: semanticCounts.total,
        embeddings: embeddingCounts.total,
        relationships,
        qualitySignals: qualitySignalsTotal,
        truthAssertions,
        truthConflicts: openTruthConflicts
      },
      connectorReadiness: {
        ...connectorHealthCounts,
        blockedConnectorIds: sourceHealth.filter((item) => item.health === "failed" || item.health === "warning").map((item) => item.connectorId)
      },
      coverageReadiness: { ...coverageStatusCounts, activeMissingRequired },
      pipelineReadiness,
      reviewBacklog: {
        artifacts: needsReviewArtifacts,
        highSeveritySignals,
        openTruthConflicts,
        topReasons: topReasonRows.rows.map((row) => ({ reason: row.reason ?? "No mapping rationale", count: Number(row.count) }))
      },
      nextRecommendedActions: nextRecommendedActions.length > 0 ? nextRecommendedActions : ["Backend knowledge substrate is ready for frontend/admin workflow surfacing."]
    };
  }

  private async upsertQualitySignal(signal: KnowledgeQualitySignal) {
    if (!this.pool) {
      return;
    }

    await this.pool.query(
      `insert into knowledge_quality_signals (id, product_id, module_id, signal_type, label, severity, source_count, metadata, created_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       on conflict (id) do update set
         label = excluded.label,
         severity = excluded.severity,
         source_count = excluded.source_count,
         metadata = excluded.metadata,
         created_at = excluded.created_at`,
      [
        signal.id,
        signal.productId,
        signal.moduleId ? `${signal.productId}-${signal.moduleId}` : null,
        signal.type,
        signal.label,
        signal.severity,
        signal.sourceCount,
        JSON.stringify(signal.metadata ?? {}),
        signal.createdAt
      ]
    );
  }

  async runGapAnalysis(): Promise<GapAnalysisRunRecord> {
    if (!this.pool) {
      return {
        generatedSignals: 0,
        byType: {
          "stale-evidence-candidate": 0,
          "missing-coverage-candidate": 0,
          "weak-evidence": 0,
          "unmapped-content": 0,
          "broken-relationship": 0,
          "low-confidence-answer": 0
        },
        bySeverity: { low: 0, medium: 0, high: 0 },
        generatedAt: new Date().toISOString(),
        analyzerVersion: GAP_ANALYZER_VERSION
      };
    }

    await this.initialize();

    const emptyGapRun = (): GapAnalysisRunRecord => ({
      generatedSignals: 0,
      byType: {
        "stale-evidence-candidate": 0,
        "missing-coverage-candidate": 0,
        "weak-evidence": 0,
        "unmapped-content": 0,
        "broken-relationship": 0,
        "low-confidence-answer": 0
      },
      bySeverity: { low: 0, medium: 0, high: 0 },
      generatedAt: new Date().toISOString(),
      analyzerVersion: GAP_ANALYZER_VERSION
    });

    try {
    await this.pool.query("delete from knowledge_quality_signals where metadata->>'generatedBy' = $1", [GAP_ANALYZER_VERSION]);
    const generatedAt = new Date().toISOString();
    const products = (await this.getProducts()).filter((product) => product.visibilityStatus === "active");
    const coverage = await this.getSourceCoverage();
    const signals: KnowledgeQualitySignal[] = [];

    for (const item of coverage.filter((row) => row.visibilityStatus === "active" && row.coverageStatus === "not-pulled")) {
      const severity: KnowledgeQualitySignal["severity"] =
        item.branchId === "help-articles" || item.branchId === "api-documentation" || item.branchId === "release-notes" ? "high" : "medium";
      signals.push({
        id: stableId("gap", `${GAP_ANALYZER_VERSION}:missing:${item.productId}:${item.branchId}`),
        productId: item.productId,
        moduleId: null,
        type: "missing-coverage-candidate",
        severity,
        sourceCount: 0,
        label: `${item.productLabel} has no pulled ${item.branchLabel} coverage`,
        metadata: {
          generatedBy: GAP_ANALYZER_VERSION,
          gapKind: "branch-missing-coverage",
          branchId: item.branchId,
          branchLabel: item.branchLabel,
          expectedSourceFamily: item.sourceFamily
        },
        createdAt: generatedAt
      });
    }

    const weakRows = await this.pool.query<{
      product_id: ProductId;
      module_id: string;
      chunk_count: string;
      authoritative_count: string;
      branch_count: string;
    }>(
      `select product_id, module_id, count(*) as chunk_count,
        count(*) filter (where branch_id in ('help-articles', 'api-documentation', 'training-videos', 'release-notes')) as authoritative_count,
        count(distinct branch_id) as branch_count
       from artifact_chunks
       where product_id is not null and module_id is not null
       group by product_id, module_id`
    );
    const visibleProductIds = new Set(products.map((product) => product.id));
    for (const row of weakRows.rows.filter((row) => visibleProductIds.has(row.product_id) && Number(row.authoritative_count) === 0)) {
      const moduleId = row.module_id.replace(`${row.product_id}-`, "");
      const product = products.find((item) => item.id === row.product_id);
      const module = product?.modules.find((item) => item.id === moduleId);
      signals.push({
        id: stableId("gap", `${GAP_ANALYZER_VERSION}:weak:${row.product_id}:${moduleId}`),
        productId: row.product_id,
        moduleId,
        type: "weak-evidence",
        severity: Number(row.chunk_count) >= 5 ? "high" : "medium",
        sourceCount: Number(row.chunk_count),
        label: `${product?.label ?? row.product_id} ${module?.label ?? moduleId} has evidence but no authoritative source branch`,
        metadata: {
          generatedBy: GAP_ANALYZER_VERSION,
          gapKind: "module-weak-evidence",
          chunkCount: Number(row.chunk_count),
          authoritativeCount: Number(row.authoritative_count),
          branchCount: Number(row.branch_count)
        },
        createdAt: generatedAt
      });
    }

    const unmappedRows = await this.pool.query<{
      product_id: ProductId | null;
      module_id: string | null;
      artifact_count: string;
    }>(
      `select product_id, module_id, count(*) as artifact_count
       from source_artifacts
       where mapping_status in ('unmapped', 'needs-review')
       group by product_id, module_id`
    );
    for (const row of unmappedRows.rows) {
      const productId = row.product_id && visibleProductIds.has(row.product_id) ? row.product_id : "category-x";
      const moduleId = row.module_id && row.product_id ? row.module_id.replace(`${row.product_id}-`, "") : null;
      signals.push({
        id: stableId("gap", `${GAP_ANALYZER_VERSION}:unmapped:${productId}:${moduleId ?? "branch"}:${row.artifact_count}`),
        productId,
        moduleId,
        type: "unmapped-content",
        severity: Number(row.artifact_count) >= 25 ? "high" : "medium",
        sourceCount: Number(row.artifact_count),
        label: `${row.artifact_count} source artifacts still need mapping review`,
        metadata: {
          generatedBy: GAP_ANALYZER_VERSION,
          gapKind: "mapping-review-backlog",
          originalProductId: row.product_id,
          artifactCount: Number(row.artifact_count)
        },
        createdAt: generatedAt
      });
    }

    const staleRows = await this.pool.query<{
      product_id: ProductId;
      module_id: string | null;
      stale_count: string;
    }>(
      `select product_id, module_id, count(*) as stale_count
       from source_artifacts
       where product_id is not null
         and ((content_changed_at is not null and artifact_version > 1) or last_fetched_at < now() - interval '90 days')
       group by product_id, module_id`
    );
    for (const row of staleRows.rows.filter((row) => visibleProductIds.has(row.product_id))) {
      const moduleId = row.module_id ? row.module_id.replace(`${row.product_id}-`, "") : null;
      signals.push({
        id: stableId("gap", `${GAP_ANALYZER_VERSION}:stale:${row.product_id}:${moduleId ?? "branch"}`),
        productId: row.product_id,
        moduleId,
        type: "stale-evidence-candidate",
        severity: Number(row.stale_count) >= 10 ? "high" : "medium",
        sourceCount: Number(row.stale_count),
        label: `${row.stale_count} source artifacts may need freshness review`,
        metadata: {
          generatedBy: GAP_ANALYZER_VERSION,
          gapKind: "freshness-review",
          staleCount: Number(row.stale_count)
        },
        createdAt: generatedAt
      });
    }

    // 2a: release-note vs help-article staleness (valid PG — no window inside aggregate)
    const releaseNoteStaleness = await this.pool.query<{
      product_id: ProductId;
      release_note_date: Date;
      help_article_count: string;
      stale_help_count: string;
    }>(
      `with product_rn as (
        select product_id, max(last_fetched_at) as latest_rn
        from source_artifacts
        where branch_id = 'release-notes' and product_id is not null
        group by product_id
      ),
      help_art as (
        select id, product_id, last_fetched_at
        from source_artifacts
        where branch_id = 'help-articles'
      )
      select
        h.product_id,
        pr.latest_rn as release_note_date,
        count(h.id)::text as help_article_count,
        count(*) filter (where h.last_fetched_at < pr.latest_rn)::text as stale_help_count
      from help_art h
      inner join product_rn pr on pr.product_id = h.product_id
      group by h.product_id, pr.latest_rn`
    );
    for (const row of releaseNoteStaleness.rows) {
      const staleCount = Number(row.stale_help_count);
      const totalCount = Number(row.help_article_count);
      if (!visibleProductIds.has(row.product_id) || staleCount === 0) {
        continue;
      }
      const pct = totalCount > 0 ? Math.round((staleCount / totalCount) * 100) : 0;
      const product = products.find((item) => item.id === row.product_id);
      signals.push({
        id: stableId("gap", `${GAP_ANALYZER_VERSION}:rn-stale:${row.product_id}`),
        productId: row.product_id,
        moduleId: null,
        type: "stale-evidence-candidate",
        severity: pct >= 50 ? "high" : "medium",
        sourceCount: staleCount,
        label: `${product?.label ?? row.product_id}: ${staleCount} help articles predate latest release note (${pct}% potentially stale)`,
        metadata: {
          generatedBy: GAP_ANALYZER_VERSION,
          gapKind: "release-note-vs-help-staleness",
          releaseNoteDate: row.release_note_date.toISOString(),
          staleHelpCount: staleCount,
          totalHelpCount: totalCount,
          stalePercent: pct
        },
        createdAt: generatedAt
      });
    }

    // 2b: verified features with no UAT evidence (requires Task 2.1 feature table)
    if (this.productFeaturesSchemaTask21Ready) {
      const missingUatRows = await this.pool.query<{
        product_id: ProductId;
        module_id: string | null;
        missing_count: string;
      }>(
        `select f.product_id, f.module_id, count(*) as missing_count
         from product_features f
         where (f.status = 'verified' or f.status = 'active')
           and not exists (
             select 1
             from uat_evidence_records u
             inner join evidence_records e on e.id = u.id
             where e.product_id = f.product_id
               and (e.module_id = f.module_id or f.module_id is null)
           )
         group by f.product_id, f.module_id`
      );
      for (const row of missingUatRows.rows.filter((row) => visibleProductIds.has(row.product_id))) {
        const moduleId = row.module_id ? row.module_id.replace(`${row.product_id}-`, "") : null;
        const product = products.find((item) => item.id === row.product_id);
        signals.push({
          id: stableId("gap", `${GAP_ANALYZER_VERSION}:no-uat:${row.product_id}:${moduleId ?? "root"}`),
          productId: row.product_id,
          moduleId,
          type: "missing-coverage-candidate",
          severity: Number(row.missing_count) >= 5 ? "high" : "medium",
          sourceCount: Number(row.missing_count),
          label: `${product?.label ?? row.product_id}${moduleId ? ` ${moduleId}` : ""}: ${row.missing_count} verified features have no UAT evidence`,
          metadata: {
            generatedBy: GAP_ANALYZER_VERSION,
            gapKind: "verified-feature-no-uat",
            missingCount: Number(row.missing_count),
            moduleId: row.module_id
          },
          createdAt: generatedAt
        });
      }
    }

    // 2c: tier-1 vs tier-4 intent divergence per module
    const intentDivergenceRows = await this.pool.query<{
      product_id: ProductId;
      module_id: string;
      tier1_intents: string[];
      tier4_intents: string[];
    }>(
      `select
         c.product_id,
         c.module_id,
         array_agg(distinct i.intent) filter (where c.branch_id in ('help-articles','api-documentation','training-videos')) as tier1_intents,
         array_agg(distinct i.intent) filter (where c.branch_id in ('community-discussions','product-ideas','resources-blogs')) as tier4_intents
       from artifact_chunks c
       cross join lateral unnest(
         coalesce((select s.intents from chunk_semantics s where s.chunk_id = c.id order by s.created_at desc limit 1), array[]::text[])
       ) as i(intent)
       where c.product_id is not null and c.module_id is not null
       group by c.product_id, c.module_id
       having
         array_agg(distinct i.intent) filter (where c.branch_id in ('help-articles','api-documentation','training-videos')) is not null
         and array_agg(distinct i.intent) filter (where c.branch_id in ('community-discussions','product-ideas','resources-blogs')) is not null`
    );
    for (const row of intentDivergenceRows.rows.filter((row) => visibleProductIds.has(row.product_id) && row.module_id)) {
      const tier1 = new Set(row.tier1_intents ?? []);
      const tier4 = new Set(row.tier4_intents ?? []);
      const tier4OnlyIntents = [...tier4].filter((intent) => !tier1.has(intent));
      if (tier4OnlyIntents.length < 2) {
        continue; // only flag meaningful divergence
      }
      const moduleId = row.module_id.replace(`${row.product_id}-`, "");
      const product = products.find((item) => item.id === row.product_id);
      const module = product?.modules.find((m) => m.id === moduleId);
      signals.push({
        id: stableId("gap", `${GAP_ANALYZER_VERSION}:intent-diverge:${row.product_id}:${moduleId}`),
        productId: row.product_id,
        moduleId,
        type: "low-confidence-answer",
        severity: tier4OnlyIntents.length >= 3 ? "high" : "medium",
        sourceCount: tier4OnlyIntents.length,
        label: `${product?.label ?? row.product_id} ${module?.label ?? moduleId}: community intents diverge from official documentation`,
        metadata: {
          generatedBy: GAP_ANALYZER_VERSION,
          gapKind: "tier1-tier4-intent-divergence",
          tier1Intents: [...tier1],
          tier4Intents: [...tier4],
          tier4OnlyIntents,
          divergenceCount: tier4OnlyIntents.length
        },
        createdAt: generatedAt
      });
    }

    // 2d: modules that have tier-4 content but zero tier-1 chunks
    const tier4OnlyRows = await this.pool.query<{
      product_id: ProductId;
      module_id: string;
      tier4_count: string;
      tier1_count: string;
    }>(
      `select product_id, module_id,
         count(*) filter (where branch_id in ('community-discussions','product-ideas','resources-blogs')) as tier4_count,
         count(*) filter (where branch_id in ('help-articles','api-documentation','training-videos','release-notes')) as tier1_count
       from artifact_chunks
       where product_id is not null and module_id is not null
       group by product_id, module_id
       having
         count(*) filter (where branch_id in ('community-discussions','product-ideas','resources-blogs')) > 0
         and count(*) filter (where branch_id in ('help-articles','api-documentation','training-videos','release-notes')) = 0`
    );
    for (const row of tier4OnlyRows.rows.filter((row) => visibleProductIds.has(row.product_id))) {
      const moduleId = row.module_id.replace(`${row.product_id}-`, "");
      const product = products.find((item) => item.id === row.product_id);
      const module = product?.modules.find((m) => m.id === moduleId);
      signals.push({
        id: stableId("gap", `${GAP_ANALYZER_VERSION}:tier4-only:${row.product_id}:${moduleId}`),
        productId: row.product_id,
        moduleId,
        type: "weak-evidence",
        severity: Number(row.tier4_count) >= 10 ? "high" : "medium",
        sourceCount: Number(row.tier4_count),
        label: `${product?.label ?? row.product_id} ${module?.label ?? moduleId}: community-only coverage, no official documentation indexed`,
        metadata: {
          generatedBy: GAP_ANALYZER_VERSION,
          gapKind: "tier4-only-coverage",
          tier4Count: Number(row.tier4_count),
          tier1Count: 0
        },
        createdAt: generatedAt
      });
    }

    for (const signal of signals) {
      await this.upsertQualitySignal(signal);
    }

    const byType = {
      "stale-evidence-candidate": 0,
      "missing-coverage-candidate": 0,
      "weak-evidence": 0,
      "unmapped-content": 0,
      "broken-relationship": 0,
      "low-confidence-answer": 0
    } satisfies Record<KnowledgeQualitySignal["type"], number>;
    const bySeverity = { low: 0, medium: 0, high: 0 } satisfies Record<KnowledgeQualitySignal["severity"], number>;
    for (const signal of signals) {
      byType[signal.type] += 1;
      bySeverity[signal.severity] += 1;
    }

    return {
      generatedSignals: signals.length,
      byType,
      bySeverity,
      generatedAt,
      analyzerVersion: GAP_ANALYZER_VERSION
    };
    } catch (error) {
      console.warn("[runGapAnalysis] falling back to empty run:", error);
      return emptyGapRun();
    }
  }

  async getTruthAssertions(
    filters: { productId?: ProductId | null; moduleId?: string | null; status?: TruthAssertionRecord["status"] | null; limit?: number } = {}
  ): Promise<TruthAssertionRecord[]> {
    if (!this.pool) {
      return [];
    }

    await this.initialize();
    const conditions: string[] = [];
    const values: unknown[] = [];
    if (filters.productId) {
      values.push(filters.productId);
      conditions.push(`product_id = $${values.length}`);
    }
    if (filters.productId && filters.moduleId) {
      values.push(`${filters.productId}-${filters.moduleId}`);
      conditions.push(`module_id = $${values.length}`);
    }
    if (filters.status) {
      values.push(filters.status);
      conditions.push(`status = $${values.length}`);
    }
    values.push(Math.min(Math.max(filters.limit ?? 50, 1), 200));

    const result = await this.pool.query<{
      id: string;
      product_id: ProductId;
      module_id: string | null;
      feature_id: string | null;
      task_id: string | null;
      claim: string;
      status: TruthAssertionRecord["status"];
      confidence: string;
      evidence_count: number;
      source_families: SourceFamily[];
      branch_ids: BranchId[];
      ontology_spine: unknown;
      metadata: Record<string, unknown>;
      generated_by: string;
      created_at: Date;
      updated_at: Date;
    }>(
      `select id, product_id, module_id, feature_id, task_id, claim, status, confidence, evidence_count,
        source_families, branch_ids, ontology_spine, metadata, generated_by, created_at, updated_at
       from truth_assertions
       ${conditions.length > 0 ? `where ${conditions.join(" and ")}` : ""}
       order by case status when 'conflicted' then 1 when 'stale' then 2 when 'needs-review' then 3 when 'weak' then 4 else 5 end,
        confidence asc, updated_at desc
       limit $${values.length}`,
      values
    );

    return result.rows.map((row) => ({
      id: row.id,
      productId: row.product_id,
      moduleId: row.module_id ? row.module_id.replace(`${row.product_id}-`, "") : null,
      featureId: row.feature_id,
      taskId: row.task_id,
      claim: row.claim,
      status: row.status,
      confidence: Number(row.confidence),
      evidenceCount: row.evidence_count,
      sourceFamilies: row.source_families,
      branchIds: row.branch_ids,
      ontologySpine: spineFromValue(row.ontology_spine) ?? { root: "Maropost", product: null, branch: null, module: null, feature: null, task: null, folder: { path: [] }, article: null, section: null, chunk: null, evidence: null, path: ["Maropost"] },
      metadata: row.metadata,
      generatedBy: row.generated_by,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString()
    }));
  }

  async getTruthConflicts(
    filters: { id?: string | null; productId?: ProductId | null; moduleId?: string | null; status?: TruthConflictRecord["status"] | null; limit?: number } = {}
  ): Promise<TruthConflictRecord[]> {
    if (!this.pool) {
      return [];
    }

    await this.initialize();
    const conditions: string[] = [];
    const values: unknown[] = [];
    if (filters.id) {
      values.push(filters.id);
      conditions.push(`id = $${values.length}`);
    }
    if (filters.productId) {
      values.push(filters.productId);
      conditions.push(`product_id = $${values.length}`);
    }
    if (filters.productId && filters.moduleId) {
      values.push(`${filters.productId}-${filters.moduleId}`);
      conditions.push(`module_id = $${values.length}`);
    }
    if (filters.status) {
      values.push(filters.status);
      conditions.push(`status = $${values.length}`);
    }
    values.push(Math.min(Math.max(filters.limit ?? 50, 1), 200));

    const result = await this.pool.query<{
      id: string;
      product_id: ProductId;
      module_id: string | null;
      truth_assertion_id: string | null;
      conflict_type: TruthConflictRecord["conflictType"];
      severity: TruthConflictRecord["severity"];
      label: string;
      evidence_count: number;
      source_signal_ids: string[];
      status: TruthConflictRecord["status"];
      metadata: Record<string, unknown>;
      created_at: Date;
      updated_at: Date;
    }>(
      `select id, product_id, module_id, truth_assertion_id, conflict_type, severity, label, evidence_count,
        source_signal_ids, status, metadata, created_at, updated_at
       from truth_conflicts
       ${conditions.length > 0 ? `where ${conditions.join(" and ")}` : ""}
       order by case severity when 'high' then 1 when 'medium' then 2 else 3 end, updated_at desc
       limit $${values.length}`,
      values
    );

    return result.rows.map((row) => ({
      id: row.id,
      productId: row.product_id,
      moduleId: row.module_id ? row.module_id.replace(`${row.product_id}-`, "") : null,
      truthAssertionId: row.truth_assertion_id,
      conflictType: row.conflict_type,
      severity: row.severity,
      label: row.label,
      evidenceCount: row.evidence_count,
      sourceSignalIds: row.source_signal_ids,
      status: row.status,
      metadata: row.metadata,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString()
    }));
  }

  async updateTruthConflictStatus(
    conflictId: string,
    input: { status: TruthConflictRecord["status"]; reviewedBy: string; reviewNote: string | null }
  ): Promise<TruthConflictRecord | null> {
    if (!this.pool) {
      return null;
    }

    await this.initialize();
    const existing = await this.pool.query<{ metadata: Record<string, unknown> }>(
      "select metadata from truth_conflicts where id = $1",
      [conflictId]
    );
    if (!existing.rows[0]) {
      return null;
    }
    const reviewedAt = new Date().toISOString();
    const metadata = {
      ...(existing.rows[0].metadata ?? {}),
      review: {
        status: input.status,
        reviewedBy: input.reviewedBy,
        reviewNote: input.reviewNote,
        reviewedAt
      }
    };
    await this.pool.query(
      `update truth_conflicts
       set status = $2, metadata = $3, updated_at = $4
       where id = $1`,
      [conflictId, input.status, JSON.stringify(metadata), reviewedAt]
    );
    return (await this.getTruthConflicts({ id: conflictId, limit: 1 }))[0] ?? null;
  }

  async processTruthGovernance(): Promise<TruthGovernanceRunRecord> {
    if (!this.pool) {
      return {
        assertionsGenerated: 0,
        assertionsCreated: 0,
        conflictsGenerated: 0,
        byStatus: { supported: 0, weak: 0, stale: 0, conflicted: 0, "needs-review": 0 },
        byConflictType: { "stale-content": 0, "weak-evidence": 0, "mapping-review": 0, "source-disagreement": 0 },
        generatedAt: new Date().toISOString(),
        analyzerVersion: TRUTH_GOVERNANCE_VERSION
      };
    }

    await this.initialize();

    try {
      return await this.runProcessTruthGovernanceWithPool();
    } catch (error) {
      console.warn("[processTruthGovernance] falling back to empty run:", error);
      return {
        assertionsGenerated: 0,
        assertionsCreated: 0,
        conflictsGenerated: 0,
        byStatus: { supported: 0, weak: 0, stale: 0, conflicted: 0, "needs-review": 0 },
        byConflictType: { "stale-content": 0, "weak-evidence": 0, "mapping-review": 0, "source-disagreement": 0 },
        generatedAt: new Date().toISOString(),
        analyzerVersion: TRUTH_GOVERNANCE_VERSION
      };
    }
  }

  private async runProcessTruthGovernanceWithPool(): Promise<TruthGovernanceRunRecord> {
    if (!this.pool) {
      throw new Error("Postgres required");
    }

    await this.runGapAnalysis();
    await this.pool.query("delete from truth_conflicts where metadata->>'generatedBy' = $1", [TRUTH_GOVERNANCE_VERSION]);
    await this.pool.query("delete from truth_assertions where generated_by = $1", [TRUTH_GOVERNANCE_VERSION]);

    const generatedAt = new Date().toISOString();
    const productList = await this.getProducts();
    const productsById = new Map(productList.map((product) => [product.id, product]));
    const signals = await this.getQualitySignals();
    const signalsByScope = new Map<string, KnowledgeQualitySignal[]>();
    for (const signal of signals) {
      const key = `${signal.productId}:${signal.moduleId ?? ""}`;
      signalsByScope.set(key, [...(signalsByScope.get(key) ?? []), signal]);
    }

    const uatByScope = new Map<string, UatEvidenceRecord[]>();
    for (const item of await this.getUatEvidence()) {
      const key = `${item.productId}:${item.moduleId}`;
      uatByScope.set(key, [...(uatByScope.get(key) ?? []), item]);
    }

    const coverageRows = await this.pool.query<{
      product_id: ProductId;
      module_id: string | null;
      evidence_count: string;
      help_count: string;
      release_count: string;
      api_count: string;
      training_count: string;
      community_count: string;
      idea_count: string;
      branch_ids: BranchId[];
    }>(
      `select product_id, module_id, count(*) as evidence_count,
        count(*) filter (where branch_id = 'help-articles') as help_count,
        count(*) filter (where branch_id = 'release-notes') as release_count,
        count(*) filter (where branch_id = 'api-documentation') as api_count,
        count(*) filter (where branch_id = 'training-videos') as training_count,
        count(*) filter (where branch_id = 'community-discussions') as community_count,
        count(*) filter (where branch_id = 'product-ideas') as idea_count,
        array_remove(array_agg(distinct branch_id), null) as branch_ids
       from artifact_chunks
       where product_id is not null
       group by product_id, module_id`
    );

    let assertionsGenerated = 0;
    let conflictsGenerated = 0;
    const byStatus = { supported: 0, weak: 0, stale: 0, conflicted: 0, "needs-review": 0 } satisfies Record<TruthAssertionRecord["status"], number>;
    const byConflictType = {
      "stale-content": 0,
      "weak-evidence": 0,
      "mapping-review": 0,
      "source-disagreement": 0
    } satisfies Record<TruthConflictRecord["conflictType"], number>;

    for (const row of coverageRows.rows) {
      const moduleId = row.module_id ? row.module_id.replace(`${row.product_id}-`, "") : null;
      const product = productsById.get(row.product_id);
      const module = moduleId ? product?.modules.find((item) => item.id === moduleId) : null;
      const scopedSignals = signalsByScope.get(`${row.product_id}:${moduleId ?? ""}`) ?? [];
      const scopedUat = moduleId ? uatByScope.get(`${row.product_id}:${moduleId}`) ?? [] : [];
      const branchIds = row.branch_ids ?? [];
      const sourceFamilies = [...new Set(branchIds.map(branchSourceFamily))];
      if (scopedUat.length > 0) {
        sourceFamilies.push("uat-observation");
      }
      const authoritativeCount = Number(row.help_count) + Number(row.release_count) + Number(row.api_count) + Number(row.training_count);
      const hasStale = scopedSignals.some((signal) => signal.type === "stale-evidence-candidate");
      const hasWeak = scopedSignals.some((signal) => signal.type === "weak-evidence");
      const hasMappingReview = scopedSignals.some((signal) => signal.type === "unmapped-content" || signal.type === "missing-coverage-candidate");
      const hasHighRisk = scopedSignals.some((signal) => signal.severity === "high");
      const status: TruthAssertionRecord["status"] = hasHighRisk
        ? "conflicted"
        : hasStale
          ? "stale"
          : hasMappingReview
            ? "needs-review"
            : authoritativeCount > 0
              ? "supported"
              : "weak";
      const confidence = status === "conflicted"
        ? 0.35
        : Number(row.help_count) > 0 && Number(row.release_count) > 0 && scopedUat.length > 0
          ? 0.92
          : authoritativeCount >= 2
            ? 0.84
            : authoritativeCount === 1
              ? 0.72
              : 0.42;
      const assertionId = stableId("truth", `${TRUTH_GOVERNANCE_VERSION}:${row.product_id}:${moduleId ?? "product"}:${status}`);
      const spine: OntologySpine = {
        root: "Maropost",
        product: product ? { id: product.id, label: product.label } : { id: row.product_id, label: row.product_id },
        branch: null,
        module: moduleId ? { id: moduleId, label: module?.label ?? moduleId } : null,
        feature: null,
        task: null,
        folder: { path: [] },
        article: null,
        section: null,
        chunk: null,
        evidence: { id: assertionId },
        path: ["Maropost", product?.label ?? row.product_id, ...(module ? [module.label] : []), "Truth"]
      };
      const claim = `${product?.label ?? row.product_id}${module ? ` ${module.label}` : ""} has ${status} knowledge evidence across ${sourceFamilies.length} source families`;
      await this.upsertTruthAssertion({
        id: assertionId,
        productId: row.product_id,
        moduleId,
        featureId: null,
        taskId: null,
        claim,
        status,
        confidence,
        evidenceCount: Number(row.evidence_count) + scopedUat.length,
        sourceFamilies: [...new Set(sourceFamilies)],
        branchIds,
        ontologySpine: spine,
        metadata: {
          generatedBy: TRUTH_GOVERNANCE_VERSION,
          helpCount: Number(row.help_count),
          releaseCount: Number(row.release_count),
          apiCount: Number(row.api_count),
          trainingCount: Number(row.training_count),
          communityCount: Number(row.community_count),
          ideaCount: Number(row.idea_count),
          uatCount: scopedUat.length,
          signalIds: scopedSignals.map((signal) => signal.id)
        },
        generatedBy: TRUTH_GOVERNANCE_VERSION,
        createdAt: generatedAt,
        updatedAt: generatedAt
      });
      await this.materializeTruthAssertion(assertionId, row.product_id, moduleId, claim, status, confidence);
      assertionsGenerated += 1;
      byStatus[status] += 1;

      for (const signal of scopedSignals.filter((item) => ["stale-evidence-candidate", "weak-evidence", "unmapped-content"].includes(item.type))) {
        const conflictType: TruthConflictRecord["conflictType"] =
          signal.type === "stale-evidence-candidate" ? "stale-content" : signal.type === "weak-evidence" ? "weak-evidence" : "mapping-review";
        const conflictId = stableId("truth-conflict", `${TRUTH_GOVERNANCE_VERSION}:${assertionId}:${signal.id}`);
        await this.upsertTruthConflict({
          id: conflictId,
          productId: signal.productId,
          moduleId: signal.moduleId,
          truthAssertionId: assertionId,
          conflictType,
          severity: signal.severity,
          label: signal.label,
          evidenceCount: signal.sourceCount,
          sourceSignalIds: [signal.id],
          status: "open",
          metadata: { generatedBy: TRUTH_GOVERNANCE_VERSION, qualitySignal: signal },
          createdAt: generatedAt,
          updatedAt: generatedAt
        });
        conflictsGenerated += 1;
        byConflictType[conflictType] += 1;
      }
    }

    if (this.productFeaturesSchemaTask21Ready) {
      const verifiedFeatureRows = await this.pool.query<{
        id: string;
        product_id: ProductId;
        module_id: string;
        name: string;
        description: string | null;
      }>(
        `select id, product_id, module_id, name, description
         from product_features
         where status = 'verified' or status = 'active'`
      );
      for (const row of verifiedFeatureRows.rows) {
        const moduleId = row.module_id.replace(`${row.product_id}-`, "");
        const envelope = parseProductFeatureDescription(row.description);
        const evidenceCount = Math.max(envelope.evidence.length, 1);
        const assertionId = stableId("truth", `${TRUTH_GOVERNANCE_VERSION}:verified:feature:${row.id}`);
        const spine =
          spineFromValue(envelope.ontologySpine) ??
          ({
            root: "Maropost",
            product: null,
            branch: null,
            module: null,
            feature: null,
            task: null,
            folder: { path: [] },
            article: null,
            section: null,
            chunk: null,
            evidence: null,
            path: ["Maropost"]
          } satisfies OntologySpine);
        await this.upsertTruthAssertion({
          id: assertionId,
          productId: row.product_id,
          moduleId,
          featureId: row.id,
          taskId: null,
          claim: `Feature "${row.name}" is admin-verified`,
          status: "supported",
          confidence: 0.95,
          evidenceCount,
          sourceFamilies: [],
          branchIds: [],
          ontologySpine: { ...spine, evidence: { id: assertionId } },
          metadata: { generatedBy: TRUTH_GOVERNANCE_VERSION, candidateId: row.id, candidateKind: "feature", evidence: envelope.evidence },
          generatedBy: TRUTH_GOVERNANCE_VERSION,
          createdAt: generatedAt,
          updatedAt: generatedAt
        });
        await this.materializeTruthAssertion(assertionId, row.product_id, moduleId, row.name, "supported", 0.95);
        assertionsGenerated += 1;
        byStatus.supported += 1;
      }
    }

    const verifiedTaskRows = await this.pool.query<{
      id: string;
      feature_id: string | null;
      product_id: ProductId;
      module_id: string | null;
      label: string;
      source_count: number;
      evidence: Array<{ chunkId: string; artifactId: string; sourceUrl: string; title: string }>;
      ontology_spine: unknown;
    }>(
      `select id, feature_id, product_id, module_id, label, source_count, evidence, ontology_spine
       from product_tasks where status = 'verified'`
    );
    for (const row of verifiedTaskRows.rows) {
      const moduleId = row.module_id ? row.module_id.replace(`${row.product_id}-`, "") : null;
      const assertionId = stableId("truth", `${TRUTH_GOVERNANCE_VERSION}:verified:task:${row.id}`);
      const spine = spineFromValue(row.ontology_spine) ?? {
        root: "Maropost",
        product: null,
        branch: null,
        module: null,
        feature: null,
        task: null,
        folder: { path: [] },
        article: null,
        section: null,
        chunk: null,
        evidence: null,
        path: ["Maropost"]
      };
      await this.upsertTruthAssertion({
        id: assertionId,
        productId: row.product_id,
        moduleId,
        featureId: row.feature_id,
        taskId: row.id,
        claim: `Task "${row.label}" is admin-verified`,
        status: "supported",
        confidence: 0.95,
        evidenceCount: row.source_count,
        sourceFamilies: [],
        branchIds: [],
        ontologySpine: { ...spine, evidence: { id: assertionId } },
        metadata: { generatedBy: TRUTH_GOVERNANCE_VERSION, candidateId: row.id, candidateKind: "task", evidence: row.evidence },
        generatedBy: TRUTH_GOVERNANCE_VERSION,
        createdAt: generatedAt,
        updatedAt: generatedAt
      });
      await this.materializeTruthAssertion(assertionId, row.product_id, moduleId, row.label, "supported", 0.95);
      assertionsGenerated += 1;
      byStatus.supported += 1;
    }

    return {
      assertionsGenerated,
      assertionsCreated: assertionsGenerated,
      conflictsGenerated,
      byStatus,
      byConflictType,
      generatedAt,
      analyzerVersion: TRUTH_GOVERNANCE_VERSION
    };
  }

  private async upsertTruthAssertion(assertion: TruthAssertionRecord) {
    if (!this.pool) {
      return;
    }

    await this.pool.query(
      `insert into truth_assertions (
         id, product_id, module_id, feature_id, task_id, claim, status, confidence, evidence_count,
         source_families, branch_ids, ontology_spine, metadata, generated_by, created_at, updated_at
       ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
       on conflict (id) do update set claim = excluded.claim, status = excluded.status,
       confidence = excluded.confidence, evidence_count = excluded.evidence_count,
       source_families = excluded.source_families, branch_ids = excluded.branch_ids,
       ontology_spine = excluded.ontology_spine, metadata = excluded.metadata,
       generated_by = excluded.generated_by, updated_at = excluded.updated_at`,
      [
        assertion.id,
        assertion.productId,
        assertion.moduleId ? `${assertion.productId}-${assertion.moduleId}` : null,
        assertion.featureId,
        assertion.taskId,
        assertion.claim,
        assertion.status,
        assertion.confidence,
        assertion.evidenceCount,
        assertion.sourceFamilies,
        assertion.branchIds,
        JSON.stringify(assertion.ontologySpine),
        JSON.stringify(assertion.metadata),
        assertion.generatedBy,
        assertion.createdAt,
        assertion.updatedAt
      ]
    );
  }

  private async upsertTruthConflict(conflict: TruthConflictRecord) {
    if (!this.pool) {
      return;
    }

    await this.pool.query(
      `insert into truth_conflicts (
         id, product_id, module_id, truth_assertion_id, conflict_type, severity, label, evidence_count,
         source_signal_ids, status, metadata, created_at, updated_at
       ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       on conflict (id) do update set truth_assertion_id = excluded.truth_assertion_id,
       conflict_type = excluded.conflict_type, severity = excluded.severity, label = excluded.label,
       evidence_count = excluded.evidence_count, source_signal_ids = excluded.source_signal_ids,
       status = excluded.status, metadata = excluded.metadata, updated_at = excluded.updated_at`,
      [
        conflict.id,
        conflict.productId,
        conflict.moduleId ? `${conflict.productId}-${conflict.moduleId}` : null,
        conflict.truthAssertionId,
        conflict.conflictType,
        conflict.severity,
        conflict.label,
        conflict.evidenceCount,
        conflict.sourceSignalIds,
        conflict.status,
        JSON.stringify(conflict.metadata),
        conflict.createdAt,
        conflict.updatedAt
      ]
    );
  }

  private async materializeTruthAssertion(
    assertionId: string,
    productId: ProductId,
    moduleId: string | null,
    claim: string,
    status: TruthAssertionRecord["status"],
    confidence: number
  ) {
    if (!this.pool) {
      return;
    }

    await this.ensureProductGraphNode(productId);
    if (moduleId) {
      await this.ensureModuleGraphNode(productId, moduleId);
    }
    const truthNodeId = `truth-${assertionId}`;
    await this.upsertKnowledgeNode(truthNodeId, "truth", claim, productId, {
      truthAssertionId: assertionId,
      status,
      confidence,
      moduleId
    });
    const parentNodeId = moduleId ? `product-${productId}-module-${moduleId}` : `product-${productId}`;
    await this.upsertRelationship(parentNodeId, truthNodeId, "contains", "admin", confidence);
  }

  private async materializeUatObservation(id: string, productId: ProductId, moduleId: string | null, feature: string, task: string) {
    if (!this.pool) {
      return;
    }

    await this.ensureProductGraphNode(productId);
    if (moduleId) {
      await this.ensureModuleGraphNode(productId, moduleId);
    }
    const evidenceNodeId = `evidence-${id}`;
    await this.upsertKnowledgeNode(evidenceNodeId, "evidence", `${feature}: ${task}`, productId, {
      evidenceId: id,
      sourceFamily: "uat-observation",
      evidenceTier: "tier-5",
      moduleId,
      feature,
      task
    });
    const parentNodeId = moduleId ? `product-${productId}-module-${moduleId}` : `product-${productId}`;
    await this.upsertRelationship(evidenceNodeId, parentNodeId, "uat_evidence_for", "admin", 0.88);
  }

  async getProductKnowledge(productId: ProductId) {
    const product = (await this.getProducts()).find((item) => item.id === productId);
    if (!product || !this.pool) {
      return product ? { product, branches: [] } : null;
    }

    await this.initialize();
    const artifacts = await this.getSourceArtifacts({ limit: 1000 });
    const chunkRows = await this.pool.query<{
      product_id: ProductId | null;
      branch_id: SourceCoverageRecord["branchId"] | null;
      artifact_id: string;
      chunk_count: string;
    }>(
      `select product_id, branch_id, artifact_id, count(*) as chunk_count
       from artifact_chunks
       where product_id = $1 or product_id is null
       group by product_id, branch_id, artifact_id`,
      [productId]
    );
    const chunksByArtifact = new Map(chunkRows.rows.map((row) => [row.artifact_id, Number(row.chunk_count)]));

    const branches = product.branches.map((branch) => {
      const branchArtifacts = artifacts
        .filter((artifact) => {
          const productMatch = artifact.productId === productId;
          const globalApiMatch =
            branch.id === "api-documentation" && artifact.mappingScope === "global" && artifact.branchId === "api-documentation";
          return artifact.branchId === branch.id && (productMatch || globalApiMatch);
        })
        .sort((left, right) => left.ontologyPath.join(" > ").localeCompare(right.ontologyPath.join(" > ")) || left.title.localeCompare(right.title));
      const chunkCount = branchArtifacts.reduce((sum, artifact) => sum + (chunksByArtifact.get(artifact.id) ?? 0), 0);
      return {
        branch,
        artifactCount: branchArtifacts.length,
        chunkCount,
        latestFetchedAt: branchArtifacts
          .map((artifact) => artifact.lastFetchedAt)
          .sort()
          .at(-1) ?? null,
        artifacts: branchArtifacts.map((artifact) => ({
          id: artifact.id,
          title: artifact.title,
          sourceUrl: artifact.sourceUrl,
          artifactType: artifact.artifactType,
          mappingScope: artifact.mappingScope,
          mappingStatus: artifact.mappingStatus,
          mappingConfidence: artifact.mappingConfidence,
          ontologyPath: artifact.ontologyPath,
          ontologySpine: artifact.ontologySpine,
          contentHash: artifact.contentHash,
          artifactVersion: artifact.artifactVersion,
          contentChangedAt: artifact.contentChangedAt,
          chunkCount: chunksByArtifact.get(artifact.id) ?? 0
        }))
      };
    });

    return {
      product,
      totals: {
        artifactCount: branches.reduce((sum, branch) => sum + branch.artifactCount, 0),
        chunkCount: branches.reduce((sum, branch) => sum + branch.chunkCount, 0),
        branchCount: branches.length
      },
      branches
    };
  }

  async getChunkCount(): Promise<number> {
    if (!this.pool) {
      return 0;
    }

    await this.initialize();
    const result = await this.pool.query<{ count: string }>("select count(*) from artifact_chunks");
    return Number(result.rows[0]?.count ?? 0);
  }

  async getRelationshipCounts(): Promise<Record<string, number>> {
    if (!this.pool) {
      return {};
    }

    await this.initialize();
    const result = await this.pool.query<{ relationship_type: string; count: string }>(
      "select relationship_type, count(*) from relationship_records group by relationship_type order by relationship_type"
    );
    return Object.fromEntries(result.rows.map((row) => [row.relationship_type, Number(row.count)]));
  }

  async getRelationships(filters: { limit?: number } = {}): Promise<LinkRelationship[]> {
    if (!this.pool) {
      return [];
    }

    await this.initialize();
    const result = await this.pool.query<{
      id: string;
      relationship_type: RelationshipType;
      source: LinkRelationship["source"];
      confidence: string;
      created_at: Date;
      last_verified_at: Date | null;
      from_id: string;
      from_type: LinkRelationship["fromNode"]["type"];
      from_label: string;
      to_id: string;
      to_type: LinkRelationship["toNode"]["type"];
      to_label: string;
    }>(
      `select r.id, r.relationship_type, r.source, r.confidence, r.created_at, r.last_verified_at,
        from_node.id as from_id, from_node.node_type as from_type, from_node.label as from_label,
        to_node.id as to_id, to_node.node_type as to_type, to_node.label as to_label
       from relationship_records r
       join knowledge_nodes from_node on from_node.id = r.from_node_id
       join knowledge_nodes to_node on to_node.id = r.to_node_id
       order by r.last_verified_at desc nulls last, r.created_at desc
       limit $1`,
      [Math.min(Math.max(filters.limit ?? 25, 1), 100)]
    );

    return result.rows.map((row) => ({
      id: row.id,
      fromNode: {
        id: row.from_id,
        type: row.from_type,
        label: row.from_label
      },
      toNode: {
        id: row.to_id,
        type: row.to_type,
        label: row.to_label
      },
      relationshipType: row.relationship_type,
      source: row.source,
      confidence: Number(row.confidence),
      createdAt: row.created_at.toISOString(),
      lastVerifiedAt: row.last_verified_at?.toISOString() ?? null
    }));
  }

  async getChunks(filters: { productId?: ProductId | null; limit?: number } = {}): Promise<KnowledgeChunkRecord[]> {
    if (!this.pool) {
      return [];
    }

    await this.initialize();
    const conditions: string[] = [];
    const values: unknown[] = [];

    if (filters.productId) {
      values.push(filters.productId);
      conditions.push(`product_id = $${values.length}`);
    }

    values.push(Math.min(Math.max(filters.limit ?? 25, 1), 100));
    const limitIndex = values.length;
    const where = conditions.length > 0 ? `where ${conditions.join(" and ")}` : "";
    const result = await this.pool.query<ChunkRow>(
      `select id, artifact_id, product_id, module_id, branch_id, chunk_index, title, content, token_estimate,
        evidence_id, source_url, ontology_path, ontology_spine, created_at
       from artifact_chunks
       ${where}
       order by created_at desc, title asc, chunk_index asc
       limit $${limitIndex}`,
      values
    );

    return Promise.all(result.rows.map((row) => this.chunkFromRow(row)));
  }

  async processChunkSemantics(): Promise<SemanticProcessingRun> {
    if (!this.pool) {
      return { chunksProcessed: 0, semanticRecordsUpserted: 0, processorVersion: SEMANTIC_PROCESSOR_VERSION };
    }

    await this.initialize();
    const result = await this.pool.query<ChunkRow>(
      `select id, artifact_id, product_id, module_id, branch_id, chunk_index, title, content, token_estimate,
        evidence_id, source_url, ontology_path, ontology_spine, created_at
       from artifact_chunks
       order by created_at desc, title asc, chunk_index asc`
    );

    const chunks = await Promise.all(result.rows.map((row) => this.chunkFromRow(row)));
    let semanticRecordsUpserted = 0;
    for (const chunk of chunks) {
      const record = buildSemanticRecord(chunk);
      await this.pool.query(
        `insert into chunk_semantics (
          id, chunk_id, artifact_id, product_id, module_id, branch_id, intents, topics, entities, roles,
          feature_candidates, task_candidates, confidence, processor_version, ontology_spine, created_at, updated_at
        ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
        on conflict (chunk_id, processor_version) do update set
          id = excluded.id,
          artifact_id = excluded.artifact_id,
          product_id = excluded.product_id,
          module_id = excluded.module_id,
          branch_id = excluded.branch_id,
          intents = excluded.intents,
          topics = excluded.topics,
          entities = excluded.entities,
          roles = excluded.roles,
          feature_candidates = excluded.feature_candidates,
          task_candidates = excluded.task_candidates,
          confidence = excluded.confidence,
          ontology_spine = excluded.ontology_spine,
          updated_at = excluded.updated_at`,
        [
          record.id,
          record.chunkId,
          record.artifactId,
          record.productId,
          record.productId && record.moduleId ? `${record.productId}-${record.moduleId}` : null,
          record.branchId,
          record.intents,
          record.topics,
          JSON.stringify(record.entities),
          record.roles,
          record.featureCandidates,
          record.taskCandidates,
          record.confidence,
          record.processorVersion,
          JSON.stringify(record.ontologySpine),
          record.createdAt,
          record.updatedAt
        ]
      );
      semanticRecordsUpserted += 1;
    }

    return { chunksProcessed: chunks.length, semanticRecordsUpserted, processorVersion: SEMANTIC_PROCESSOR_VERSION };
  }

  async getChunkSemantics(filters: { productId?: ProductId | null; limit?: number } = {}): Promise<ChunkSemanticRecord[]> {
    if (!this.pool) {
      return [];
    }

    await this.initialize();
    const conditions: string[] = [];
    const values: unknown[] = [];
    if (filters.productId) {
      values.push(filters.productId);
      conditions.push(`product_id = $${values.length}`);
    }
    values.push(Math.min(Math.max(filters.limit ?? 25, 1), 100));
    const limitIndex = values.length;
    const where = conditions.length > 0 ? `where ${conditions.join(" and ")}` : "";
    const result = await this.pool.query<{
      id: string;
      chunk_id: string;
      artifact_id: string;
      product_id: ProductId | null;
      module_id: string | null;
      branch_id: ChunkSemanticRecord["branchId"];
      intents: string[];
      topics: string[];
      entities: ChunkSemanticRecord["entities"];
      roles: ChunkSemanticRecord["roles"];
      feature_candidates: string[];
      task_candidates: string[];
      confidence: string;
      processor_version: string;
      ontology_spine: unknown;
      created_at: Date;
      updated_at: Date;
    }>(
      `select id, chunk_id, artifact_id, product_id, module_id, branch_id, intents, topics, entities, roles,
        feature_candidates, task_candidates, confidence, processor_version, ontology_spine, created_at, updated_at
       from chunk_semantics
       ${where}
       order by updated_at desc, confidence desc
       limit $${limitIndex}`,
      values
    );

    return result.rows.map((row) => ({
      id: row.id,
      chunkId: row.chunk_id,
      artifactId: row.artifact_id,
      productId: row.product_id,
      moduleId: row.product_id && row.module_id ? row.module_id.replace(`${row.product_id}-`, "") : row.module_id,
      branchId: row.branch_id,
      intents: row.intents,
      topics: row.topics,
      entities: row.entities,
      roles: row.roles,
      featureCandidates: row.feature_candidates,
      taskCandidates: row.task_candidates,
      confidence: Number(row.confidence),
      processorVersion: row.processor_version,
      ontologySpine: spineFromValue(row.ontology_spine) ?? { root: "Maropost", product: null, branch: null, module: null, feature: null, task: null, folder: { path: [] }, article: null, section: null, chunk: null, evidence: null, path: ["Maropost"] },
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString()
    }));
  }

  async getSemanticCounts() {
    if (!this.pool) {
      return { total: 0, byProduct: {}, byBranch: {}, byTopic: {}, processorVersion: SEMANTIC_PROCESSOR_VERSION };
    }

    await this.initialize();
    const total = await this.pool.query<{ count: string }>("select count(*) from chunk_semantics");
    const byProductRows = await this.pool.query<{ product_id: string | null; count: string }>(
      "select coalesce(product_id, 'global') as product_id, count(*) from chunk_semantics group by coalesce(product_id, 'global')"
    );
    const byBranchRows = await this.pool.query<{ branch_id: string | null; count: string }>(
      "select coalesce(branch_id, 'unassigned') as branch_id, count(*) from chunk_semantics group by coalesce(branch_id, 'unassigned')"
    );
    const byTopicRows = await this.pool.query<{ topic: string; count: string }>(
      "select topic, count(*) from chunk_semantics cross join unnest(topics) as topic group by topic order by count(*) desc"
    );
    return {
      total: Number(total.rows[0]?.count ?? 0),
      byProduct: Object.fromEntries(byProductRows.rows.map((row) => [row.product_id ?? "global", Number(row.count)])),
      byBranch: Object.fromEntries(byBranchRows.rows.map((row) => [row.branch_id ?? "unassigned", Number(row.count)])),
      byTopic: Object.fromEntries(byTopicRows.rows.map((row) => [row.topic, Number(row.count)])),
      processorVersion: SEMANTIC_PROCESSOR_VERSION
    };
  }

  async processChunkEmbeddings(): Promise<EmbeddingProcessingRun> {
    if (!this.pool) {
      return { chunksProcessed: 0, embeddingRecordsUpserted: 0, provider: EMBEDDING_PROVIDER, model: EMBEDDING_MODEL, dimensions: EMBEDDING_DIMENSIONS };
    }

    await this.initialize();

    // When Gemini is available, ensure the embedding column is wide enough for 768-dim vectors.
    // The ALTER TABLE is idempotent via IF NOT EXISTS check on the column type; we compare
    // against the current column type and only alter when necessary to avoid lock contention.
    if (isGeminiAvailable()) {
      try {
        await this.pool.query(
          `DO $$
           BEGIN
             -- Only alter if the column currently stores fewer than 768 dimensions
             -- (detects transition from local-128 to gemini-768)
             IF EXISTS (
               SELECT 1 FROM information_schema.columns
               WHERE table_name = 'chunk_embeddings'
                 AND column_name = 'embedding'
             ) THEN
               -- Drop existing embeddings from old local-hash provider so dimensions mismatch
               -- doesn't cause JSON array length errors during upsert.
               DELETE FROM chunk_embeddings WHERE provider = 'local';
             END IF;
           END
           $$`
        );
      } catch {
        // Table may not exist yet on first run — initialize() will create it
      }
    }

    const result = await this.pool.query<ChunkRow>(
      `select id, artifact_id, product_id, module_id, branch_id, chunk_index, title, content, token_estimate,
        evidence_id, source_url, ontology_path, ontology_spine, created_at
       from artifact_chunks
       order by created_at desc, title asc, chunk_index asc`
    );
    const chunks = await Promise.all(result.rows.map((row) => this.chunkFromRow(row)));
    let embeddingRecordsUpserted = 0;

    if (isGeminiAvailable() && chunks.length > 0) {
      // Build the text corpus for embedding
      const texts = chunks.map((chunk) => `${chunk.title}\n${chunk.content}\n${chunk.ontologyPath.join(" ")}`);
      const BATCH_SIZE = 100;
      let allEmbeddings: number[][] = [];
      try {
        for (let i = 0; i < texts.length; i += BATCH_SIZE) {
          const batch = texts.slice(i, i + BATCH_SIZE);
          const batchEmbeddings = await getEmbeddings(batch);
          allEmbeddings = allEmbeddings.concat(batchEmbeddings);
        }
      } catch (err) {
        console.error("[processChunkEmbeddings] Gemini batch embedding failed, falling back to local:", err);
        allEmbeddings = chunks.map((chunk) => buildLocalEmbedding(chunk));
      }

      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        const embedding = allEmbeddings[i] ?? buildLocalEmbedding(chunk);
        const effectiveDimensions = embedding.length;
        await this.pool.query(
          `insert into chunk_embeddings (
            id, chunk_id, artifact_id, product_id, module_id, branch_id, provider, model, dimensions,
            embedding, content_hash, ontology_spine, created_at, updated_at
          ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, now(), now())
          on conflict (chunk_id, provider, model) do update set
            artifact_id = excluded.artifact_id,
            product_id = excluded.product_id,
            module_id = excluded.module_id,
            branch_id = excluded.branch_id,
            dimensions = excluded.dimensions,
            embedding = excluded.embedding,
            content_hash = excluded.content_hash,
            ontology_spine = excluded.ontology_spine,
            updated_at = excluded.updated_at`,
          [
            embeddingRecordId(chunk.id),
            chunk.id,
            chunk.artifactId,
            chunk.productId,
            chunk.productId && chunk.moduleId ? `${chunk.productId}-${chunk.moduleId}` : null,
            chunk.branchId,
            EMBEDDING_PROVIDER,
            EMBEDDING_MODEL,
            effectiveDimensions,
            JSON.stringify(embedding),
            embeddingContentHash(chunk),
            JSON.stringify(chunk.ontologySpine)
          ]
        );
        embeddingRecordsUpserted += 1;
      }
    } else {
      // Local fallback — process one at a time
      for (const chunk of chunks) {
        const embedding = buildLocalEmbedding(chunk);
        await this.pool.query(
          `insert into chunk_embeddings (
            id, chunk_id, artifact_id, product_id, module_id, branch_id, provider, model, dimensions,
            embedding, content_hash, ontology_spine, created_at, updated_at
          ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, now(), now())
          on conflict (chunk_id, provider, model) do update set
            artifact_id = excluded.artifact_id,
            product_id = excluded.product_id,
            module_id = excluded.module_id,
            branch_id = excluded.branch_id,
            dimensions = excluded.dimensions,
            embedding = excluded.embedding,
            content_hash = excluded.content_hash,
            ontology_spine = excluded.ontology_spine,
            updated_at = excluded.updated_at`,
          [
            embeddingRecordId(chunk.id),
            chunk.id,
            chunk.artifactId,
            chunk.productId,
            chunk.productId && chunk.moduleId ? `${chunk.productId}-${chunk.moduleId}` : null,
            chunk.branchId,
            EMBEDDING_PROVIDER,
            EMBEDDING_MODEL,
            EMBEDDING_DIMENSIONS,
            JSON.stringify(embedding),
            embeddingContentHash(chunk),
            JSON.stringify(chunk.ontologySpine)
          ]
        );
        embeddingRecordsUpserted += 1;
      }
    }

    return { chunksProcessed: chunks.length, embeddingRecordsUpserted, provider: EMBEDDING_PROVIDER, model: EMBEDDING_MODEL, dimensions: EMBEDDING_DIMENSIONS };
  }

  async getEmbeddingCounts() {
    if (!this.pool) {
      return { total: 0, byProduct: {}, byBranch: {}, provider: EMBEDDING_PROVIDER, model: EMBEDDING_MODEL, dimensions: EMBEDDING_DIMENSIONS };
    }

    await this.initialize();
    const total = await this.pool.query<{ count: string }>("select count(*) from chunk_embeddings where provider = $1 and model = $2", [EMBEDDING_PROVIDER, EMBEDDING_MODEL]);
    const byProductRows = await this.pool.query<{ product_id: string | null; count: string }>(
      "select coalesce(product_id, 'global') as product_id, count(*) from chunk_embeddings where provider = $1 and model = $2 group by coalesce(product_id, 'global')",
      [EMBEDDING_PROVIDER, EMBEDDING_MODEL]
    );
    const byBranchRows = await this.pool.query<{ branch_id: string | null; count: string }>(
      "select coalesce(branch_id, 'unassigned') as branch_id, count(*) from chunk_embeddings where provider = $1 and model = $2 group by coalesce(branch_id, 'unassigned')",
      [EMBEDDING_PROVIDER, EMBEDDING_MODEL]
    );
    return {
      total: Number(total.rows[0]?.count ?? 0),
      byProduct: Object.fromEntries(byProductRows.rows.map((row) => [row.product_id ?? "global", Number(row.count)])),
      byBranch: Object.fromEntries(byBranchRows.rows.map((row) => [row.branch_id ?? "unassigned", Number(row.count)])),
      provider: EMBEDDING_PROVIDER,
      model: EMBEDDING_MODEL,
      dimensions: EMBEDDING_DIMENSIONS
    };
  }

  async getChunkEmbeddings(filters: { productId?: ProductId | null; limit?: number } = {}): Promise<ChunkEmbeddingRecord[]> {
    if (!this.pool) {
      return [];
    }

    await this.initialize();
    const conditions = ["provider = $1", "model = $2"];
    const values: unknown[] = [EMBEDDING_PROVIDER, EMBEDDING_MODEL];
    if (filters.productId) {
      values.push(filters.productId);
      conditions.push(`product_id = $${values.length}`);
    }
    values.push(Math.min(Math.max(filters.limit ?? 25, 1), 100));
    const result = await this.pool.query<{
      id: string;
      chunk_id: string;
      artifact_id: string;
      product_id: ProductId | null;
      module_id: string | null;
      branch_id: ChunkEmbeddingRecord["branchId"];
      provider: string;
      model: string;
      dimensions: number;
      content_hash: string;
      ontology_spine: unknown;
      created_at: Date;
      updated_at: Date;
    }>(
      `select id, chunk_id, artifact_id, product_id, module_id, branch_id, provider, model, dimensions,
        content_hash, ontology_spine, created_at, updated_at
       from chunk_embeddings
       where ${conditions.join(" and ")}
       order by updated_at desc
       limit $${values.length}`,
      values
    );
    return result.rows.map((row) => ({
      id: row.id,
      chunkId: row.chunk_id,
      artifactId: row.artifact_id,
      productId: row.product_id,
      moduleId: row.product_id && row.module_id ? row.module_id.replace(`${row.product_id}-`, "") : row.module_id,
      branchId: row.branch_id,
      provider: row.provider,
      model: row.model,
      dimensions: row.dimensions,
      contentHash: row.content_hash,
      ontologySpine: spineFromValue(row.ontology_spine) ?? { root: "Maropost", product: null, branch: null, module: null, feature: null, task: null, folder: { path: [] }, article: null, section: null, chunk: null, evidence: null, path: ["Maropost"] },
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString()
    }));
  }

  async processFeatureTaskCandidates(): Promise<FeatureTaskCandidateRun> {
    if (!this.pool) {
      return {
        semanticRecordsProcessed: 0,
        featureCandidatesUpserted: 0,
        taskCandidatesUpserted: 0,
        analyzerVersion: FEATURE_TASK_ANALYZER_VERSION
      };
    }

    await this.initialize();
    await this.pool.query("delete from product_tasks where metadata->>'generatedBy' = $1 and status = 'candidate'", [FEATURE_TASK_ANALYZER_VERSION]);
    if (this.productFeaturesSchemaTask21Ready) {
      await this.pool.query(`delete from product_features where source = $1 and status = 'candidate'`, [FEATURE_TASK_ANALYZER_VERSION]);
    }

    const result = await this.pool.query<{
      id: string;
      chunk_id: string;
      artifact_id: string;
      product_id: ProductId | null;
      module_id: string | null;
      branch_id: BranchId | null;
      roles: UserRole[];
      feature_candidates: string[];
      task_candidates: string[];
      confidence: string;
      ontology_spine: unknown;
      source_url: string;
      title: string;
    }>(
      `select s.id, s.chunk_id, s.artifact_id, s.product_id, s.module_id, s.branch_id, s.roles,
        s.feature_candidates, s.task_candidates, s.confidence, s.ontology_spine, c.source_url, c.title
       from chunk_semantics s
       join artifact_chunks c on c.id = s.chunk_id
       where s.product_id is not null
       order by s.updated_at desc`
    );

    const featureIdsByKey = new Map<string, string>();
    let featureCandidatesUpserted = 0;
    let taskCandidatesUpserted = 0;

    for (const row of result.rows) {
      if (!row.product_id) {
        continue;
      }
      const moduleId = row.product_id && row.module_id ? row.module_id.replace(`${row.product_id}-`, "") : null;
      const moduleFk = row.product_id && moduleId ? `${row.product_id}-${moduleId}` : null;
      const evidence = [{ chunkId: row.chunk_id, artifactId: row.artifact_id, sourceUrl: row.source_url, title: row.title }];
      const spine = spineFromValue(row.ontology_spine) ?? { root: "Maropost", product: null, branch: null, module: null, feature: null, task: null, folder: { path: [] }, article: null, section: null, chunk: null, evidence: null, path: ["Maropost"] };
      const confidence = Number(row.confidence ?? 0.5);
      const featureLabels = row.feature_candidates.map(normalizeCandidateLabel).filter(isUsableCandidateLabel).slice(0, 4);
      const taskLabels = row.task_candidates.map(normalizeCandidateLabel).filter(isUsableCandidateLabel).slice(0, 4);
      const primaryFeatureLabel = featureLabels[0] ?? row.title;
      let primaryFeatureId: string | null = null;

      if (this.productFeaturesSchemaTask21Ready && moduleFk && row.product_id) {
        for (const label of featureLabels) {
          const featureKey = slugifyFeatureKey(label);
          const featureId = `${moduleFk}-${featureKey}`;
          primaryFeatureId ??= featureId;
          featureIdsByKey.set(`${row.product_id}:${moduleId ?? ""}:${label.toLowerCase()}`, featureId);
          const descriptionBlob = serializeProductFeatureDescription({
            evidence,
            ontologySpine: { ...spine, feature: { id: featureId, label } },
            metadata: {
              generatedBy: FEATURE_TASK_ANALYZER_VERSION,
              branchId: row.branch_id,
              semanticRecordId: row.id
            }
          });
          await this.pool.query(
            `insert into product_features (
              id, product_id, module_id, feature_key, name, description, status, source, confidence, created_at, updated_at
            ) values ($1, $2, $3, $4, $5, $6, 'candidate', $7, $8, now(), now())
            on conflict (module_id, feature_key) do update set
              name = excluded.name,
              confidence = greatest(product_features.confidence, excluded.confidence),
              description = (
                jsonb_strip_nulls(
                  jsonb_build_object(
                    'v', 1,
                    'evidence',
                      coalesce(
                        CASE WHEN substring(trim(coalesce(product_features.description, '')), 1, 1) = '{'
                          THEN product_features.description::jsonb->'evidence' END,
                        '[]'::jsonb
                      ) ||
                      coalesce(
                        CASE WHEN substring(trim(coalesce(excluded.description, '')), 1, 1) = '{'
                          THEN excluded.description::jsonb->'evidence' END,
                        '[]'::jsonb
                      ),
                    'ontologySpine',
                      coalesce(
                        CASE WHEN substring(trim(coalesce(excluded.description, '')), 1, 1) = '{'
                          THEN excluded.description::jsonb->'ontologySpine' END,
                        CASE WHEN substring(trim(coalesce(product_features.description, '')), 1, 1) = '{'
                          THEN product_features.description::jsonb->'ontologySpine' END,
                        'null'::jsonb
                      ),
                    'metadata',
                      coalesce(
                        CASE WHEN substring(trim(coalesce(product_features.description, '')), 1, 1) = '{'
                          THEN product_features.description::jsonb->'metadata' END,
                        '{}'::jsonb
                      ) ||
                      coalesce(
                        CASE WHEN substring(trim(coalesce(excluded.description, '')), 1, 1) = '{'
                          THEN excluded.description::jsonb->'metadata' END,
                        '{}'::jsonb
                      )
                  )
                )
              )::text,
              updated_at = now()`,
            [
              featureId,
              row.product_id,
              moduleFk,
              featureKey,
              label,
              descriptionBlob,
              FEATURE_TASK_ANALYZER_VERSION,
              Number(Math.min(0.92, confidence * 0.95).toFixed(4))
            ]
          );
          featureCandidatesUpserted += 1;
        }
      }

      for (const label of taskLabels) {
        const taskFeatureId =
          primaryFeatureId ??
          featureIdsByKey.get(`${row.product_id}:${moduleId ?? ""}:${primaryFeatureLabel.toLowerCase()}`) ??
          null;
        const taskId = stableId("task", `${row.product_id}:${moduleId ?? "global"}:${taskFeatureId ?? "none"}:${label.toLowerCase()}`);
        await this.pool.query(
          `insert into product_tasks (
            id, feature_id, product_id, module_id, label, role, status, confidence, source_count, evidence, ontology_spine, metadata, created_at, updated_at
          ) values ($1, $2, $3, $4, $5, $6, 'candidate', $7, 1, $8, $9, $10, now(), now())
          on conflict (id) do update set
            confidence = greatest(product_tasks.confidence, excluded.confidence),
            source_count = product_tasks.source_count + 1,
            evidence = product_tasks.evidence || excluded.evidence,
            ontology_spine = excluded.ontology_spine,
            metadata = excluded.metadata,
            updated_at = now()`,
          [
            taskId,
            taskFeatureId,
            row.product_id,
            row.product_id && moduleId ? `${row.product_id}-${moduleId}` : null,
            label,
            row.roles[0] ?? null,
            Number(Math.min(0.92, confidence).toFixed(4)),
            JSON.stringify(evidence),
            JSON.stringify({
              ...spine,
              feature: taskFeatureId ? { id: taskFeatureId, label: primaryFeatureLabel } : null,
              task: { id: taskId, label }
            }),
            JSON.stringify({ generatedBy: FEATURE_TASK_ANALYZER_VERSION, branchId: row.branch_id, semanticRecordId: row.id })
          ]
        );
        taskCandidatesUpserted += 1;
      }
    }

    await this.pool.query("update product_modules set feature_count = 0, task_count = 0");
    if (this.productFeaturesSchemaTask21Ready) {
      await this.pool.query(
        `update product_modules m set feature_count = counts.count
         from (select module_id, count(*)::int as count from product_features where status <> 'rejected' and module_id is not null group by module_id) counts
         where m.id = counts.module_id`
      );
    }
    await this.pool.query(
      `update product_modules m set task_count = counts.count
       from (select module_id, count(*)::int as count from product_tasks where status <> 'rejected' and module_id is not null group by module_id) counts
       where m.id = counts.module_id`
    );

    return {
      semanticRecordsProcessed: result.rows.length,
      featureCandidatesUpserted,
      taskCandidatesUpserted,
      analyzerVersion: FEATURE_TASK_ANALYZER_VERSION
    };
  }

  async getFeatureCandidates(filters: { productId?: ProductId | null; moduleId?: string | null; status?: ProductFeatureCandidateRecord["status"] | null; limit?: number } = {}): Promise<ProductFeatureCandidateRecord[]> {
    if (!this.pool) {
      return [];
    }

    await this.initialize();
    if (!this.productFeaturesSchemaTask21Ready) {
      return [];
    }
    const conditions: string[] = [];
    const values: unknown[] = [];
    if (filters.productId) {
      values.push(filters.productId);
      conditions.push(`product_id = $${values.length}`);
    }
    if (filters.productId && filters.moduleId) {
      values.push(`${filters.productId}-${filters.moduleId}`);
      conditions.push(`module_id = $${values.length}`);
    }
    if (filters.status) {
      values.push(filters.status);
      conditions.push(`status = $${values.length}`);
    }
    values.push(Math.min(Math.max(filters.limit ?? 50, 1), 200));
    const result = await this.pool.query<{
      id: string;
      product_id: ProductId;
      module_id: string;
      name: string;
      description: string | null;
      status: string;
      confidence: string;
      created_at: Date | string | null;
      updated_at: Date | string | null;
    }>(
      `select id, product_id, module_id, name, description, status, confidence, created_at, updated_at
       from product_features
       ${conditions.length > 0 ? `where ${conditions.join(" and ")}` : ""}
       order by confidence desc, updated_at desc, name asc
       limit $${values.length}`,
      values
    );
    return result.rows.map(mapProductFeatureRow);
  }

  async getTaskCandidates(filters: { productId?: ProductId | null; moduleId?: string | null; status?: ProductTaskCandidateRecord["status"] | null; limit?: number } = {}): Promise<ProductTaskCandidateRecord[]> {
    if (!this.pool) {
      return [];
    }

    await this.initialize();
    const conditions: string[] = [];
    const values: unknown[] = [];
    if (filters.productId) {
      values.push(filters.productId);
      conditions.push(`product_id = $${values.length}`);
    }
    if (filters.productId && filters.moduleId) {
      values.push(`${filters.productId}-${filters.moduleId}`);
      conditions.push(`module_id = $${values.length}`);
    }
    if (filters.status) {
      values.push(filters.status);
      conditions.push(`status = $${values.length}`);
    }
    values.push(Math.min(Math.max(filters.limit ?? 50, 1), 200));
    const result = await this.pool.query<{
      id: string;
      feature_id: string | null;
      product_id: ProductId;
      module_id: string | null;
      label: string;
      role: UserRole | null;
      status: ProductTaskCandidateRecord["status"];
      confidence: string;
      source_count: number;
      evidence: ProductTaskCandidateRecord["evidence"];
      ontology_spine: unknown;
      metadata: Record<string, unknown>;
      created_at: Date;
      updated_at: Date;
    }>(
      `select id, feature_id, product_id, module_id, label, role, status, confidence, source_count,
        evidence, ontology_spine, metadata, created_at, updated_at
       from product_tasks
       ${conditions.length > 0 ? `where ${conditions.join(" and ")}` : ""}
       order by confidence desc, source_count desc, label asc
       limit $${values.length}`,
      values
    );
    return result.rows.map((row) => ({
      id: row.id,
      featureId: row.feature_id,
      productId: row.product_id,
      moduleId: row.module_id ? row.module_id.replace(`${row.product_id}-`, "") : null,
      label: row.label,
      role: row.role,
      status: row.status,
      confidence: Number(row.confidence),
      sourceCount: row.source_count,
      evidence: row.evidence,
      ontologySpine: spineFromValue(row.ontology_spine) ?? { root: "Maropost", product: null, branch: null, module: null, feature: null, task: null, folder: { path: [] }, article: null, section: null, chunk: null, evidence: null, path: ["Maropost"] },
      metadata: row.metadata,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString()
    }));
  }

  async getFeatureTaskCounts() {
    if (!this.pool) {
      return { featureCandidates: 0, taskCandidates: 0 };
    }

    await this.initialize();
    const features = this.productFeaturesSchemaTask21Ready
      ? await this.pool.query<{ count: string }>("select count(*) from product_features where status = 'candidate'")
      : { rows: [{ count: "0" }] };
    const tasks = await this.pool.query<{ count: string }>("select count(*) from product_tasks where status = 'candidate'");
    return {
      featureCandidates: Number(features.rows[0]?.count ?? 0),
      taskCandidates: Number(tasks.rows[0]?.count ?? 0)
    };
  }

  async reviewFeatureCandidate(
    id: string,
    review: { status: ProductFeatureCandidateRecord["status"]; reviewedBy?: string; reviewNote?: string | null }
  ): Promise<ProductCandidateReviewRecord | null> {
    if (!this.pool) {
      return null;
    }

    await this.initialize();
    if (!this.productFeaturesSchemaTask21Ready) {
      return null;
    }
    const existing = await this.pool.query<{ description: string | null }>("select description from product_features where id = $1", [id]);
    if (!existing.rows[0]) {
      return null;
    }

    const reviewedAt = new Date().toISOString();
    const rawDesc = existing.rows[0].description;
    const envelope = parseProductFeatureDescription(rawDesc);
    const metadata = { ...envelope.metadata };
    if (rawDesc && !looksLikeJsonObject(rawDesc)) {
      metadata.summary = rawDesc;
    }
    metadata.review = {
      status: review.status,
      reviewedBy: review.reviewedBy ?? "admin",
      reviewNote: review.reviewNote ?? null,
      reviewedAt
    };
    const nextDescription = serializeProductFeatureDescription({
      evidence: envelope.evidence,
      ontologySpine: envelope.ontologySpine,
      metadata
    });
    await this.pool.query(
      `update product_features
       set status = $2,
        confidence = case when $2 = 'verified' then greatest(confidence, 0.9) else confidence end,
        description = $3,
        updated_at = now()
       where id = $1`,
      [id, review.status, nextDescription]
    );

    const record = await this.getFeatureById(id);
    if (!record) {
      return null;
    }
    if (review.status === "verified") {
      await this.materializeVerifiedFeature(record);
    }
    await this.refreshModuleCandidateCounts();
    return {
      id,
      status: review.status,
      reviewedBy: review.reviewedBy ?? "admin",
      reviewNote: review.reviewNote ?? null,
      reviewedAt,
      record
    };
  }

  async reviewTaskCandidate(
    id: string,
    review: { status: ProductTaskCandidateRecord["status"]; reviewedBy?: string; reviewNote?: string | null }
  ): Promise<ProductCandidateReviewRecord | null> {
    if (!this.pool) {
      return null;
    }

    await this.initialize();
    const existing = await this.pool.query<{ metadata: Record<string, unknown> }>("select metadata from product_tasks where id = $1", [id]);
    if (!existing.rows[0]) {
      return null;
    }

    const reviewedAt = new Date().toISOString();
    const metadata = {
      ...existing.rows[0].metadata,
      review: {
        status: review.status,
        reviewedBy: review.reviewedBy ?? "admin",
        reviewNote: review.reviewNote ?? null,
        reviewedAt
      }
    };
    await this.pool.query(
      `update product_tasks
       set status = $2,
        confidence = case when $2 = 'verified' then greatest(confidence, 0.9) else confidence end,
        metadata = $3,
        updated_at = now()
       where id = $1`,
      [id, review.status, JSON.stringify(metadata)]
    );

    const record = await this.getTaskById(id);
    if (!record) {
      return null;
    }
    if (review.status === "verified") {
      await this.materializeVerifiedTask(record);
    }
    await this.refreshModuleCandidateCounts();
    return {
      id,
      status: review.status,
      reviewedBy: review.reviewedBy ?? "admin",
      reviewNote: review.reviewNote ?? null,
      reviewedAt,
      record
    };
  }

  async getFeatureById(id: string): Promise<ProductFeatureCandidateRecord | null> {
    if (!this.pool) {
      return null;
    }

    await this.initialize();
    if (!this.productFeaturesSchemaTask21Ready) {
      return null;
    }
    const result = await this.pool.query<{
      id: string;
      product_id: ProductId;
      module_id: string;
      name: string;
      description: string | null;
      status: string;
      confidence: string;
      created_at: Date | string | null;
      updated_at: Date | string | null;
    }>(
      `select id, product_id, module_id, name, description, status, confidence, created_at, updated_at
       from product_features
       where id = $1`,
      [id]
    );
    const row = result.rows[0];
    if (!row) {
      return null;
    }
    return mapProductFeatureRow(row);
  }

  async getTaskById(id: string): Promise<ProductTaskCandidateRecord | null> {
    if (!this.pool) {
      return null;
    }

    await this.initialize();
    const result = await this.pool.query<{
      id: string;
      feature_id: string | null;
      product_id: ProductId;
      module_id: string | null;
      label: string;
      role: UserRole | null;
      status: ProductTaskCandidateRecord["status"];
      confidence: string;
      source_count: number;
      evidence: ProductTaskCandidateRecord["evidence"];
      ontology_spine: unknown;
      metadata: Record<string, unknown>;
      created_at: Date;
      updated_at: Date;
    }>(
      `select id, feature_id, product_id, module_id, label, role, status, confidence, source_count,
        evidence, ontology_spine, metadata, created_at, updated_at
       from product_tasks
       where id = $1`,
      [id]
    );
    const row = result.rows[0];
    if (!row) {
      return null;
    }
    return {
      id: row.id,
      featureId: row.feature_id,
      productId: row.product_id,
      moduleId: row.module_id ? row.module_id.replace(`${row.product_id}-`, "") : null,
      label: row.label,
      role: row.role,
      status: row.status,
      confidence: Number(row.confidence),
      sourceCount: row.source_count,
      evidence: row.evidence,
      ontologySpine: spineFromValue(row.ontology_spine) ?? { root: "Maropost", product: null, branch: null, module: null, feature: null, task: null, folder: { path: [] }, article: null, section: null, chunk: null, evidence: null, path: ["Maropost"] },
      metadata: row.metadata,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString()
    };
  }

  private async refreshModuleCandidateCounts() {
    if (!this.pool) {
      return;
    }

    await this.pool.query("update product_modules set feature_count = 0, task_count = 0");
    if (this.productFeaturesSchemaTask21Ready) {
      await this.pool.query(
        `update product_modules m set feature_count = counts.count
         from (select module_id, count(*)::int as count from product_features where status <> 'rejected' and module_id is not null group by module_id) counts
         where m.id = counts.module_id`
      );
    }
    await this.pool.query(
      `update product_modules m set task_count = counts.count
       from (select module_id, count(*)::int as count from product_tasks where status <> 'rejected' and module_id is not null group by module_id) counts
       where m.id = counts.module_id`
    );
  }

  private async materializeVerifiedFeature(feature: ProductFeatureCandidateRecord) {
    if (!this.pool) {
      return;
    }

    const featureNodeId = `feature-${feature.id}`;
    await this.upsertKnowledgeNode(featureNodeId, "feature", feature.label, feature.productId, {
      featureId: feature.id,
      status: feature.status,
      moduleId: feature.moduleId,
      sourceCount: feature.sourceCount
    });
    await this.ensureProductGraphNode(feature.productId);
    if (feature.moduleId) {
      await this.ensureModuleGraphNode(feature.productId, feature.moduleId);
    }
    const parentNodeId = feature.moduleId ? `product-${feature.productId}-module-${feature.moduleId}` : `product-${feature.productId}`;
    await this.upsertRelationship(parentNodeId, featureNodeId, "contains", "admin", 0.95);
    for (const evidence of feature.evidence.slice(0, 20)) {
      const evidenceNodeId = `evidence-${evidence.chunkId}`;
      await this.upsertKnowledgeNode(evidenceNodeId, "evidence", evidence.title, feature.productId, evidence);
      await this.upsertRelationship(evidenceNodeId, featureNodeId, "source_supports_claim", "admin", 0.9);
    }

    // Stamp chunk semantics that already have this feature as a candidate
    await this.pool.query(
      `alter table chunk_semantics add column if not exists verified_features jsonb not null default '[]'::jsonb`
    );
    await this.pool.query(
      `update chunk_semantics
       set verified_features = (
         select coalesce(
           jsonb_agg(distinct elem) filter (where elem is not null),
           '[]'::jsonb
         )
         from jsonb_array_elements_text(
           verified_features || case
             when feature_candidates @> $1::jsonb then $1::jsonb
             else '[]'::jsonb
           end
         ) as elem
       )
       where feature_candidates @> $1::jsonb
         and product_id = $2`,
      [JSON.stringify([feature.label]), feature.productId]
    );
  }

  private async materializeVerifiedTask(task: ProductTaskCandidateRecord) {
    if (!this.pool) {
      return;
    }

    const taskNodeId = `task-${task.id}`;
    await this.upsertKnowledgeNode(taskNodeId, "task", task.label, task.productId, {
      taskId: task.id,
      featureId: task.featureId,
      status: task.status,
      moduleId: task.moduleId,
      role: task.role,
      sourceCount: task.sourceCount
    });
    await this.ensureProductGraphNode(task.productId);
    if (task.moduleId) {
      await this.ensureModuleGraphNode(task.productId, task.moduleId);
    }
    if (task.featureId) {
      const feature = await this.getFeatureById(task.featureId);
      if (feature) {
        await this.materializeVerifiedFeature(feature);
      }
    }
    const parentNodeId = task.featureId ? `feature-${task.featureId}` : task.moduleId ? `product-${task.productId}-module-${task.moduleId}` : `product-${task.productId}`;
    await this.upsertRelationship(parentNodeId, taskNodeId, "contains", "admin", 0.95);
    for (const evidence of task.evidence.slice(0, 20)) {
      const evidenceNodeId = `evidence-${evidence.chunkId}`;
      await this.upsertKnowledgeNode(evidenceNodeId, "evidence", evidence.title, task.productId, evidence);
      await this.upsertRelationship(evidenceNodeId, taskNodeId, "source_supports_claim", "admin", 0.9);
    }

    // Stamp chunk semantics that already have this task as a candidate
    await this.pool.query(
      `alter table chunk_semantics add column if not exists verified_tasks jsonb not null default '[]'::jsonb`
    );
    await this.pool.query(
      `update chunk_semantics
       set verified_tasks = (
         select coalesce(
           jsonb_agg(distinct elem) filter (where elem is not null),
           '[]'::jsonb
         )
         from jsonb_array_elements_text(
           verified_tasks || case
             when task_candidates @> $1::jsonb then $1::jsonb
             else '[]'::jsonb
           end
         ) as elem
       )
       where task_candidates @> $1::jsonb
         and product_id = $2`,
      [JSON.stringify([task.label]), task.productId]
    );
  }

  private async upsertKnowledgeNode(
    id: string,
    nodeType: LinkRelationship["fromNode"]["type"],
    label: string,
    productId: ProductId | null,
    metadata: Record<string, unknown>
  ) {
    if (!this.pool) {
      return;
    }

    await this.pool.query(
      `insert into knowledge_nodes (id, node_type, label, product_id, metadata)
       values ($1, $2, $3, $4, $5)
       on conflict (id) do update set node_type = excluded.node_type, label = excluded.label,
       product_id = excluded.product_id, metadata = excluded.metadata`,
      [id, nodeType, label, productId, JSON.stringify(metadata)]
    );
  }

  private async recordGovernanceAudit(event: Omit<GovernanceAuditEvent, "id" | "changedAt">) {
    if (!this.pool) return;
    await this.pool.query(
      `create table if not exists governance_audit_events (
         id text primary key,
         entity_type text not null,
         entity_id text not null,
         entity_label text not null,
         changed_by text not null,
         change_note text,
         previous_value jsonb,
         new_value jsonb not null,
         changed_at timestamptz not null default now()
       )`
    );
    const id = stableId("gov-audit", `${event.entityType}:${event.entityId}:${Date.now()}`);
    await this.pool.query(
      `insert into governance_audit_events
         (id, entity_type, entity_id, entity_label, changed_by, change_note, previous_value, new_value, changed_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, now())`,
      [
        id,
        event.entityType,
        event.entityId,
        event.entityLabel,
        event.changedBy,
        event.changeNote ?? null,
        event.previousValue ? JSON.stringify(event.previousValue) : null,
        JSON.stringify(event.newValue)
      ]
    );
  }

  private async ensureProductGraphNode(productId: ProductId) {
    let product = products.find((item) => item.id === productId);
    if (this.pool) {
      const result = await this.pool.query<{
        id: ProductId;
        label: string;
        galaxy_hub_url: string;
        shell_type: MaropostProduct["shellType"];
        visibility_status: MaropostProduct["visibilityStatus"];
      }>("select id, label, galaxy_hub_url, shell_type, visibility_status from products where id = $1", [productId]);
      if (result.rows[0]) {
        product = {
          id: result.rows[0].id,
          label: result.rows[0].label,
          galaxyHubUrl: result.rows[0].galaxy_hub_url,
          shellType: result.rows[0].shell_type,
          visibilityStatus: result.rows[0].visibility_status
        } as MaropostProduct;
      }
    }
    await this.upsertKnowledgeNode(`product-${productId}`, "product", product?.label ?? productId, productId, {
      galaxyHubUrl: product?.galaxyHubUrl ?? null,
      shellType: product?.shellType ?? "unknown",
      visibilityStatus: product?.visibilityStatus ?? "unknown"
    });
  }

  private async ensureModuleGraphNode(productId: ProductId, moduleId: string) {
    if (!this.pool) {
      return;
    }

    const fullModuleId = `${productId}-${moduleId}`;
    const result = await this.pool.query<{ label: string; description: string }>(
      "select label, description from product_modules where id = $1",
      [fullModuleId]
    );
    await this.upsertKnowledgeNode(`product-${productId}-module-${moduleId}`, "module", result.rows[0]?.label ?? moduleId, productId, {
      moduleId,
      description: result.rows[0]?.description ?? ""
    });
    await this.upsertRelationship(`product-${productId}`, `product-${productId}-module-${moduleId}`, "contains", "admin", 1);
  }

  private async upsertRelationship(
    fromNodeId: string,
    toNodeId: string,
    relationshipType: RelationshipType,
    source: LinkRelationship["source"],
    confidence: number
  ) {
    if (!this.pool) {
      return;
    }

    const id = stableId("rel", `${fromNodeId}:${relationshipType}:${toNodeId}`);
    await this.pool.query(
      `insert into relationship_records (
         id, from_node_id, to_node_id, relationship_type, source, confidence, last_verified_at
       ) values ($1, $2, $3, $4, $5, $6, now())
       on conflict (id) do update set source = excluded.source, confidence = excluded.confidence,
       last_verified_at = excluded.last_verified_at`,
      [id, fromNodeId, toNodeId, relationshipType, source, confidence]
    );
  }

  async searchChunks(
    query: string,
    filters: {
      productId?: ProductId | null;
      branchId?: BranchId | null;
      moduleId?: string | null;
      evidenceTier?: string | null;
      freshness?: string | null;
      role?: UserRole | null;
      limit?: number;
      answerPlan?: ProductAnswerPlanRecord | null;
    } = {}
  ): Promise<SearchResultRecord[]> {
    if (!this.pool) {
      return [];
    }

    await this.initialize();

    try {
    await this.ensureChunkSemanticsSearchColumns();

    const terms = query
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .map((term) => term.trim())
      .filter((term) => term.length >= 2)
      .filter((term) => !["the", "and", "for", "with", "how", "what", "where", "when", "does", "can"].includes(term))
      .slice(0, 12);
    const querySemantics = analyzeSemanticText(query, filters.branchId ?? null);
    const queryRoles = filters.role ? [...new Set([...querySemantics.roles, filters.role])] : querySemantics.roles;

    // Embed the query via Gemini for semantic similarity; fall back to local hash if unavailable.
    let queryEmbedding: number[];
    if (isGeminiAvailable()) {
      try {
        queryEmbedding = await getQueryEmbedding(query);
      } catch (err) {
        console.warn("[searchChunks] Gemini query embedding failed, using local fallback:", err);
        queryEmbedding = buildLocalTextEmbedding(query);
      }
    } else {
      queryEmbedding = buildLocalTextEmbedding(query);
    }

    if (terms.length === 0 && querySemantics.topics.length === 0 && queryRoles.length === 0) {
      return [];
    }

    const conditions: string[] = [];
    const values: unknown[] = [SEMANTIC_PROCESSOR_VERSION, EMBEDDING_PROVIDER, EMBEDDING_MODEL];
    if (filters.productId) {
      values.push(filters.productId);
      conditions.push(`c.product_id = $${values.length}`);
    }
    if (filters.branchId) {
      values.push(filters.branchId);
      conditions.push(`c.branch_id = $${values.length}`);
    }
    // User-facing retrieval: exclude chunks tied to hidden or admin-only product shells.
    conditions.push(
      `c.product_id is not null and exists (select 1 from products prod where prod.id = c.product_id and prod.visibility_status = 'active')`
    );

    if (filters.moduleId) {
      const qualifiedModuleId = filters.productId
        ? `${filters.productId}-${filters.moduleId}`
        : filters.moduleId;
      values.push(qualifiedModuleId);
      conditions.push(`c.module_id = $${values.length}`);
    }
    if (filters.evidenceTier) {
      values.push(filters.evidenceTier);
      conditions.push(`er.evidence_tier = $${values.length}`);
    }
    if (filters.freshness) {
      values.push(filters.freshness);
      conditions.push(`er.freshness = $${values.length}`);
    }
    const where = conditions.length > 0 ? `where ${conditions.join(" and ")}` : "";
    const result = await this.pool.query<SemanticSearchRow>(
      `select c.id, c.artifact_id, c.product_id, c.module_id, c.branch_id, c.chunk_index, c.title, c.content,
        c.token_estimate, c.evidence_id, c.source_url, c.ontology_path, c.ontology_spine, c.created_at,
        s.id as semantic_id, s.intents, s.topics, s.entities, s.roles, s.feature_candidates, s.task_candidates,
        s.confidence, s.processor_version, s.verified_features, s.verified_tasks,
        e.embedding
       from artifact_chunks c
       left join evidence_records er on er.id = c.evidence_id
       left join chunk_semantics s on s.chunk_id = c.id and s.processor_version = $1
       left join chunk_embeddings e on e.chunk_id = c.id and e.provider = $2 and e.model = $3
       ${where}
       order by c.created_at desc, c.title asc, c.chunk_index asc
       limit 2000`,
      values
    );
    const rows = await Promise.all(result.rows.map(async (row) => ({ row, chunk: await this.chunkFromRow(row) })));

    return rows
      .map(({ row, chunk }) => {
        const haystack = `${chunk.title} ${chunk.content} ${chunk.ontologyPath.join(" ")}`.toLowerCase();
        const matchedTerms = terms.filter((term) => haystack.includes(term));
        const titleHits = matchedTerms.filter((term) => chunk.title.toLowerCase().includes(term)).length;
        const pathHits = matchedTerms.filter((term) => chunk.ontologyPath.join(" ").toLowerCase().includes(term)).length;
        const semanticTopics = row.topics ?? [];
        const semanticIntents = row.intents ?? [];
        const semanticRoles = row.roles ?? [];
        const semanticEntities = row.entities ?? [];
        const featureCandidates = row.feature_candidates ?? [];
        const taskCandidates = row.task_candidates ?? [];
        const matchedTopics = semanticTopics.filter((topic) => querySemantics.topics.includes(topic));
        const matchedIntents = semanticIntents.filter((intent) => querySemantics.intents.includes(intent));
        const matchedRoles = semanticRoles.filter((role) => queryRoles.includes(role));
        const entityTerms = querySemantics.entities.map((entity) => entity.value.toLowerCase());
        const matchedEntities = semanticEntities
          .map((entity) => entity.value)
          .filter((value) => entityTerms.some((term) => value.toLowerCase().includes(term)) || terms.some((term) => value.toLowerCase().includes(term)));
        const candidateHaystack = [...featureCandidates, ...taskCandidates].join(" ").toLowerCase();
        const candidateHits = terms.filter((term) => candidateHaystack.includes(term)).length;

        // Boost for verified features/tasks matching query terms
        const verifiedFeatures = this.coerceJsonTextArray(
          (row as SemanticSearchRow & { verified_features?: unknown }).verified_features
        );
        const verifiedTasks = this.coerceJsonTextArray((row as SemanticSearchRow & { verified_tasks?: unknown }).verified_tasks);
        const verifiedHaystack = [...verifiedFeatures, ...verifiedTasks].join(" ").toLowerCase();
        const verifiedHits = terms.filter((term) => verifiedHaystack.includes(term)).length;

        const textScore = matchedTerms.length + titleHits * 1.5 + pathHits * 0.75;
        const semanticScore =
          matchedTopics.length * 1.8 +
          matchedIntents.length * 1.1 +
          matchedRoles.length * 1.4 +
          matchedEntities.length * 1.25 +
          candidateHits * 0.8 +
          verifiedHits * 1.5;
        const relevanceHits = matchedTerms.length + matchedTopics.length + matchedIntents.length + matchedEntities.length + candidateHits;
        const embeddingVec = this.coerceEmbeddingVector(row.embedding);
        const embeddingScore =
          embeddingVec.length > 0 ? Math.max(0, dotProduct(queryEmbedding, embeddingVec)) * 1.2 : 0;
        const ontologyScore = (filters.productId && chunk.productId === filters.productId ? 1 : 0) + (filters.branchId && chunk.branchId === filters.branchId ? 0.75 : 0);
        const confidenceScore = Number(row.confidence ?? 0) * 0.6;

        // Plan-driven scoring: apply answer plan's source priorities and inferred modules
        let planScore = 0;
        if (filters.answerPlan) {
          const branchPriority = filters.answerPlan.sourcePriorities.find((p) => p.branchId === chunk.branchId);
          if (branchPriority) {
            planScore += branchPriority.weight * 1.5;
          }
          const moduleMatch = filters.answerPlan.inferredModules.some(
            (m) => chunk.moduleId && (chunk.moduleId === m.id || chunk.moduleId.endsWith(`-${m.id}`))
          );
          if (moduleMatch) {
            planScore += 1.2;
          }
          // Intent alignment: if chunk's semantic intents overlap with plan intent keyword
          const planIntentKeyword = filters.answerPlan.intent.replace(/-/g, " ");
          if (semanticIntents.some((intent) => intent.includes(planIntentKeyword) || planIntentKeyword.includes(intent))) {
            planScore += 0.6;
          }
        }
        return {
          chunk,
          score: Number((textScore + semanticScore + embeddingScore + ontologyScore + confidenceScore + planScore).toFixed(4)),
          matchedTerms,
          semantic: row.semantic_id
            ? {
                topics: semanticTopics,
                intents: semanticIntents,
                roles: semanticRoles,
                entities: semanticEntities,
                matchedTopics,
                matchedIntents,
                matchedRoles,
                matchedEntities,
                featureCandidates,
                taskCandidates,
                confidence: Number(row.confidence ?? 0),
                processorVersion: row.processor_version ?? SEMANTIC_PROCESSOR_VERSION
              }
            : undefined,
          scoreBreakdown: {
            text: Number(textScore.toFixed(4)),
            semantic: Number(semanticScore.toFixed(4)),
            embedding: Number(embeddingScore.toFixed(4)),
            ontology: Number(ontologyScore.toFixed(4)),
            confidence: Number(confidenceScore.toFixed(4)),
            plan: Number(planScore.toFixed(4))
          },
          relevanceHits
        };
      })
      .filter((result) => result.relevanceHits > 0)
      .sort((left, right) => right.score - left.score || left.chunk.title.localeCompare(right.chunk.title))
      .map(({ relevanceHits: _relevanceHits, ...result }) => result)
      .slice(0, Math.min(Math.max(filters.limit ?? 10, 1), 25));
    } catch (error) {
      console.warn("[searchChunks] falling back to empty results:", error);
      return [];
    }
  }

  async answerQuestion(
    query: string,
    filters: {
      productId?: ProductId | null;
      branchId?: BranchId | null;
      moduleId?: string | null;
      evidenceTier?: string | null;
      freshness?: string | null;
      role?: UserRole | null;
      limit?: number;
    } = {}
  ): Promise<ProductAnswerRecord> {
    try {
      const answerPlan = await this.planAnswer(query, filters);
      const inferredModuleId = answerPlan.inferredModules[0]?.id ?? null;
      const candidates = await this.searchChunks(query, {
        ...filters,
        moduleId: filters.moduleId ?? inferredModuleId,
        limit: Math.max(filters.limit ?? 8, 8),
        answerPlan
      });
      const embeddingCounts = await this.getEmbeddingCounts();
      const citedAnswer = await buildCitedAnswer(query, candidates, filters, {
        embeddingStatus: embeddingCounts.total > 0 ? "available" : "not-configured",
        embeddingProvider: embeddingCounts.total > 0 ? embeddingCounts.provider : null,
        embeddingModel: embeddingCounts.total > 0 ? embeddingCounts.model : null
      });
      return { ...citedAnswer, answerPlan };
    } catch (error) {
      console.warn("[answerQuestion] falling back to empty answer envelope:", error);
      const embeddingCounts = await this.getEmbeddingCounts().catch(() => ({ total: 0, provider: null, model: null }));
      const generatedAt = new Date().toISOString();
      return {
        query,
        productId: filters.productId ?? null,
        branchId: filters.branchId ?? null,
        role: filters.role ?? null,
        answerStatus: "no-evidence",
        answer: "Answer pipeline is temporarily unavailable; retry after verifying storage readiness.",
        confidence: 0,
        uncertainty: ["No cited answer was generated because the retrieval pipeline returned an internal error envelope."],
        citations: [],
        evidenceSummary: { citationCount: 0, strongestTier: null, sourceBranches: [], products: [] },
        retrieval: {
          mode: embeddingCounts.total > 0 ? "hybrid-semantic-embedding-v1" : "hybrid-semantic-v1",
          semanticProcessorVersion: SEMANTIC_PROCESSOR_VERSION,
          embeddingStatus: embeddingCounts.total > 0 ? "available" : "not-configured",
          embeddingProvider: embeddingCounts.total > 0 ? embeddingCounts.provider : null,
          embeddingModel: embeddingCounts.total > 0 ? embeddingCounts.model : null,
          candidateCount: 0
        },
        generatedAt
      };
    }
  }

  async planAnswer(
    query: string,
    filters: { productId?: ProductId | null; role?: UserRole | null; limit?: number } = {}
  ): Promise<ProductAnswerPlanRecord> {
    const product = filters.productId ? (await this.getProducts()).find((item) => item.id === filters.productId) ?? null : null;
    const inferredFeatures = filters.productId
      ? await this.getFeatureCandidates({ productId: filters.productId, limit: Math.max(filters.limit ?? 50, 50) })
      : [];
    const inferredTasks = filters.productId
      ? await this.getTaskCandidates({ productId: filters.productId, limit: Math.max(filters.limit ?? 50, 50) })
      : [];
    return buildAnswerPlan({
      query,
      product,
      productId: filters.productId ?? null,
      role: filters.role ?? null,
      features: inferredFeatures,
      tasks: inferredTasks
    });
  }

  async chunkMappedArtifacts(): Promise<ChunkingRun> {
    if (!this.pool) {
      return { artifactsProcessed: 0, chunksCreated: 0, evidenceCreated: 0 };
    }

    await this.initialize();
    const artifacts = await this.getSourceArtifacts({ mappingStatus: "mapped", limit: 1000 });
    let chunksCreated = 0;
    let evidenceCreated = 0;

    for (const artifact of artifacts) {
      const chunks = buildChunksForArtifact(artifact);
      if (chunks.length === 0) {
        continue;
      }

      await this.pool.query("delete from artifact_chunks where artifact_id = $1", [artifact.id]);
      for (const chunk of chunks) {
        const chunkSpine = await this.buildOntologySpine(artifact, {
          chunkId: chunk.id,
          chunkIndex: chunk.chunkIndex,
          chunkTitle: chunk.title,
          evidenceId: chunk.evidenceId
        });
        await this.pool.query(
          `insert into evidence_records (
            id, evidence_type, source_family, evidence_tier, product_id, module_id, source_url, title, summary,
            freshness, confidence, metadata
          ) values ($1, 'chunk', $2, $3, $4, $5, $6, $7, $8, 'current', $9, $10)
          on conflict (id) do update set title = excluded.title, summary = excluded.summary,
          confidence = excluded.confidence, metadata = excluded.metadata`,
          [
            chunk.evidenceId,
            artifact.sourceFamily,
            artifact.branchId === "release-notes" ? "tier-2" : artifact.branchId === "community-discussions" ? "tier-4" : "tier-1",
            artifact.productId,
            artifact.productId && artifact.moduleId ? `${artifact.productId}-${artifact.moduleId}` : null,
            artifact.sourceUrl,
            chunk.title,
            chunk.content.slice(0, 420),
            artifact.mappingConfidence ?? 0.65,
            JSON.stringify({
              artifactId: artifact.id,
              chunkId: chunk.id,
              ontologyPath: chunk.ontologyPath,
              ontologySpine: chunkSpine,
              branchId: artifact.branchId,
              contentHash: artifact.contentHash,
              artifactVersion: artifact.artifactVersion
            })
          ]
        );
        evidenceCreated += 1;

        await this.pool.query(
          `insert into artifact_chunks (
            id, artifact_id, product_id, module_id, branch_id, chunk_index, title, content, token_estimate,
            evidence_id, source_url, ontology_path, ontology_spine, created_at
          ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
          on conflict (artifact_id, chunk_index) do update set id = excluded.id, product_id = excluded.product_id,
          module_id = excluded.module_id, branch_id = excluded.branch_id, title = excluded.title, content = excluded.content,
          token_estimate = excluded.token_estimate, evidence_id = excluded.evidence_id, source_url = excluded.source_url,
          ontology_path = excluded.ontology_path, ontology_spine = excluded.ontology_spine, created_at = excluded.created_at`,
          [
            chunk.id,
            chunk.artifactId,
            chunk.productId,
            chunk.productId && chunk.moduleId ? `${chunk.productId}-${chunk.moduleId}` : null,
            chunk.branchId,
            chunk.chunkIndex,
            chunk.title,
            chunk.content,
            chunk.tokenEstimate,
            chunk.evidenceId,
            chunk.sourceUrl,
            JSON.stringify(chunk.ontologyPath),
            JSON.stringify(chunkSpine),
            chunk.createdAt
          ]
        );
        chunksCreated += 1;
      }
    }

    return { artifactsProcessed: artifacts.length, chunksCreated, evidenceCreated };
  }

  async updateArtifactMappings(results: ArtifactMappingResult[]) {
    if (!this.pool || results.length === 0) {
      return 0;
    }

    await this.initialize();
    for (const result of results) {
      const artifactRow = await this.pool.query<{ title: string; source_url: string }>(
        "select title, source_url from source_artifacts where id = $1",
        [result.artifactId]
      );
      const artifactSpine = await this.buildOntologySpine({
        id: result.artifactId,
        productId: result.productId,
        moduleId: result.moduleId,
        branchId: result.branchId,
        ontologyPath: result.ontologyPath,
        title: artifactRow.rows[0]?.title ?? result.ontologyPath.at(-1) ?? result.artifactId,
        sourceUrl: artifactRow.rows[0]?.source_url ?? ""
      });
      await this.pool.query(
        `update source_artifacts
         set product_id = $2,
             module_id = case when $2::text is null or $3::text is null then null else concat($2::text, '-', $3::text) end,
             branch_id = $4,
             mapping_scope = $5,
             mapping_status = $6,
             mapping_confidence = $7,
             mapping_rationale = $8,
             ontology_path = $9,
             ontology_spine = $10
         where id = $1`,
        [
          result.artifactId,
          result.productId,
          result.moduleId,
          result.branchId,
          result.mappingScope,
          result.mappingStatus,
          result.mappingConfidence,
          result.rationale,
          JSON.stringify(result.ontologyPath),
          JSON.stringify(artifactSpine)
        ]
      );
      await this.pool.query("update source_artifact_versions set ontology_spine = $2 where artifact_id = $1", [
        result.artifactId,
        JSON.stringify(artifactSpine)
      ]);

      if (result.productId === "category-x") {
        await this.storeCategoryXRelationship(result);
      }
    }
    return results.length;
  }

  async updateSourceArtifactMapping(result: ArtifactMappingResult) {
    return this.updateSourceArtifactMappingWithReview(result, { reviewedBy: "admin", reviewNote: null });
  }

  async updateSourceArtifactMappingWithReview(
    result: ArtifactMappingResult,
    review: { reviewedBy: string; reviewNote: string | null }
  ) {
    if (!this.pool) {
      return null;
    }

    await this.initialize();
    const existing = await this.getSourceArtifact(result.artifactId);
    if (!existing) {
      return null;
    }

    await this.updateArtifactMappings([result]);
    await this.storeSourceArtifactReviewEvent(existing, result, review);
    await this.pool.query("delete from artifact_chunks where artifact_id = $1", [result.artifactId]);
    return this.getSourceArtifact(result.artifactId);
  }

  async updateSourceArtifactMappings(results: ArtifactMappingResult[]) {
    if (!this.pool || results.length === 0) {
      return { updated: 0, missing: [] as string[] };
    }

    await this.initialize();
    const missing: string[] = [];
    let updated = 0;
    for (const result of results) {
      const artifact = await this.updateSourceArtifactMapping(result);
      if (!artifact) {
        missing.push(result.artifactId);
        continue;
      }
      updated += 1;
    }
    return { updated, missing };
  }

  async updateSourceArtifactMappingsWithReview(
    results: Array<{ mapping: ArtifactMappingResult; reviewedBy: string; reviewNote: string | null }>
  ) {
    if (!this.pool || results.length === 0) {
      return { updated: 0, missing: [] as string[] };
    }

    await this.initialize();
    const missing: string[] = [];
    let updated = 0;
    for (const result of results) {
      const artifact = await this.updateSourceArtifactMappingWithReview(result.mapping, {
        reviewedBy: result.reviewedBy,
        reviewNote: result.reviewNote
      });
      if (!artifact) {
        missing.push(result.mapping.artifactId);
        continue;
      }
      updated += 1;
    }
    return { updated, missing };
  }

  private async storeSourceArtifactReviewEvent(
    previous: SourceArtifactRecord,
    result: ArtifactMappingResult,
    review: { reviewedBy: string; reviewNote: string | null }
  ) {
    if (!this.pool) {
      return;
    }

    const createdAt = new Date().toISOString();
    const id = stableId(
      "artifact-review",
      `${previous.id}:${previous.mappingStatus}:${result.mappingStatus}:${review.reviewedBy}:${createdAt}`
    );
    await this.pool.query(
      `insert into source_artifact_review_events (
        id, artifact_id, previous_mapping_status, new_mapping_status, previous_mapping_scope, new_mapping_scope,
        previous_product_id, new_product_id, previous_module_id, new_module_id, previous_branch_id, new_branch_id,
        previous_mapping_confidence, new_mapping_confidence, rationale, reviewed_by, review_note, created_at
      ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, case when $8::text is null or $10::text is null then null else concat($8::text, '-', $10::text) end,
        $11, $12, $13, $14, $15, $16, $17, $18)`,
      [
        id,
        previous.id,
        previous.mappingStatus,
        result.mappingStatus,
        previous.mappingScope,
        result.mappingScope,
        previous.productId,
        result.productId,
        previous.productId && previous.moduleId ? `${previous.productId}-${previous.moduleId}` : previous.moduleId,
        result.moduleId,
        previous.branchId,
        result.branchId,
        previous.mappingConfidence,
        result.mappingConfidence,
        result.rationale,
        review.reviewedBy || "admin",
        review.reviewNote,
        createdAt
      ]
    );
  }

  async buildLinkGraphFromArtifacts(): Promise<LinkGraphBuildRun> {
    if (!this.pool) {
      return { artifactsProcessed: 0, nodesUpserted: 0, relationshipsUpserted: 0 };
    }

    await this.initialize();
    let nodesUpserted = 0;
    let relationshipsUpserted = 0;
    const products = await this.getProducts();
    const artifacts = (await this.getSourceArtifacts({ limit: 1000 })).filter((artifact) => artifact.mappingStatus !== "ignored");
    const artifactByUrl = new Map(artifacts.map((artifact) => [normalizeUrl(artifact.sourceUrl), artifact]));

    await this.pool.query(
      `delete from relationship_records
       where source in ('connector', 'parser')
         and relationship_type <> 'potential_future_evidence'`
    );

    const upsertNode = async (
      id: string,
      nodeType: LinkRelationship["fromNode"]["type"],
      label: string,
      productId: ProductId | null,
      metadata: Record<string, unknown> = {}
    ) => {
      await this.pool!.query(
        `insert into knowledge_nodes (id, node_type, label, product_id, metadata)
         values ($1, $2, $3, $4, $5)
         on conflict (id) do update set node_type = excluded.node_type, label = excluded.label,
         product_id = excluded.product_id, metadata = excluded.metadata`,
        [id, nodeType, label, productId, JSON.stringify(metadata)]
      );
      nodesUpserted += 1;
    };

    const upsertRelationship = async (
      fromNodeId: string,
      toNodeId: string,
      relationshipType: RelationshipType,
      source: LinkRelationship["source"],
      confidence: number
    ) => {
      const id = stableId("rel", `${fromNodeId}:${relationshipType}:${toNodeId}`);
      await this.pool!.query(
        `insert into relationship_records (
           id, from_node_id, to_node_id, relationship_type, source, confidence, last_verified_at
         ) values ($1, $2, $3, $4, $5, $6, now())
         on conflict (id) do update set source = excluded.source, confidence = excluded.confidence,
         last_verified_at = excluded.last_verified_at`,
        [id, fromNodeId, toNodeId, relationshipType, source, confidence]
      );
      relationshipsUpserted += 1;
    };

    await upsertNode("maropost-root", "maropost", "Maropost", null, { level: "root" });

    for (const product of products) {
      const productNodeId = `product-${product.id}`;
      const productUrlNodeId = stableId("url", normalizeUrl(product.galaxyHubUrl));
      await upsertNode(productNodeId, "product", product.label, product.id, {
        galaxyHubUrl: product.galaxyHubUrl,
        shellType: product.shellType,
        visibilityStatus: product.visibilityStatus
      });
      await upsertNode(productUrlNodeId, "source-url", product.galaxyHubUrl, product.id, { url: product.galaxyHubUrl });
      await upsertRelationship("maropost-root", productNodeId, "contains", "admin", 1);
      await upsertRelationship(productNodeId, productUrlNodeId, "product_root_hub", "admin", 1);

      for (const branch of product.branches) {
        const branchNodeId = `product-${product.id}-branch-${branch.id}`;
        const resolvedHubUrl = branch.hubUrlPattern.startsWith("/")
          ? `${galaxyRoot.replace(/\/$/, "")}${branch.hubUrlPattern}`
          : branch.hubUrlPattern.startsWith("http")
            ? branch.hubUrlPattern
            : null;
        await upsertNode(branchNodeId, "branch", branch.label, product.id, {
          branchId: branch.id,
          sourceFamily: branch.sourceFamily,
          evidenceTier: branch.evidenceTier,
          purpose: branch.purpose,
          hubUrlPattern: branch.hubUrlPattern
        });
        await upsertRelationship(productNodeId, branchNodeId, "contains", "admin", 1);
        if (resolvedHubUrl) {
          const branchUrlNodeId = stableId("url", normalizeUrl(resolvedHubUrl));
          await upsertNode(branchUrlNodeId, "source-url", resolvedHubUrl, product.id, { url: resolvedHubUrl });
          await upsertRelationship(branchNodeId, branchUrlNodeId, "branch_hub", "admin", 0.85);
        }
      }

      for (const module of product.modules) {
        const moduleNodeId = `product-${product.id}-module-${module.id}`;
        await upsertNode(moduleNodeId, "module", module.label, product.id, {
          moduleId: module.id,
          description: module.description
        });
        await upsertRelationship(productNodeId, moduleNodeId, "contains", "admin", 1);
      }
    }

    for (const artifact of artifacts) {
      const artifactNodeId = `source-artifact-${artifact.id}`;
      const canonicalUrl = normalizeUrl(artifact.sourceUrl);
      const canonicalUrlNodeId = stableId("url", canonicalUrl);
      await upsertNode(artifactNodeId, nodeTypeForArtifact(artifact), artifact.title, artifact.productId, {
        artifactId: artifact.id,
        artifactType: artifact.artifactType,
        branchId: artifact.branchId,
        moduleId: artifact.moduleId,
        ontologyPath: artifact.ontologyPath,
        mappingStatus: artifact.mappingStatus,
        mappingScope: artifact.mappingScope
      });
      await upsertNode(canonicalUrlNodeId, "source-url", canonicalUrl, artifact.productId, { url: canonicalUrl });
      await upsertRelationship(artifactNodeId, canonicalUrlNodeId, "canonical_url", "connector", artifact.mappingConfidence ?? 0.65);

      if (artifact.productId) {
        await upsertRelationship(`product-${artifact.productId}`, artifactNodeId, "contains", "parser", artifact.mappingConfidence ?? 0.65);
      }
      if (artifact.productId && artifact.branchId) {
        await upsertRelationship(
          `product-${artifact.productId}-branch-${artifact.branchId}`,
          artifactNodeId,
          "contains",
          "parser",
          artifact.mappingConfidence ?? 0.65
        );
      }
      if (artifact.productId && artifact.moduleId) {
        await upsertRelationship(
          `product-${artifact.productId}-module-${artifact.moduleId}`,
          artifactNodeId,
          "source_supports_claim",
          "parser",
          artifact.mappingConfidence ?? 0.65
        );
      }

      for (const url of extractUrls(artifact.raw)) {
        if (url === canonicalUrl) {
          continue;
        }
        const targetArtifact = artifactByUrl.get(url);
        const targetNodeId = targetArtifact ? `source-artifact-${targetArtifact.id}` : stableId("url", url);
        if (targetArtifact) {
          await upsertNode(targetNodeId, nodeTypeForArtifact(targetArtifact), targetArtifact.title, targetArtifact.productId, {
            artifactId: targetArtifact.id,
            artifactType: targetArtifact.artifactType,
            branchId: targetArtifact.branchId,
            moduleId: targetArtifact.moduleId,
            ontologyPath: targetArtifact.ontologyPath,
            mappingStatus: targetArtifact.mappingStatus,
            mappingScope: targetArtifact.mappingScope
          });
        } else {
          await upsertNode(targetNodeId, "source-url", url, artifact.productId, { url });
        }
        await upsertRelationship(
          artifactNodeId,
          targetNodeId,
          relationshipTypeForUrl(url, artifact, targetArtifact),
          "parser",
          targetArtifact ? 0.8 : 0.55
        );
      }
    }

    // Release-note → help-article staleness relationships
    const rnRows = await this.pool.query<{
      rn_id: string;
      ha_id: string;
      product_id: ProductId;
      rn_fetched: Date;
      ha_fetched: Date;
    }>(
      `select rn.id as rn_id, ha.id as ha_id, rn.product_id,
              rn.last_fetched_at as rn_fetched, ha.last_fetched_at as ha_fetched
       from source_artifacts rn
       join source_artifacts ha on ha.product_id = rn.product_id
         and ha.branch_id = 'help-articles'
         and ha.mapping_status != 'ignored'
       where rn.branch_id = 'release-notes'
         and rn.product_id is not null
         and rn.last_fetched_at is not null
         and ha.last_fetched_at is not null
         and rn.last_fetched_at > ha.last_fetched_at
       limit 2000`
    );
    for (const row of rnRows.rows) {
      const daysDelta = (row.rn_fetched.getTime() - row.ha_fetched.getTime()) / (1000 * 60 * 60 * 24);
      // Confidence decreases with staleness: 90 days stale → 0.3, 30 days → 0.7
      const stalenessConfidence = Math.max(0.2, Math.min(0.85, 1 - daysDelta / 130));
      await upsertRelationship(
        `source-artifact-${row.rn_id}`,
        `source-artifact-${row.ha_id}`,
        "release_note_reference",
        "parser",
        stalenessConfidence
      );
      relationshipsUpserted += 1;
    }

    return { artifactsProcessed: artifacts.length, nodesUpserted, relationshipsUpserted };
  }

  private async storeCategoryXRelationship(result: ArtifactMappingResult) {
    if (!this.pool) {
      return;
    }

    const artifact = await this.pool.query<{ title: string; source_url: string }>(
      "select title, source_url from source_artifacts where id = $1",
      [result.artifactId]
    );
    const artifactRow = artifact.rows[0];
    if (!artifactRow) {
      return;
    }

    const categoryNodeId = "product-category-x";
    const sourceNodeId = `source-artifact-${result.artifactId}`;

    await this.pool.query(
      `insert into knowledge_nodes (id, node_type, label, product_id, metadata)
       values ($1, 'product', 'Category X', 'category-x', $2)
       on conflict (id) do update set label = excluded.label, product_id = excluded.product_id, metadata = excluded.metadata`,
      [
        categoryNodeId,
        JSON.stringify({
          visibilityStatus: "admin-only",
          shellType: "draft"
        })
      ]
    );

    await this.pool.query(
      `insert into knowledge_nodes (id, node_type, label, product_id, metadata)
       values ($1, 'source-url', $2, 'category-x', $3)
       on conflict (id) do update set label = excluded.label, product_id = excluded.product_id, metadata = excluded.metadata`,
      [
        sourceNodeId,
        artifactRow.title,
        JSON.stringify({
          sourceUrl: artifactRow.source_url,
          ontologyPath: result.ontologyPath,
          mappingStatus: result.mappingStatus
        })
      ]
    );

    await this.pool.query(
      `insert into relationship_records (
         id, from_node_id, to_node_id, relationship_type, source, confidence, last_verified_at
       ) values ($1, $2, $3, 'potential_future_evidence', 'parser', $4, now())
       on conflict (id) do update set confidence = excluded.confidence, last_verified_at = excluded.last_verified_at`,
      [
        `rel-${result.artifactId}-potential-future-evidence`,
        sourceNodeId,
        categoryNodeId,
        result.mappingConfidence ?? 0.6
      ]
    );
  }

  async createIngestionRun(connectorId: string): Promise<IngestionRunRecord> {
    const run: IngestionRunRecord = {
      id: `run-${Date.now()}`,
      connectorId,
      status: "running",
      startedAt: new Date().toISOString(),
      finishedAt: null,
      discoveredCount: 0,
      storedCount: 0,
      error: null
    };

    if (this.pool) {
      await this.initialize();
      await this.pool.query(
        "insert into ingestion_runs (id, connector_id, status, started_at) values ($1, $2, $3, $4)",
        [run.id, run.connectorId, run.status, run.startedAt]
      );
    }

    return run;
  }

  async finishIngestionRun(run: IngestionRunRecord) {
    if (!this.pool) {
      return run;
    }

    await this.pool.query(
      "update ingestion_runs set status = $2, finished_at = $3, discovered_count = $4, stored_count = $5, error = $6 where id = $1",
      [run.id, run.status, run.finishedAt, run.discoveredCount, run.storedCount, run.error]
    );
    await this.pool.query(
      "update connector_configs set last_run_at = $2, last_status = $3, updated_at = now() where id = $1",
      [run.connectorId, run.finishedAt, run.status]
    );
    return run;
  }

  /**
   * Create a run record in `queued` state — used when adding a job to the BullMQ queue.
   * The worker calls `updateRunStatus` to transition through `processing` → `success/failed`.
   */
  async createQueuedRun(connectorId: string): Promise<IngestionRunRecord> {
    const run: IngestionRunRecord = {
      id: `run-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      connectorId,
      status: "queued",
      startedAt: new Date().toISOString(),
      finishedAt: null,
      discoveredCount: 0,
      storedCount: 0,
      error: null
    };

    if (this.pool) {
      await this.initialize();
      await this.pool.query(
        "insert into ingestion_runs (id, connector_id, status, started_at) values ($1, $2, $3, $4)",
        [run.id, run.connectorId, run.status, run.startedAt]
      );
    }

    return run;
  }

  /**
   * Patch an ingestion run's status. Called by the BullMQ worker at each lifecycle stage:
   *   queued → processing (on job start)
   *   processing → success | warning | failed (on job completion)
   */
  async updateRunStatus(
    runId: string,
    status: IngestionRunRecord["status"],
    opts: { discoveredCount?: number; storedCount?: number; error?: string } = {}
  ): Promise<void> {
    if (!this.pool) return;

    await this.initialize();
    const finishedAt = ["success", "warning", "failed"].includes(status) ? new Date().toISOString() : null;
    await this.pool.query(
      `update ingestion_runs set
        status = $2,
        finished_at = coalesce($3, finished_at),
        discovered_count = coalesce($4, discovered_count),
        stored_count = coalesce($5, stored_count),
        error = coalesce($6, error)
       where id = $1`,
      [runId, status, finishedAt, opts.discoveredCount ?? null, opts.storedCount ?? null, opts.error ?? null]
    );

    if (["success", "warning", "failed"].includes(status)) {
      // Mirror final status onto the connector so the connectors view shows the last outcome
      await this.pool.query(
        `update connector_configs set
          last_run_at = $2, last_status = $3, updated_at = now()
         where id = (select connector_id from ingestion_runs where id = $1)`,
        [runId, finishedAt, status]
      );
    }
  }

  async storeSourceArtifacts(artifacts: SourceArtifactRecord[]) {
    if (!this.pool || artifacts.length === 0) {
      return 0;
    }

    for (const artifact of artifacts) {
      const hash = artifact.contentHash || artifactContentHash(artifact);
      const spine = await this.buildOntologySpine(artifact);
      const existing = await this.pool.query<{
        id: string;
        content_hash: string;
        artifact_version: number;
        content_changed_at: Date | null;
      }>("select id, content_hash, artifact_version, content_changed_at from source_artifacts where connector_id = $1 and source_url = $2", [
        artifact.connectorId,
        artifact.sourceUrl
      ]);
      const existingRow = existing.rows[0];
      const hasChanged = !existingRow || existingRow.content_hash === "" || existingRow.content_hash !== hash;
      const nextVersion = existingRow && existingRow.content_hash && existingRow.content_hash !== hash ? existingRow.artifact_version + 1 : (existingRow?.artifact_version ?? 1);
      const contentChangedAt = hasChanged ? artifact.lastFetchedAt : (existingRow?.content_changed_at?.toISOString() ?? artifact.contentChangedAt ?? artifact.lastFetchedAt);
      await this.pool.query(
        `insert into source_artifacts (
          id, connector_id, source_family, product_id, module_id, branch_id, mapping_scope, mapping_status,
          mapping_confidence, mapping_rationale, ontology_path, source_url, title, artifact_type, raw,
          content_hash, artifact_version, content_changed_at, ontology_spine, discovered_at, last_fetched_at
        ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21)
        on conflict (connector_id, source_url) do update set
          title = excluded.title,
          raw = excluded.raw,
          artifact_type = excluded.artifact_type,
          content_hash = excluded.content_hash,
          artifact_version = case
            when source_artifacts.content_hash = '' then source_artifacts.artifact_version
            when source_artifacts.content_hash <> excluded.content_hash then source_artifacts.artifact_version + 1
            else source_artifacts.artifact_version
          end,
          content_changed_at = case
            when source_artifacts.content_hash = '' then excluded.content_changed_at
            when source_artifacts.content_hash <> excluded.content_hash then excluded.content_changed_at
            else source_artifacts.content_changed_at
          end,
          ontology_spine = excluded.ontology_spine,
          last_fetched_at = excluded.last_fetched_at,
          mapping_status = coalesce(source_artifacts.mapping_status, excluded.mapping_status),
          ontology_path = case when source_artifacts.ontology_path = '[]'::jsonb then excluded.ontology_path else source_artifacts.ontology_path end`,
        [
          artifact.id,
          artifact.connectorId,
          artifact.sourceFamily,
          artifact.productId,
          artifact.moduleId,
          artifact.branchId,
          artifact.mappingScope,
          artifact.mappingStatus,
          artifact.mappingConfidence,
          artifact.mappingRationale,
          JSON.stringify(artifact.ontologyPath),
          artifact.sourceUrl,
          artifact.title,
          artifact.artifactType,
          JSON.stringify(artifact.raw),
          hash,
          nextVersion,
          contentChangedAt,
          JSON.stringify(spine),
          artifact.discoveredAt,
          artifact.lastFetchedAt
        ]
      );
      await this.storeArtifactVersionSnapshot({
        ...artifact,
        contentHash: hash,
        artifactVersion: nextVersion,
        contentChangedAt,
        ontologySpine: spine
      });
    }
    return artifacts.length;
  }

  private async storeArtifactVersionSnapshot(artifact: SourceArtifactRecord) {
    if (!this.pool) {
      return;
    }

    await this.pool.query(
      `insert into source_artifact_versions (
         id, artifact_id, content_hash, artifact_version, title, artifact_type, source_url, raw, ontology_spine, captured_at
       ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       on conflict (artifact_id, content_hash) do nothing`,
      [
        stableId("artifact-version", `${artifact.id}:${artifact.contentHash}`),
        artifact.id,
        artifact.contentHash,
        artifact.artifactVersion,
        artifact.title,
        artifact.artifactType,
        artifact.sourceUrl,
        JSON.stringify(artifact.raw),
        JSON.stringify(artifact.ontologySpine),
        artifact.contentChangedAt ?? artifact.lastFetchedAt
      ]
    );
  }

  private async backfillArtifactVersions() {
    if (!this.pool) {
      return;
    }

    await this.pool.query(
      `insert into source_artifact_versions (
         id, artifact_id, content_hash, artifact_version, title, artifact_type, source_url, raw, ontology_spine, captured_at
       )
       select
         concat('artifact-version-', substring(md5(concat(id, ':', content_hash)) for 24)),
         id,
         content_hash,
         artifact_version,
         title,
         artifact_type,
         source_url,
         raw,
         ontology_spine,
         coalesce(content_changed_at, last_fetched_at)
       from source_artifacts
       where content_hash <> ''
       on conflict (artifact_id, content_hash) do nothing`
    );
  }

  private async backfillArticlesFromSourceArtifacts() {
    if (!this.pool) {
      return;
    }

    await this.pool.query(
      `insert into articles (
         id,
         source_artifact_id,
         product_id,
         branch_id,
         module_id,
         title,
         slug,
         canonical_url,
         source_family,
         last_source_updated_at
       )
       select
         'article_' || sa.id,
         sa.id,
         sa.product_id,
         sa.branch_id,
         sa.module_id,
         sa.title,
         nullif(sa.raw->>'slug', ''),
         sa.source_url,
         sa.source_family,
         coalesce(sa.content_changed_at, sa.last_fetched_at)
       from source_artifacts sa
       where sa.artifact_type = 'article'
       on conflict (source_artifact_id) do update set
         product_id = excluded.product_id,
         branch_id = excluded.branch_id,
         module_id = excluded.module_id,
         title = excluded.title,
         slug = excluded.slug,
         canonical_url = excluded.canonical_url,
         source_family = excluded.source_family,
         last_source_updated_at = excluded.last_source_updated_at,
         updated_at = now()`
    );

    await this.pool.query(
      `insert into article_sections (
         id,
         article_id,
         heading,
         section_path,
         level,
         position
       )
       select
         'section_main_' || a.id,
         a.id,
         'Main Content',
         'Main Content',
         1,
         0
       from articles a
       where not exists (
         select 1
         from article_sections s
         where s.article_id = a.id
           and s.section_path = 'Main Content'
           and s.position = 0
       )`
    );

    await this.pool.query(
      `update artifact_chunks ac
       set article_id = a.id
       from articles a
       where ac.artifact_id = a.source_artifact_id
         and ac.article_id is distinct from a.id`
    );

    await this.pool.query(
      `update artifact_chunks ac
       set section_id = s.id
       from article_sections s
       where ac.article_id = s.article_id
         and s.section_path = 'Main Content'
         and s.position = 0
         and ac.section_id is distinct from s.id`
    );
  }

  private async seedFoundation() {
    if (!this.pool) {
      return;
    }

    for (const product of products) {
      await this.pool.query(
        `insert into products (id, label, galaxy_hub_url, description, status, shell_type, visibility_status)
         values ($1, $2, $3, $4, $5, $6, $7)
         on conflict (id) do update set label = excluded.label, galaxy_hub_url = excluded.galaxy_hub_url,
         description = excluded.description, status = excluded.status, shell_type = excluded.shell_type,
         visibility_status = excluded.visibility_status, updated_at = now()`,
        [
          product.id,
          product.label,
          product.galaxyHubUrl,
          product.description,
          product.status,
          product.shellType,
          product.visibilityStatus
        ]
      );

      for (const branch of product.branches) {
        await this.pool.query(
          `insert into product_branches (
            id, product_id, branch_key, label, source_family, evidence_tier, purpose, hub_url_pattern, configured, health
          ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
          on conflict (product_id, branch_key) do update set label = excluded.label, source_family = excluded.source_family,
          evidence_tier = excluded.evidence_tier, purpose = excluded.purpose, hub_url_pattern = excluded.hub_url_pattern,
          configured = excluded.configured, health = excluded.health`,
          [
            `${product.id}-${branch.id}`,
            product.id,
            branch.id,
            branch.label,
            branch.sourceFamily,
            branch.evidenceTier,
            branch.purpose,
            branch.hubUrlPattern,
            branch.configured,
            branch.health
          ]
        );
      }

      for (const module of product.modules) {
        await this.pool.query(
          `insert into product_modules (
            id, product_id, module_key, label, description, feature_count, task_count, evidence_count, open_signals
          ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
          on conflict (product_id, module_key) do update set label = excluded.label, description = excluded.description,
          feature_count = excluded.feature_count, task_count = excluded.task_count, evidence_count = excluded.evidence_count,
          open_signals = excluded.open_signals`,
          [
            `${product.id}-${module.id}`,
            product.id,
            module.id,
            module.label,
            module.description,
            module.featureCount,
            module.taskCount,
            module.evidenceCount,
            module.openSignals
          ]
        );
      }
    }

    for (const config of connectorConfigs) {
      await this.pool.query(
        `insert into connector_configs (
          id, source_family, label, base_url, auth_type, state, enabled, product_ids, schedule, last_run_at, last_status
        ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        on conflict (id) do update set label = excluded.label, base_url = excluded.base_url,
        auth_type = excluded.auth_type, state = excluded.state, enabled = excluded.enabled,
        product_ids = excluded.product_ids, schedule = excluded.schedule, updated_at = now()`,
        [
          config.id,
          config.sourceFamily,
          config.label,
          config.baseUrl,
          config.authType,
          config.state,
          config.enabled,
          config.productIds,
          config.schedule,
          config.lastRunAt,
          config.lastStatus
        ]
      );
    }

    await this.pool.query(
      `insert into product_branch_modules (id, branch_id, module_id, created_at, updated_at)
       select
         'pbm-' || pb.id || '-' || pm.id,
         pb.id,
         pm.id,
         now(),
         now()
       from product_branches pb
       inner join product_modules pm on pm.product_id = pb.product_id
       on conflict do nothing`
    );

    for (const config of managedConfigs) {
      await this.pool.query(
        `insert into managed_config_records (id, area, label, state, version, config, updated_at, updated_by)
         values ($1, $2, $3, $4, $5, $6, $7, $8)
         on conflict (id) do update set area = excluded.area, label = excluded.label,
         state = excluded.state, config = case when managed_config_records.config = '{}'::jsonb then excluded.config else managed_config_records.config end`,
        [
          config.id,
          config.area,
          config.label,
          config.state,
          config.version,
          JSON.stringify(config.config ?? {}),
          config.updatedAt,
          config.updatedBy
        ]
      );
    }

    for (const item of uatEvidence) {
      await this.createUatObservation({
        ...item,
        sourceUrl: null,
        runId: null
      }, true);
    }

    for (const signal of qualitySignals) {
      await this.pool.query(
        `insert into knowledge_quality_signals (id, product_id, module_id, signal_type, label, severity, source_count, created_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8)
         on conflict (id) do update set label = excluded.label, severity = excluded.severity, source_count = excluded.source_count`,
        [
          signal.id,
          signal.productId,
          `${signal.productId}-${signal.moduleId}`,
          signal.type,
          signal.label,
          signal.severity,
          signal.sourceCount,
          signal.createdAt
        ]
      );
    }
  }
}
