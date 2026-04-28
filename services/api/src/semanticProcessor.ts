import { createHash } from "node:crypto";
import type { BranchId, ChunkSemanticRecord, KnowledgeChunkRecord, SemanticEntity, UserRole } from "../../../packages/core/src/index.ts";

export const SEMANTIC_PROCESSOR_VERSION = "heuristic-v1";

const unique = <T>(items: T[]) => [...new Set(items)];

const hasAny = (text: string, terms: string[]) => terms.some((term) => text.includes(term));

const topicTerms: Array<{ topic: string; terms: string[] }> = [
  { topic: "payments", terms: ["payment", "payments", "refund", "layby", "voucher", "invoice"] },
  { topic: "inventory", terms: ["inventory", "stock", "warehouse", "supplier", "transfer", "replenishment"] },
  { topic: "orders", terms: ["order", "orders", "fulfilment", "fulfillment", "receipt", "purchase order"] },
  { topic: "customers", terms: ["customer", "customers", "contact", "subscriber", "profile"] },
  { topic: "campaigns", terms: ["campaign", "email", "sms", "unsubscribe", "journey", "footer"] },
  { topic: "reports", terms: ["report", "reports", "analytics", "dashboard", "export"] },
  { topic: "api", terms: ["api", "endpoint", "developer", "parameter", "response"] },
  { topic: "training", terms: ["training", "video", "tutorial", "webinar", "overview"] },
  { topic: "release-change", terms: ["release", "fixed", "improvement", "enhancement", "bug fix", "changed"] },
  { topic: "configuration", terms: ["configure", "configuration", "setting", "setup", "preference"] }
];

const roleRules: Array<{ role: UserRole; terms: string[] }> = [
  { role: "developer", terms: ["api", "endpoint", "parameter", "response", "integration"] },
  { role: "store-staff", terms: ["pos", "register", "sale", "refund", "layby"] },
  { role: "admin", terms: ["configure", "configuration", "permission", "setting", "setup"] },
  { role: "merchant", terms: ["store", "website", "customer", "order", "product"] },
  { role: "support-agent", terms: ["error", "issue", "fix", "troubleshoot", "unable"] },
  { role: "technical-writer", terms: ["article", "documentation", "release note", "guide"] },
  { role: "product-manager", terms: ["idea", "request", "enhancement", "demand"] },
  { role: "customer-success", terms: ["training", "onboarding", "best practice", "webinar"] }
];

const intentForBranch = (branchId: BranchId | null) => {
  switch (branchId) {
    case "help-articles":
      return "how-to";
    case "release-notes":
      return "change-understanding";
    case "api-documentation":
      return "developer-reference";
    case "training-videos":
      return "guided-learning";
    case "community-discussions":
      return "problem-signal";
    case "product-ideas":
      return "demand-signal";
    case "resources-blogs":
      return "education";
    default:
      return "general-reference";
  }
};

const extractEntities = (text: string): SemanticEntity[] => {
  const entities: SemanticEntity[] = [];
  for (const match of text.matchAll(/\b(GET|POST|PATCH|PUT|DELETE)\s+(\/[a-z0-9_/{}/:-]+)/gi)) {
    entities.push({ type: "api-endpoint", value: `${match[1]?.toUpperCase()} ${match[2]}`, confidence: 0.9 });
  }
  for (const match of text.matchAll(/\b(?:release|version)\s+([0-9]+(?:\.[0-9]+){1,4})\b/gi)) {
    entities.push({ type: "release-version", value: match[1] ?? "", confidence: 0.85 });
  }
  for (const match of text.matchAll(/\b(?:go to|navigate to|from)\s+([A-Z][A-Za-z0-9 &>/-]+(?:>\s*[A-Z][A-Za-z0-9 &>/-]+)+)/g)) {
    entities.push({ type: "ui-path", value: match[1]?.trim() ?? "", confidence: 0.7 });
  }
  for (const match of text.matchAll(/\b(error|timeout|failed|unable|incorrect|duplicate|missing)\b[^.\n]{0,80}/gi)) {
    entities.push({ type: "error", value: match[0].trim(), confidence: 0.65 });
  }
  if (/\b(permission|role|access|restricted)\b/i.test(text)) {
    entities.push({ type: "permission", value: "permission/access control", confidence: 0.65 });
  }
  return unique(entities.filter((entity) => entity.value).map((entity) => JSON.stringify(entity))).map((entity) => JSON.parse(entity) as SemanticEntity);
};

export const analyzeSemanticText = (text: string, branchId: BranchId | null = null) => {
  const lowered = text.toLowerCase();
  const topics = unique(topicTerms.filter((rule) => hasAny(lowered, rule.terms)).map((rule) => rule.topic));
  const roles = unique(roleRules.filter((rule) => hasAny(lowered, rule.terms)).map((rule) => rule.role));
  const intents = unique([intentForBranch(branchId), ...topics.map((topic) => `topic:${topic}`)]);
  const entities = extractEntities(text);
  return { topics, roles, intents, entities };
};

const extractCandidates = (chunk: KnowledgeChunkRecord) => {
  const headingCandidates = chunk.content
    .split(/\n+/)
    .map((line) => line.trim())
    .filter((line) => /^[A-Z][A-Za-z0-9 ,&'()/-]{5,90}$/.test(line))
    .slice(0, 5);
  const taskCandidates = chunk.content
    .split(/\n+/)
    .map((line) => line.trim())
    .filter((line) => /^(how to|create|add|configure|set up|manage|update|delete|export|import)\b/i.test(line))
    .slice(0, 5);
  return {
    featureCandidates: unique([chunk.title, ...headingCandidates]).slice(0, 8),
    taskCandidates: unique(taskCandidates).slice(0, 8)
  };
};

export const buildSemanticRecord = (chunk: KnowledgeChunkRecord): ChunkSemanticRecord => {
  const text = `${chunk.title}\n${chunk.content}\n${chunk.ontologyPath.join(" ")}`;
  const { topics, roles, intents } = analyzeSemanticText(text, chunk.branchId);
  const entities = extractEntities(`${chunk.title}\n${chunk.content}`);
  const { featureCandidates, taskCandidates } = extractCandidates(chunk);
  const confidence = Math.min(0.9, 0.45 + Math.min(topics.length, 5) * 0.06 + Math.min(entities.length, 5) * 0.04 + (roles.length > 0 ? 0.08 : 0));
  return {
    id: `semantic-${createHash("sha256").update(`${chunk.id}:${SEMANTIC_PROCESSOR_VERSION}`).digest("hex").slice(0, 24)}`,
    chunkId: chunk.id,
    artifactId: chunk.artifactId,
    productId: chunk.productId,
    moduleId: chunk.moduleId,
    branchId: chunk.branchId,
    intents,
    topics: unique(topics),
    entities,
    roles: unique(roles),
    featureCandidates,
    taskCandidates,
    confidence: Number(confidence.toFixed(4)),
    processorVersion: SEMANTIC_PROCESSOR_VERSION,
    ontologySpine: chunk.ontologySpine,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
};
