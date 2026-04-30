import type { BranchId, EvidenceTier, ProductAnswerRecord, ProductId, SearchResultRecord, UserRole } from "../../../packages/core/src/index.ts";
import { SEMANTIC_PROCESSOR_VERSION } from "./semanticProcessor.ts";
import { generateAnswer as geminiGenerateAnswer, isGeminiAvailable } from "./gemini.ts";

const tierForBranch = (branchId: BranchId | null): EvidenceTier => {
  switch (branchId) {
    case "help-articles":
    case "api-documentation":
    case "training-videos":
      return "tier-1";
    case "release-notes":
      return "tier-2";
    case "community-discussions":
    case "product-ideas":
    case "resources-blogs":
    default:
      return "tier-4";
  }
};

const tierWeight = (tier: EvidenceTier) => {
  switch (tier) {
    case "tier-1":
      return 0.92;
    case "tier-2":
      return 0.86;
    case "tier-3":
      return 0.76;
    case "tier-5":
      return 0.7;
    case "tier-4":
    default:
      return 0.52;
  }
};

const sentenceScore = (sentence: string, terms: string[]) => {
  const lowered = sentence.toLowerCase();
  return terms.filter((term) => lowered.includes(term)).length;
};

const extractQuote = (result: SearchResultRecord, terms: string[]) => {
  const text = result.chunk.content.replace(/\s+/g, " ").trim();
  const sentences = text
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
  const best = sentences.sort((left, right) => sentenceScore(right, terms) - sentenceScore(left, terms))[0] ?? text;
  return best.length > 360 ? `${best.slice(0, 357).trim()}...` : best;
};

const unique = <T>(items: T[]) => [...new Set(items)];

