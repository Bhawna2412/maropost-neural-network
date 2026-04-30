import { createHash } from "node:crypto";
import type { KnowledgeChunkRecord } from "../../../packages/core/src/index.ts";
import { GEMINI_EMBEDDING_DIMENSIONS, isGeminiAvailable } from "./gemini.ts";

/**
 * When GEMINI_API_KEY is set the active provider/model/dimensions are Gemini-based.
 * When it is absent (local dev without a key) we fall back to the local 128-dim hash
 * embeddings so the rest of the pipeline degrades gracefully rather than crashing.
 */
export const EMBEDDING_PROVIDER = process.env.EMBEDDING_PROVIDER ?? (isGeminiAvailable() ? "gemini" : "local");
export const EMBEDDING_MODEL =
  process.env.EMBEDDING_MODEL ??
  (isGeminiAvailable()
    ? (process.env.GEMINI_EMBEDDING_MODEL ?? "text-embedding-004")
    : "local-hash-128-v1");

/** Local fallback is 128-dim; Gemini is 768-dim. */
export const LOCAL_EMBEDDING_DIMENSIONS = 128;
export const EMBEDDING_DIMENSIONS = isGeminiAvailable() ? GEMINI_EMBEDDING_DIMENSIONS : LOCAL_EMBEDDING_DIMENSIONS;

// ---------------------------------------------------------------------------
// Local hash-based fallback (used when GEMINI_API_KEY is not set)
// ---------------------------------------------------------------------------

const tokenize = (text: string) =>
  text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .map((term) => term.trim())
    .filter((term) => term.length >= 2);

const hashIndex = (term: string, dimensions: number) => {
  const hash = createHash("sha256").update(term).digest();
  return hash.readUInt32BE(0) % dimensions;
};

export const buildLocalTextEmbedding = (text: string): number[] => {
  const dims = LOCAL_EMBEDDING_DIMENSIONS;
  const vector = Array.from({ length: dims }, () => 0);
  for (const term of tokenize(text)) {
    vector[hashIndex(term, dims)] += 1;
  }
  const magnitude = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0)) || 1;
  return vector.map((value) => Number((value / magnitude).toFixed(6)));
};

export const buildLocalEmbedding = (chunk: KnowledgeChunkRecord): number[] =>
  buildLocalTextEmbedding(`${chunk.title}\n${chunk.content}\n${chunk.ontologyPath.join(" ")}`);

// ---------------------------------------------------------------------------
// Shared utilities
// ---------------------------------------------------------------------------

export const embeddingContentHash = (chunk: KnowledgeChunkRecord) =>
  createHash("sha256")
    .update(JSON.stringify({ title: chunk.title, content: chunk.content, ontologyPath: chunk.ontologyPath }))
    .digest("hex");

export const embeddingRecordId = (chunkId: string) =>
  `embedding-${createHash("sha256").update(`${chunkId}:${EMBEDDING_PROVIDER}:${EMBEDDING_MODEL}`).digest("hex").slice(0, 24)}`;
