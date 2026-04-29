import { createHash } from "node:crypto";
import type { KnowledgeChunkRecord } from "../../../packages/core/src/index.ts";

export const EMBEDDING_PROVIDER = process.env.EMBEDDING_PROVIDER ?? "local";
export const EMBEDDING_MODEL = process.env.EMBEDDING_MODEL ?? "local-hash-128-v1";
export const EMBEDDING_DIMENSIONS = 128;

const tokenize = (text: string) =>
  text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .map((term) => term.trim())
    .filter((term) => term.length >= 2);

const hashIndex = (term: string) => {
  const hash = createHash("sha256").update(term).digest();
  return hash.readUInt32BE(0) % EMBEDDING_DIMENSIONS;
};

export const embeddingContentHash = (chunk: KnowledgeChunkRecord) =>
  createHash("sha256")
    .update(JSON.stringify({ title: chunk.title, content: chunk.content, ontologyPath: chunk.ontologyPath }))
    .digest("hex");

export const buildLocalTextEmbedding = (text: string) => {
  const vector = Array.from({ length: EMBEDDING_DIMENSIONS }, () => 0);
  for (const term of tokenize(text)) {
    vector[hashIndex(term)] += 1;
  }
  const magnitude = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0)) || 1;
  return vector.map((value) => Number((value / magnitude).toFixed(6)));
};

export const buildLocalEmbedding = (chunk: KnowledgeChunkRecord) =>
  buildLocalTextEmbedding(`${chunk.title}\n${chunk.content}\n${chunk.ontologyPath.join(" ")}`);

export const embeddingRecordId = (chunkId: string) =>
  `embedding-${createHash("sha256").update(`${chunkId}:${EMBEDDING_PROVIDER}:${EMBEDDING_MODEL}`).digest("hex").slice(0, 24)}`;