export const buildCitedAnswer = async (
  query: string,
  results: SearchResultRecord[],
  filters: { productId?: ProductId | null; branchId?: BranchId | null; role?: UserRole | null } = {},
  retrievalConfig: {
    embeddingStatus: ProductAnswerRecord["retrieval"]["embeddingStatus"];
    embeddingProvider: string | null;
    embeddingModel: string | null;
  } = { embeddingStatus: "not-configured", embeddingProvider: null, embeddingModel: null }
): Promise<ProductAnswerRecord> => {
  const terms = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .map((term) => term.trim())
    .filter((term) => term.length >= 2)
    .slice(0, 12);
  const topResults = results.slice(0, 5);
  const generatedAt = new Date().toISOString();

  if (topResults.length === 0) {
    return {
      query,
      productId: filters.productId ?? null,
      branchId: filters.branchId ?? null,
      role: filters.role ?? null,
      answerStatus: "no-evidence",
      answer: "No sufficiently relevant evidence was found in the current indexed knowledge substrate.",
      confidence: 0,
      uncertainty: ["No cited answer was generated because retrieval returned no evidence candidates."],
      citations: [],
      evidenceSummary: { citationCount: 0, strongestTier: null, sourceBranches: [], products: [] },
      retrieval: {
        mode: retrievalConfig.embeddingStatus === "available" ? "hybrid-semantic-embedding-v1" : "hybrid-semantic-v1",
        semanticProcessorVersion: SEMANTIC_PROCESSOR_VERSION,
        embeddingStatus: retrievalConfig.embeddingStatus,
        embeddingProvider: retrievalConfig.embeddingProvider,
        embeddingModel: retrievalConfig.embeddingModel,
        candidateCount: 0
      },
      generatedAt
    };
  }

  const highestScore = Math.max(...topResults.map((result) => result.score), 1);
  const citations = topResults.map((result, index) => {
    const evidenceTier = tierForBranch(result.chunk.branchId);
    const searchConfidence = Math.min(result.score / highestScore, 1);
    const semanticConfidence = result.semantic?.confidence ?? 0.5;
    const confidence = Number((searchConfidence * 0.45 + semanticConfidence * 0.25 + tierWeight(evidenceTier) * 0.3).toFixed(4));
    return {
      id: `citation-${index + 1}`,
      chunkId: result.chunk.id,
      artifactId: result.chunk.artifactId,
      title: result.chunk.title,
      sourceUrl: result.chunk.sourceUrl,
      productId: result.chunk.productId,
      branchId: result.chunk.branchId,
      moduleId: result.chunk.moduleId,
      evidenceId: result.chunk.evidenceId,
      evidenceTier,
      confidence,
      quote: extractQuote(result, terms),
      ontologyPath: result.chunk.ontologyPath,
      ontologySpine: result.chunk.ontologySpine
    };
  });

  const sourceBranches = unique(citations.map((citation) => citation.branchId).filter((branchId): branchId is BranchId => Boolean(branchId)));
  const products = unique(citations.map((citation) => citation.productId).filter((productId): productId is ProductId => Boolean(productId)));
  const strongestTier = citations
    .map((citation) => citation.evidenceTier)
    .sort((left, right) => tierWeight(right) - tierWeight(left))[0] ?? null;
  const averageConfidence = citations.reduce((sum, citation) => sum + citation.confidence, 0) / citations.length;
  const hasAuthoritative = citations.some((citation) => ["tier-1", "tier-2"].includes(citation.evidenceTier));
  const hasOnlySignals = citations.every((citation) => citation.evidenceTier === "tier-4");
  const hasReleaseAndHelp = sourceBranches.includes("release-notes") && sourceBranches.includes("help-articles");
  const answerStatus: ProductAnswerRecord["answerStatus"] =
    averageConfidence < 0.45 || hasOnlySignals ? "low-confidence" : hasReleaseAndHelp ? "conflict" : "answered";
  const uncertainty = [
    ...(hasOnlySignals ? ["The current evidence is mostly community, ideas, resources, or other signal sources, not authoritative product proof."] : []),
    ...(!hasAuthoritative ? ["No tier-1 or tier-2 source was present in the top evidence set."] : []),
    ...(hasReleaseAndHelp ? ["Release-note and help-article evidence both appeared; content may need freshness review before publishing a definitive answer."] : []),
    retrievalConfig.embeddingStatus === "available"
      ? "Embedding records are available and used as a retrieval booster; cited answers still require text or semantic evidence matches."
      : "Embedding/vector retrieval is not configured yet; this answer uses hybrid keyword and semantic-record ranking."
  ];

  // Build context block with numbered citation anchors for Gemini
  const contextBlock = citations
    .map((citation, index) => {
      const num = index + 1;
      const path = citation.ontologyPath?.join(" › ") ?? "";
      const snippet = citation.quote ?? "";
      return `[${num}] ${citation.title}\nSource: ${citation.sourceUrl ?? ""}\nPath: ${path}\nContent: ${snippet}`;
    })
    .join("\n\n");

  const roleNote = filters.role ? ` Address the answer to a ${filters.role}.` : "";
  const productNote = filters.productId ? ` Context: Maropost ${filters.productId}.` : "";
  const confidenceNote =
    answerStatus === "low-confidence"
      ? " Note: evidence confidence is limited — be appropriately hedged."
      : answerStatus === "conflict"
        ? " Note: release-note and help-article evidence are both present — flag any discrepancy."
        : "";

  const systemPrompt =
    `You are the Maropost Product Knowledge Operating System. Your job is to synthesise a precise, evidence-backed answer to the following question using only the numbered source excerpts provided.${productNote}${roleNote}${confidenceNote}

Rules:
- Cite sources inline using [N] notation immediately after the claim they support.
- Do not fabricate information not present in the sources.
- Be concise and direct — aim for 2–5 sentences unless the topic demands more.
- Do not repeat the question back.

Question: ${query}`;

  let answer: string;
  try {
    if (isGeminiAvailable() && contextBlock.length > 0) {
      answer = await geminiGenerateAnswer(systemPrompt, contextBlock);
    } else {
      // Graceful fallback: template string
      const leadCitationIds = citations.slice(0, 3).map((citation) => `[${citation.id}]`).join(", ");
      answer =
        answerStatus === "low-confidence"
          ? `The current evidence suggests a possible answer, but confidence is limited. The strongest retrieved sources are ${leadCitationIds}.`
          : `The strongest available evidence supports the answer from ${leadCitationIds}. Review the cited excerpts and ontology paths before treating this as governed truth.`;
    }
  } catch (err) {
    console.warn("[buildCitedAnswer] Gemini synthesis failed, using template fallback:", err);
    const leadCitationIds = citations.slice(0, 3).map((citation) => `[${citation.id}]`).join(", ");
    answer =
      answerStatus === "low-confidence"
        ? `The current evidence suggests a possible answer, but confidence is limited. The strongest retrieved sources are ${leadCitationIds}.`
        : `The strongest available evidence supports the answer from ${leadCitationIds}. Review the cited excerpts and ontology paths before treating this as governed truth.`;
  }

  return {
    query,
    productId: filters.productId ?? null,
    branchId: filters.branchId ?? null,
    role: filters.role ?? null,
    answerStatus,
    answer,
    confidence: Number(averageConfidence.toFixed(4)),
    uncertainty,
    citations,
    evidenceSummary: {
      citationCount: citations.length,
      strongestTier,
      sourceBranches,
      products
    },
    retrieval: {
      mode: retrievalConfig.embeddingStatus === "available" ? "hybrid-semantic-embedding-v1" : "hybrid-semantic-v1",
      semanticProcessorVersion: SEMANTIC_PROCESSOR_VERSION,
      embeddingStatus: retrievalConfig.embeddingStatus,
      embeddingProvider: retrievalConfig.embeddingProvider,
      embeddingModel: retrievalConfig.embeddingModel,
      candidateCount: results.length
    },
    generatedAt
  };
};
