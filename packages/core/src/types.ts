export type ProductId =
  | "commerce-cloud"
  | "marketing-cloud"
  | "merchandising-cloud"
  | "service-cloud"
  | "neto-by-maropost"
  | "retail-express"
  | "da-vinci-ai"
  | "inboxaware"
  | "jetsend"
  | "retail-cloud"
  | "category-x";

export type BranchId =
  | "help-articles"
  | "release-notes"
  | "api-documentation"
  | "resources-blogs"
  | "community-discussions"
  | "product-ideas"
  | "training-videos";

export type EvidenceTier = "tier-1" | "tier-2" | "tier-3" | "tier-4" | "tier-5";

export type SourceFamily =
  | "galaxy-help"
  | "release-notes"
  | "api-docs"
  | "training-video"
  | "community"
  | "product-ideas"
  | "resources-blogs"
  | "uat-observation";

export type UserRole =
  | "merchant"
  | "store-staff"
  | "admin"
  | "developer"
  | "support-agent"
  | "technical-writer"
  | "product-manager"
  | "customer-success"
  | "future-customer";

export type RelationshipType =
  | "contains"
  | "product_root_hub"
  | "branch_hub"
  | "canonical_url"
  | "related_article"
  | "module_dependency"
  | "cross_product_dependency"
  | "release_note_reference"
  | "training_reference"
  | "api_doc_reference"
  | "suggested_next_step"
  | "potential_future_evidence"
  | "uat_evidence_for"
  | "source_supports_claim";

export interface KnowledgeNodeRef {
  id: string;
  type:
    | "maropost"
    | "product"
    | "branch"
    | "module"
    | "feature"
    | "task"
    | "folder"
    | "article"
    | "section"
    | "chunk"
    | "evidence"
    | "truth"
    | "source-url"
    | "api-endpoint"
    | "training-asset"
    | "release-note";
  label: string;
}

export interface LinkRelationship {
  id: string;
  fromNode: KnowledgeNodeRef;
  toNode: KnowledgeNodeRef;
  relationshipType: RelationshipType;
  source: "connector" | "parser" | "admin" | "inference" | "user_feedback";
  confidence: number;
  createdAt: string;
  lastVerifiedAt: string | null;
}

export interface LinkGraphBuildRun {
  artifactsProcessed: number;
  nodesUpserted: number;
  relationshipsUpserted: number;
}

export interface ProductBranch {
  id: BranchId;
  label: string;
  sourceFamily: SourceFamily;
  evidenceTier: EvidenceTier;
  purpose: string;
  hubUrlPattern: string;
  configured: boolean;
  discoveredCount: number;
  health: "not-configured" | "healthy" | "warning" | "failed";
}

export interface ProductModule {
  id: string;
  label: string;
  description: string;
  featureCount: number;
  taskCount: number;
  evidenceCount: number;
  openSignals: number;
}

export interface MaropostProduct {
  id: ProductId;
  label: string;
  galaxyHubUrl: string;
  description: string;
  status: "seeded" | "configured" | "needs-review";
  shellType: "core" | "legacy" | "pipeline" | "draft";
  visibilityStatus: "active" | "hidden" | "admin-only";
  branches: ProductBranch[];
  modules: ProductModule[];
}

/** GET /api/products/:id/branch-modules — junction links use logical shell keys (branch_key / module_key). */
export interface ProductBranchModuleLink {
  branchId: BranchId | string;
  moduleId: string;
}

export interface ProductBranchModulesResponse {
  productId: ProductId;
  links: ProductBranchModuleLink[];
}

export interface ApiEndpointRegistryEntry {
  id: string;
  method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  path: string;
  group: string;
  purpose: string;
  auth: "bearer" | "public" | "unknown";
  owner: "hierarchy" | "content" | "media" | "governance" | "ops" | "search";
  lastVerifiedAt: string | null;
}

export interface UatBrowserStep {
  stepIndex: number;
  action: "navigate" | "click" | "fill" | "select" | "hover" | "wait" | "assert-text" | "assert-visible" | "screenshot" | "download" | "scroll";
  selector: string | null;          // CSS/XPath selector for the target element
  value: string | null;             // fill value, URL for navigate, assertion text
  waitMs: number | null;            // explicit wait after step
  description: string | null;       // human-readable step label
  expectedResult: string | null;    // what a pass looks like for this step
}

