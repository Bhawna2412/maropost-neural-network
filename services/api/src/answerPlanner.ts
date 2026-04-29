import type {
  BranchId,
  MaropostProduct,
  ProductAnswerPlanRecord,
  ProductFeatureCandidateRecord,
  ProductId,
  ProductTaskCandidateRecord,
  UserRole
} from "../../../packages/core/src/index.ts";
import { analyzeSemanticText } from "./semanticProcessor.ts";

const stopWords = new Set(["what", "which", "should", "check", "daily", "basis", "need", "needs", "for", "the", "and", "with", "from", "that"]);

const queryTerms = (query: string) =>
  query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .map((term) => term.trim())
    .filter((term) => term.length >= 3)
    .filter((term) => !stopWords.has(term));

const includesAny = (query: string, terms: string[]) => terms.some((term) => query.includes(term));

const inferIntent = (query: string, role: UserRole | null): ProductAnswerPlanRecord["intent"] => {
  const lowered = query.toLowerCase();
  if (role === "developer" || includesAny(lowered, ["api", "endpoint", "parameter", "webhook"])) {
    return "developer-reference";
  }
  if (role === "technical-writer" || includesAny(lowered, ["stale", "gap", "article", "documentation", "update docs"])) {
    return "documentation-review";
  }
  if (role === "product-manager" || includesAny(lowered, ["idea", "request", "roadmap", "demand", "users asking"])) {
    return "product-demand";
  }
  if (includesAny(lowered, ["error", "issue", "not working", "unable", "failed", "fix", "troubleshoot"])) {
    return "troubleshooting";
  }
  if (includesAny(lowered, ["configure", "setting", "permission", "setup", "enable", "disable"])) {
    return "configuration";
  }
  if (includesAny(lowered, ["recommend", "best", "daily", "regular", "monitor", "keep a check", "should i", "should we", "what all"])) {
    return "operational-recommendation";
  }
  if (includesAny(lowered, ["how do", "how to", "steps", "where do", "create", "download"])) {
    return "how-to";
  }
  return "general";
};

const sourcePrioritiesForIntent = (intent: ProductAnswerPlanRecord["intent"], role: UserRole | null): ProductAnswerPlanRecord["sourcePriorities"] => {
  const priorities: Record<ProductAnswerPlanRecord["intent"], ProductAnswerPlanRecord["sourcePriorities"]> = {
    "how-to": [
      { branchId: "help-articles", reason: "How-to answers should start from official usage documentation.", weight: 1 },
      { branchId: "training-videos", reason: "Training material can clarify workflow sequence.", weight: 0.86 },
      { branchId: "release-notes", reason: "Release notes check whether behavior changed.", weight: 0.7 }
    ],
    "operational-recommendation": [
      { branchId: "help-articles", reason: "Recommendations need official product workflow evidence.", weight: 1 },
      { branchId: "training-videos", reason: "Training often explains daily operating habits and business context.", weight: 0.9 },
      { branchId: "resources-blogs", reason: "Educational resources can support best-practice framing.", weight: 0.76 },
      { branchId: "community-discussions", reason: "Community can reveal common operational pain points, but is lower authority.", weight: 0.45 }
    ],
    "troubleshooting": [
      { branchId: "help-articles", reason: "Troubleshooting should prefer official documented behavior.", weight: 1 },
      { branchId: "community-discussions", reason: "Community can surface common errors and symptoms.", weight: 0.72 },
      { branchId: "release-notes", reason: "Recent changes may explain a new issue.", weight: 0.7 }
    ],
    "configuration": [
      { branchId: "help-articles", reason: "Configuration answers need official setup steps.", weight: 1 },
      { branchId: "api-documentation", reason: "API contracts matter when configuration affects integrations.", weight: 0.68 },
      { branchId: "release-notes", reason: "Release notes verify recent setting or permission changes.", weight: 0.65 }
    ],
    "developer-reference": [
      { branchId: "api-documentation", reason: "Developer answers should start from API contracts.", weight: 1 },
      { branchId: "release-notes", reason: "Release notes verify recent contract changes.", weight: 0.78 },
      { branchId: "help-articles", reason: "Help articles may explain user-facing context.", weight: 0.55 }
    ],
    "documentation-review": [
      { branchId: "release-notes", reason: "Documentation review should compare changed behavior first.", weight: 1 },
      { branchId: "help-articles", reason: "Help articles are the content most likely to require updates.", weight: 0.95 },
      { branchId: "community-discussions", reason: "Community can indicate user confusion and gaps.", weight: 0.58 }
    ],
    "product-demand": [
      { branchId: "product-ideas", reason: "Product demand should start from idea/request signals.", weight: 1 },
      { branchId: "community-discussions", reason: "Community adds pain-point evidence.", weight: 0.82 },
      { branchId: "resources-blogs", reason: "Resources can add market or education context.", weight: 0.42 }
    ],
    "general": [
      { branchId: "help-articles", reason: "General answers should prefer official help evidence.", weight: 1 },
      { branchId: "release-notes", reason: "Release notes verify changes.", weight: 0.65 },
      { branchId: "training-videos", reason: "Training can provide workflow context.", weight: 0.58 }
    ]
  };
  if (role === "developer" && !priorities[intent].some((item) => item.branchId === "api-documentation")) {
    return [{ branchId: "api-documentation", reason: "Developer role requested; API documentation gets elevated.", weight: 0.92 }, ...priorities[intent]];
  }
  return priorities[intent];
};

