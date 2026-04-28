import { createHash } from "node:crypto";
import type { KnowledgeChunkRecord, SourceArtifactRecord } from "../../../packages/core/src/index.ts";

const MAX_CHARS = 1600;
const MIN_CHARS = 180;

const htmlToText = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;/g, "'")
    .replace(/\s+\n/g, "\n")
    .replace(/\n\s+/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const rawObject = (artifact: SourceArtifactRecord) =>
  artifact.raw && typeof artifact.raw === "object" ? (artifact.raw as Record<string, unknown>) : {};

const textForArtifact = (artifact: SourceArtifactRecord) => {
  const raw = rawObject(artifact);
  const body = typeof raw.body === "string" ? htmlToText(raw.body) : "";
  const description = typeof raw.description === "string" ? htmlToText(raw.description) : "";
  const excerpt = typeof raw.excerpt === "string" ? htmlToText(raw.excerpt) : "";
  return [body, description, excerpt].find((value) => value.length >= MIN_CHARS) ?? [body, description, excerpt, artifact.title].join("\n\n");
};

const chunkText = (text: string) => {
  const paragraphs = text
    .split(/\n{2,}|\n(?=[A-Z][A-Za-z0-9 ,&'()/-]{4,80}$)/)
    .map((part) => part.trim())
    .filter(Boolean);
  const chunks: string[] = [];
  let current = "";

  for (const paragraph of paragraphs) {
    if (!current) {
      current = paragraph;
      continue;
    }
    if (`${current}\n\n${paragraph}`.length > MAX_CHARS) {
      chunks.push(current);
      current = paragraph;
    } else {
      current = `${current}\n\n${paragraph}`;
    }
  }

  if (current) {
    chunks.push(current);
  }

  return chunks.flatMap((chunk) => {
    if (chunk.length <= MAX_CHARS * 1.25) {
      return [chunk];
    }
    const pieces: string[] = [];
    for (let start = 0; start < chunk.length; start += MAX_CHARS) {
      pieces.push(chunk.slice(start, start + MAX_CHARS).trim());
    }
    return pieces.filter(Boolean);
  });
};

const chunkId = (artifactId: string, index: number, content: string) =>
  `chunk-${createHash("sha256").update(`${artifactId}:${index}:${content}`).digest("hex").slice(0, 24)}`;

export const buildChunksForArtifact = (artifact: SourceArtifactRecord): KnowledgeChunkRecord[] => {
  if (
    (artifact.artifactType !== "article" && artifact.artifactType !== "discussion" && artifact.artifactType !== "api-response") ||
    artifact.mappingStatus !== "mapped" ||
    (artifact.mappingScope !== "product" && artifact.mappingScope !== "global")
  ) {
    return [];
  }

  const text = textForArtifact(artifact);
  if (text.length < MIN_CHARS) {
    return [];
  }

  const parts = chunkText(text);
  return parts.map((content, index) => {
    const id = chunkId(artifact.id, index, content);
    const ontologySpine = {
      ...artifact.ontologySpine,
      section: { id: `${id}-section`, title: index === 0 ? artifact.title : `${artifact.title} (${index + 1})` },
      chunk: { id, index, title: index === 0 ? artifact.title : `${artifact.title} (${index + 1})` },
      evidence: { id: `evidence-${id}` }
    };
    return {
      id,
      artifactId: artifact.id,
      productId: artifact.productId,
      moduleId: artifact.moduleId,
      branchId: artifact.branchId,
      chunkIndex: index,
      title: index === 0 ? artifact.title : `${artifact.title} (${index + 1})`,
      content,
      tokenEstimate: Math.ceil(content.length / 4),
      evidenceId: `evidence-${id}`,
      sourceUrl: artifact.sourceUrl,
      ontologyPath: artifact.ontologyPath,
      ontologySpine,
      createdAt: new Date().toISOString()
    };
  });
};