export interface UatEvidenceRecord {
  id: string;
  productId: ProductId;
  moduleId: string;
  feature: string;
  task: string;
  role: UserRole;
  uiPath: string;
  environment: "uat" | "staging" | "demo" | "production-observation";
  buildVersion: string;
  observedBehavior: string;
  expectedBehavior: string;
  result: "pass" | "fail" | "blocked" | "changed" | "unknown";
  reviewStatus: "unreviewed" | "reviewed" | "disputed" | "superseded";
  freshness: "current" | "stale" | "unknown";
  evidenceTier: Extract<EvidenceTier, "tier-5">;
  capturedAt: string;
  modality: UatEvidenceModality | null;
}

export interface UatEvidenceModality {
  modalityType: "screenshot" | "video" | "download" | "text" | "mixed";
  screenshotUrl: string | null;
  videoUrl: string | null;
  downloadRef: string | null;       // file path or storage key
  extractedText: string | null;     // OCR or transcript text from screenshot/video
  capturedByStep: number | null;    // stepIndex that produced this evidence
}

export interface UatCredentialSchema {
  refType: "env-var" | "vault-ref" | "manual" | "sso-token" | "none";
  ref: string | null;               // e.g. "UAT_COMMERCE_CLOUD_PASSWORD" or vault path
  usernameField: string | null;     // CSS selector for username input
  passwordField: string | null;     // CSS selector for password input
  submitSelector: string | null;    // CSS selector for login submit button
  scope: string | null;             // e.g. "admin" | "merchant" | "staff"
  notes: string | null;
}

export interface UatTargetConfigRecord {
  id: string;
  productId: ProductId;
  moduleId: string | null;
  label: string;
  baseUrl: string;
  environment: UatEvidenceRecord["environment"];
  authStrategy: "manual-session" | "credential-ref" | "sso" | "public" | "unknown";
  credentialRef: string | null;
  crawlScope: Record<string, unknown>;
  status: "draft" | "active" | "paused" | "archived";
  createdAt: string;
  updatedAt: string;
  credentialSchema: UatCredentialSchema | null;   // structured credential config; credentialRef stays for backward compat
}

export interface UatJourneyRecord {
  id: string;
  targetId: string;
  productId: ProductId;
  moduleId: string | null;
  feature: string;
  task: string;
  role: UserRole;
  startUrl: string;
  uiPath: string;
  expectedOutcome: string;
  crawlDepth: number;
  status: "draft" | "ready" | "paused" | "archived";
  createdAt: string;
  updatedAt: string;
  browserPayload: UatBrowserStep[] | null;   // null = no automation steps defined yet
  automationStatus: "not-automated" | "partial" | "ready" | "failing";
}

export interface UatRunRecord {
  id: string;
  targetId: string;
  journeyId: string | null;
  status: "queued" | "running" | "success" | "warning" | "failed" | "blocked";
  startedAt: string;
  finishedAt: string | null;
  pagesVisited: number;
  observationsCreated: number;
  error: string | null;
  metadata: Record<string, unknown>;
}

export interface ManagedConfigRecord {
  id: string;
  area:
    | "product-data"
    | "source-rules"
    | "connector-policy"
    | "navigation"
    | "dashboard"
    | "design-token"
    | "evidence-policy";
  label: string;
  state: "draft" | "published" | "archived";
  version: number;
  config?: Record<string, unknown>;
  updatedAt: string;
  updatedBy: string;
}

export interface GovernanceAuditEvent {
  id: string;
  entityType: "managed-config" | "connector";
  entityId: string;
  entityLabel: string;
  changedBy: string;
  changeNote: string | null;
  previousValue: Record<string, unknown> | null;
  newValue: Record<string, unknown>;
  changedAt: string;
}