const scoreLabel = (label: string, terms: string[]) => {
  const lowered = label.toLowerCase();
  return terms.reduce((score, term) => score + (lowered.includes(term) ? 1 : 0), 0);
};

const isNoisyCandidate = (label: string) =>
  /\b(hi everyone|listed below|placeholders|click here|please note|thank you)\b/i.test(label) || label.length > 140;

const unique = <T>(items: T[]) => [...new Set(items)];

export const buildAnswerPlan = (input: {
  query: string;
  product: MaropostProduct | null;
  productId?: ProductId | null;
  role?: UserRole | null;
  features: ProductFeatureCandidateRecord[];
  tasks: ProductTaskCandidateRecord[];
}): ProductAnswerPlanRecord => {
  const role = input.role ?? null;
  const intent = inferIntent(input.query, role);
  const terms = queryTerms(input.query);
  const semantics = analyzeSemanticText(input.query, null);
  const inferredModules = (input.product?.modules ?? [])
    .map((module) => {
      const labelScore = scoreLabel(`${module.label} ${module.description}`, terms);
      const reportingBoost = /report|dashboard|analytics|daily|monitor/i.test(input.query) && /report|analytics/i.test(`${module.id} ${module.label}`) ? 2 : 0;
      const score = labelScore + reportingBoost;
      return {
        id: module.id,
        label: module.label,
        confidence: Number(Math.min(0.95, score / Math.max(terms.length, 1)).toFixed(4)),
        score
      };
    })
    .filter((module) => module.score > 0)
    .sort((left, right) => right.score - left.score || left.label.localeCompare(right.label))
    .slice(0, 4)
    .map(({ score: _score, ...module }) => module);
  const inferredModuleIds = new Set(inferredModules.map((module) => module.id));
  const inferredFeatures = input.features
    .filter((feature) => !isNoisyCandidate(feature.label))
    .map((feature) => {
      const score = scoreLabel(feature.label, terms) + (feature.moduleId && inferredModuleIds.has(feature.moduleId) ? 1.25 : 0);
      return { feature, score };
    })
    .filter(({ feature, score }) => score > 0 && (inferredModuleIds.size === 0 || (feature.moduleId && inferredModuleIds.has(feature.moduleId)) || feature.status === "verified" || score >= 2))
    .sort((left, right) => right.score - left.score || right.feature.confidence - left.feature.confidence)
    .slice(0, 5)
    .map(({ feature, score }) => ({
      id: feature.id,
      label: feature.label,
      moduleId: feature.moduleId,
      status: feature.status,
      confidence: Number(Math.min(0.95, feature.confidence * 0.6 + score / Math.max(terms.length + 2, 1) * 0.4).toFixed(4))
    }));
  const inferredTasks = input.tasks
    .filter((task) => !isNoisyCandidate(task.label))
    .map((task) => {
      const score = scoreLabel(task.label, terms) + (task.moduleId && inferredModuleIds.has(task.moduleId) ? 1.25 : 0) + (task.role && task.role === role ? 0.75 : 0);
      return { task, score };
    })
    .filter(({ task, score }) => score > 0 && (inferredModuleIds.size === 0 || (task.moduleId && inferredModuleIds.has(task.moduleId)) || task.status === "verified" || score >= 2))
    .sort((left, right) => right.score - left.score || right.task.confidence - left.task.confidence)
    .slice(0, 5)
    .map(({ task, score }) => ({
      id: task.id,
      label: task.label,
      moduleId: task.moduleId,
      status: task.status,
      confidence: Number(Math.min(0.95, task.confidence * 0.55 + score / Math.max(terms.length + 2, 1) * 0.45).toFixed(4))
    }));
  const sourcePriorities = sourcePrioritiesForIntent(intent, role);
  const retrievalQueries = unique([
    input.query,
    ...inferredModules.map((module) => `${module.label} ${input.query}`),
    ...inferredTasks.slice(0, 2).map((task) => task.label),
    ...semantics.topics.map((topic) => `${topic} ${input.query}`)
  ]).slice(0, 6);
  const confidence = Number(
    Math.min(
      0.95,
      0.35 +
        (intent !== "general" ? 0.18 : 0) +
        Math.min(inferredModules.length, 2) * 0.12 +
        Math.min(inferredFeatures.length + inferredTasks.length, 3) * 0.07 +
        (role ? 0.06 : 0)
    ).toFixed(4)
  );

  return {
    query: input.query,
    productId: input.productId ?? null,
    role,
    intent,
    confidence,
    inferredModules,
    inferredFeatures,
    inferredTasks,
    sourcePriorities,
    retrievalQueries,
    synthesisMode:
      intent === "operational-recommendation"
        ? "cross-source-recommendation"
        : role || inferredTasks.length > 0
          ? "role-aware-guidance"
          : "cited-retrieval",
    warnings: [
      ...(inferredModules.length === 0 ? ["No module could be confidently inferred from the current product ontology."] : []),
      ...(inferredFeatures.length === 0 && inferredTasks.length === 0 ? ["No feature/task candidate matched strongly enough yet; answer should lean on cited chunks."] : []),
      "This plan routes retrieval and synthesis; it is not itself a final governed answer."
    ],
    generatedAt: new Date().toISOString()
  };
};