export interface KnowledgeQualitySignal {
  id: string;
  label: string;
  productId: ProductId;
  moduleId: string | null;
  type:
    | "stale-evidence-candidate"
    | "missing-coverage-candidate"
    | "weak-evidence"
    | "unmapped-content"
    | "broken-relationship"
    | "low-confidence-answer";
  severity: "low" | "medium" | "high";
  sourceCount: number;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface GapAnalysisRunRecord {
  generatedSignals: number;
  byType: Record<KnowledgeQualitySignal["type"], number>;
  bySeverity: Record<KnowledgeQualitySignal["severity"], number>;
  generatedAt: string;
  analyzerVersion: string;
}

export interface TruthAssertionRecord {
  id: string;
  productId: ProductId;
  moduleId: string | null;
  featureId: string | null;
  taskId: string | null;
  claim: string;
  status: "supported" | "weak" | "stale" | "conflicted" | "needs-review";
  confidence: number;
  evidenceCount: number;
  sourceFamilies: SourceFamily[];
  branchIds: BranchId[];
  ontologySpine: OntologySpine;
  metadata: Record<string, unknown>;
  generatedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface TruthConflictRecord {
  id: string;
  productId: ProductId;
  moduleId: string | null;
  truthAssertionId: string | null;
  conflictType: "stale-content" | "weak-evidence" | "mapping-review" | "source-disagreement";
  severity: KnowledgeQualitySignal["severity"];
  label: string;
  evidenceCount: number;
  sourceSignalIds: string[];
  status: "open" | "acknowledged" | "resolved" | "dismissed";
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface TruthGovernanceRunRecord {
  assertionsGenerated: number;
  /** Stable API alias for clients expecting `assertionsCreated` */
  assertionsCreated: number;
  conflictsGenerated: number;
  byStatus: Record<TruthAssertionRecord["status"], number>;
  byConflictType: Record<TruthConflictRecord["conflictType"], number>;
  generatedAt: string;
  analyzerVersion: string;
}

export interface ConnectorConfigRecord {
  id: string;
  sourceFamily: SourceFamily;
  label: string;
  baseUrl: string;
  authType: "bearer" | "public" | "credentials" | "unknown";
  state: "draft" | "enabled" | "paused" | "failed";
  enabled: boolean;
  productIds: ProductId[];
  schedule: string;
  lastRunAt: string | null;
  lastStatus: "never-run" | "success" | "warning" | "failed";
}

export interface IngestionRunRecord {
  id: string;
  connectorId: string;
  /** queued/processing are async-queue states; running is the legacy sync state */
  status: "queued" | "processing" | "running" | "success" | "warning" | "failed";
  startedAt: string;
  finishedAt: string | null;
  discoveredCount: number;
  storedCount: number;
  error: string | null;
}

export interface SourceArtifactRecord {
  id: string;
  connectorId: string;
  sourceFamily: SourceFamily;
  productId: ProductId | null;
  moduleId: string | null;
  branchId: BranchId | null;
  mappingScope: "product" | "global" | "ignored" | "review";
  mappingStatus: "unmapped" | "mapped" | "needs-review" | "ignored";
  mappingConfidence: number | null;
  mappingRationale: string | null;
  ontologyPath: string[];
  sourceUrl: string;
  title: string;
  artifactType: "category" | "knowledge-base" | "article" | "discussion" | "media" | "api-response" | "unknown";
  raw: unknown;
  contentHash: string;
  artifactVersion: number;
  contentChangedAt: string | null;
  ontologySpine: OntologySpine;
  discoveredAt: string;
  lastFetchedAt: string;
}

export interface SourceArtifactFacetCountsRecord {
  total: number;
  byArtifactType: Record<string, number>;
  byMappingStatus: Record<SourceArtifactRecord["mappingStatus"], number>;
  byMappingScope: Record<SourceArtifactRecord["mappingScope"], number>;
  bySourceFamily: Record<SourceFamily, number>;
  byProduct: Record<string, number>;
  byBranch: Record<string, number>;
  byConnector: Record<string, number>;
}

export interface SourceArtifactReviewQueueRecord {
  generatedAt: string;
  total: number;
  offset: number;
  limit: number;
  items: SourceArtifactRecord[];
  facets: SourceArtifactFacetCountsRecord;
  defaultStatuses: SourceArtifactRecord["mappingStatus"][];
}

export interface SourceArtifactReviewEventRecord {
  id: string;
  artifactId: string;
  previousMappingStatus: SourceArtifactRecord["mappingStatus"] | null;
  newMappingStatus: SourceArtifactRecord["mappingStatus"];
  previousMappingScope: SourceArtifactRecord["mappingScope"] | null;
  newMappingScope: SourceArtifactRecord["mappingScope"];
  previousProductId: ProductId | null;
  newProductId: ProductId | null;
  previousModuleId: string | null;
  newModuleId: string | null;
  previousBranchId: BranchId | null;
  newBranchId: BranchId | null;
  previousMappingConfidence: number | null;
  newMappingConfidence: number | null;
  rationale: string;
  reviewedBy: string;
  reviewNote: string | null;
  createdAt: string;
}

export interface OntologySpine {
  root: "Maropost";
  product: { id: ProductId; label: string } | null;
  branch: { id: BranchId; label: string } | null;
  module: { id: string; label: string } | null;
  feature: { id: string; label: string } | null;
  task: { id: string; label: string } | null;
  folder: { path: string[] };
  article: { id: string; title: string; url: string } | null;
  section: { id: string; title: string } | null;
  chunk: { id: string; index: number; title: string } | null;
  evidence: { id: string } | null;
  path: string[];
}

export interface SourceArtifactVersionRecord {
  id: string;
  artifactId: string;
  contentHash: string;
  artifactVersion: number;
  title: string;
  artifactType: SourceArtifactRecord["artifactType"];
  sourceUrl: string;
  raw: unknown;
  ontologySpine: OntologySpine;
  capturedAt: string;
}

export interface KnowledgeChunkRecord {
  id: string;
  artifactId: string;
  productId: ProductId | null;
  moduleId: string | null;
  branchId: BranchId | null;
  chunkIndex: number;
  title: string;
  content: string;
  tokenEstimate: number;
  evidenceId: string;
  sourceUrl: string;
  ontologyPath: string[];
  ontologySpine: OntologySpine;
  createdAt: string;
}

export interface ChunkingRun {
  artifactsProcessed: number;
  chunksCreated: number;
  evidenceCreated: number;
}

export interface SemanticEntity {
  type: "api-endpoint" | "ui-path" | "release-version" | "product-term" | "error" | "permission" | "unknown";
  value: string;
  confidence: number;
}

export interface ChunkSemanticRecord {
  id: string;
  chunkId: string;
  artifactId: string;
  productId: ProductId | null;
  moduleId: string | null;
  branchId: BranchId | null;
  intents: string[];
  topics: string[];
  entities: SemanticEntity[];
  roles: UserRole[];
  featureCandidates: string[];
  taskCandidates: string[];
  confidence: number;
  processorVersion: string;
  ontologySpine: OntologySpine;
  createdAt: string;
  updatedAt: string;
}

export interface SemanticProcessingRun {
  chunksProcessed: number;
  semanticRecordsUpserted: number;
  processorVersion: string;
}

export interface ChunkEmbeddingRecord {
  id: string;
  chunkId: string;
  artifactId: string;
  productId: ProductId | null;
  moduleId: string | null;
  branchId: BranchId | null;
  provider: string;
  model: string;
  dimensions: number;
  contentHash: string;
  ontologySpine: OntologySpine;
  createdAt: string;
  updatedAt: string;
}

export interface EmbeddingProcessingRun {
  chunksProcessed: number;
  embeddingRecordsUpserted: number;
  provider: string;
  model: string;
  dimensions: number;
}

export interface ProductFeatureCandidateRecord {
  id: string;
  productId: ProductId;
  moduleId: string | null;
  label: string;
  status: "candidate" | "verified" | "rejected";
  confidence: number;
  sourceCount: number;
  evidence: Array<{ chunkId: string; artifactId: string; sourceUrl: string; title: string }>;
  ontologySpine: OntologySpine;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface ProductTaskCandidateRecord {
  id: string;
  featureId: string | null;
  productId: ProductId;
  moduleId: string | null;
  label: string;
  role: UserRole | null;
  status: "candidate" | "verified" | "rejected";
  confidence: number;
  sourceCount: number;
  evidence: Array<{ chunkId: string; artifactId: string; sourceUrl: string; title: string }>;
  ontologySpine: OntologySpine;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface ProductCandidateReviewRecord {
  id: string;
  status: "candidate" | "verified" | "rejected";
  reviewedBy: string;
  reviewNote: string | null;
  reviewedAt: string;
  record: ProductFeatureCandidateRecord | ProductTaskCandidateRecord;
}

export interface FeatureTaskCandidateRun {
  semanticRecordsProcessed: number;
  featureCandidatesUpserted: number;
  taskCandidatesUpserted: number;
  analyzerVersion: string;
}

export interface SearchResultRecord {
  chunk: KnowledgeChunkRecord;
  score: number;
  matchedTerms: string[];
  semantic?: {
    topics: string[];
    intents: string[];
    roles: UserRole[];
    entities: SemanticEntity[];
    matchedTopics: string[];
    matchedIntents: string[];
    matchedRoles: UserRole[];
    matchedEntities: string[];
    featureCandidates: string[];
    taskCandidates: string[];
    confidence: number;
    processorVersion: string;
  };
  scoreBreakdown?: {
    text: number;
    semantic: number;
    embedding: number;
    ontology: number;
    confidence: number;
  };
}

export interface ProductAnswerPlanRecord {
  query: string;
  productId: ProductId | null;
  role: UserRole | null;
  intent:
    | "how-to"
    | "operational-recommendation"
    | "troubleshooting"
    | "configuration"
    | "developer-reference"
    | "documentation-review"
    | "product-demand"
    | "general";
  confidence: number;
  inferredModules: Array<{ id: string; label: string; confidence: number }>;
  inferredFeatures: Array<{ id: string; label: string; moduleId: string | null; status: ProductFeatureCandidateRecord["status"]; confidence: number }>;
  inferredTasks: Array<{ id: string; label: string; moduleId: string | null; status: ProductTaskCandidateRecord["status"]; confidence: number }>;
  sourcePriorities: Array<{ branchId: BranchId; reason: string; weight: number }>;
  retrievalQueries: string[];
  synthesisMode: "cited-retrieval" | "role-aware-guidance" | "cross-source-recommendation";
  warnings: string[];
  generatedAt: string;
}

export interface AnswerCitationRecord {
  id: string;
  chunkId: string;
  artifactId: string;
  title: string;
  sourceUrl: string;
  productId: ProductId | null;
  branchId: BranchId | null;
  moduleId: string | null;
  evidenceId: string;
  evidenceTier: EvidenceTier;
  confidence: number;
  quote: string;
  ontologyPath: string[];
  ontologySpine: OntologySpine;
}

export interface ProductAnswerRecord {
  query: string;
  productId: ProductId | null;
  branchId: BranchId | null;
  role: UserRole | null;
  answerStatus: "answered" | "low-confidence" | "no-evidence" | "conflict";
  answer: string;
  confidence: number;
  uncertainty: string[];
  citations: AnswerCitationRecord[];
  evidenceSummary: {
    citationCount: number;
    strongestTier: EvidenceTier | null;
    sourceBranches: BranchId[];
    products: ProductId[];
  };
  retrieval: {
    mode: "hybrid-semantic-v1" | "hybrid-semantic-embedding-v1";
    semanticProcessorVersion: string;
    embeddingStatus: "not-configured" | "available";
    embeddingProvider: string | null;
    embeddingModel: string | null;
    candidateCount: number;
  };
  answerPlan?: ProductAnswerPlanRecord;
  generatedAt: string;
}

export interface SourceCoverageRecord {
  productId: ProductId;
  productLabel: string;
  shellType: MaropostProduct["shellType"];
  visibilityStatus: MaropostProduct["visibilityStatus"];
  branchId: BranchId;
  branchLabel: string;
  sourceFamily: SourceFamily;
  artifactCount: number;
  mappedCount: number;
  needsReviewCount: number;
  chunkCount: number;
  lastFetchedAt: string | null;
  coverageStatus: "not-pulled" | "pulled" | "chunked";
}

export interface SourceCoverageBlockerRecord {
  productId: ProductId;
  productLabel: string;
  shellType: MaropostProduct["shellType"];
  branchId: BranchId;
  branchLabel: string;
  sourceFamily: SourceFamily;
  severity: "medium" | "high";
  reason: string;
  connectorCandidates: Array<{
    connectorId: string;
    label: string;
    state: ConnectorConfigRecord["state"];
    enabled: boolean;
    lastRunAt: string | null;
    lastStatus: ConnectorConfigRecord["lastStatus"];
  }>;
  recommendedAction: string;
}

export interface SourceHealthRecord {
  connectorId: string;
  label: string;
  sourceFamily: SourceFamily;
  state: ConnectorConfigRecord["state"];
  enabled: boolean;
  health: "healthy" | "warning" | "failed" | "not-run";
  lastRunAt: string | null;
  lastStatus: ConnectorConfigRecord["lastStatus"];
  latestRun: {
    id: string;
    status: IngestionRunRecord["status"];
    startedAt: string;
    finishedAt: string | null;
    discoveredCount: number;
    storedCount: number;
    error: string | null;
  } | null;
  artifactCount: number;
  mappedCount: number;
  needsReviewCount: number;
  ignoredCount: number;
  chunkCount: number;
  semanticCount: number;
  embeddingCount: number;
  relationshipCount: number;
  gapSignalCount: number;
  readiness: {
    ingestion: "ready" | "not-run" | "failed";
    mapping: "ready" | "needs-review" | "empty";
    chunking: "ready" | "empty";
    semantics: "ready" | "partial" | "empty";
    embeddings: "ready" | "partial" | "empty";
    gaps: "clear" | "has-gaps";
  };
  warnings: string[];
}

export interface OperationsSnapshotRecord {
  generatedAt: string;
  storageMode: "seed" | "postgres";
  queueMode?: "synchronous-fallback" | "async-queue";
  /** High-level subsystem readiness for dashboards and smoke tests */
  readiness: {
    ingestion: "ready" | "not-run" | "failed";
    mapping: "ready" | "needs-review" | "empty";
    chunking: "ready" | "empty";
    semantics: "ready" | "partial" | "empty";
    embeddings: "ready" | "partial" | "empty";
    gaps: "clear" | "has-gaps";
  };
  totals: {
    products: number;
    activeProducts: number;
    connectors: number;
    enabledConnectors: number;
    artifacts: number;
    mappedArtifacts: number;
    needsReviewArtifacts: number;
    ignoredArtifacts: number;
    chunks: number;
    semantics: number;
    embeddings: number;
    relationships: number;
    qualitySignals: number;
    truthAssertions: number;
    truthConflicts: number;
  };
  connectorReadiness: {
    healthy: number;
    warning: number;
    failed: number;
    notRun: number;
    blockedConnectorIds: string[];
  };
  coverageReadiness: {
    notPulled: number;
    pulled: number;
    chunked: number;
    activeMissingRequired: Array<{
      productId: ProductId;
      productLabel: string;
      branchId: BranchId;
      branchLabel: string;
      sourceFamily: SourceFamily;
    }>;
  };
  pipelineReadiness: {
    mapping: "ready" | "needs-review" | "empty";
    chunking: "ready" | "empty";
    semantics: "ready" | "partial" | "empty";
    embeddings: "ready" | "partial" | "empty";
    relationships: "ready" | "empty";
    gapAnalysis: "clear" | "has-gaps";
    truthGovernance: "ready" | "needs-review" | "empty";
  };
  reviewBacklog: {
    artifacts: number;
    highSeveritySignals: number;
    openTruthConflicts: number;
    topReasons: Array<{ reason: string; count: number }>;
  };
  nextRecommendedActions: string[];
}

export interface IngestionPipelinePlanRecord {
  generatedAt: string;
  requestedScope: {
    connectorIds: string[];
    sourceFamilies: SourceFamily[];
    productIds: ProductId[];
  };
  selectedCount: number;
  selectedConnectors: Array<{
    connectorId: string;
    label: string;
    sourceFamily: SourceFamily;
    state: ConnectorConfigRecord["state"];
    enabled: boolean;
    productIds: ProductId[];
    lastRunAt: string | null;
    lastStatus: ConnectorConfigRecord["lastStatus"];
  }>;
  skippedConnectors: Array<{
    connectorId: string;
    label: string;
    sourceFamily: SourceFamily;
    reason: string;
  }>;
  downstreamStages: Array<{
    id: "classify" | "chunk" | "semantics" | "feature-task-candidates" | "embeddings" | "link-graph" | "gap-analysis" | "truth-governance";
    label: string;
    purpose: string;
  }>;
  warnings: string[];
  nextAction: string;
}

export interface ArtifactMappingResult {
  artifactId: string;
  productId: ProductId | null;
  moduleId: string | null;
  branchId: BranchId | null;
  mappingScope: SourceArtifactRecord["mappingScope"];
  mappingStatus: SourceArtifactRecord["mappingStatus"];
  mappingConfidence: number | null;
  ontologyPath: string[];
  rationale: string;
}

export interface ArtifactMappingRun {
  total: number;
  mapped: number;
  needsReview: number;
  unmapped: number;
  ignored: number;
  results: ArtifactMappingResult[];
}
