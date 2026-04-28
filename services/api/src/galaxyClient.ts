import { createHash } from "node:crypto";
import type { ConnectorConfigRecord, SourceArtifactRecord } from "../../../packages/core/src/index.ts";

interface GalaxyListResponse {
  data?: unknown[];
  results?: unknown[];
  items?: unknown[];
  [key: string]: unknown;
}

const listFromResponse = (payload: GalaxyListResponse | unknown[]): unknown[] => {
  if (Array.isArray(payload)) {
    return payload;
  }
  return payload.data ?? payload.results ?? payload.items ?? [];
};

const titleFromRecord = (record: unknown, fallback: string) => {
  if (!record || typeof record !== "object") {
    return fallback;
  }
  const candidate = record as Record<string, unknown>;
  return String(candidate.name ?? candidate.title ?? candidate.label ?? candidate.urlCode ?? candidate.id ?? fallback);
};

const urlFromRecord = (baseUrl: string, path: string, record: unknown, fallback: string) => {
  if (!record || typeof record !== "object") {
    return `${baseUrl}${path}`;
  }
  const candidate = record as Record<string, unknown>;
  const directUrl = candidate.url ?? candidate.canonicalUrl ?? candidate.canonical_url;
  if (typeof directUrl === "string" && directUrl.startsWith("http")) {
    return directUrl;
  }
  return `${baseUrl}${path}#${encodeURIComponent(String(candidate.id ?? candidate.urlCode ?? fallback))}`;
};

const artifactId = (connectorId: string, artifactType: string, sourceUrl: string) =>
  `${connectorId}-${artifactType}-${createHash("sha256").update(sourceUrl).digest("hex").slice(0, 24)}`;

export class GalaxyClient {
  constructor(private readonly token = process.env.GALAXY_BEARER_TOKEN) {}

  async discover(config: ConnectorConfigRecord): Promise<SourceArtifactRecord[]> {
    if (!this.token) {
      throw new Error("GALAXY_BEARER_TOKEN is required before live Galaxy ingestion can run.");
    }

    const targets = [
      { path: "/categories", type: "category" as const },
      { path: "/knowledge-bases", type: "knowledge-base" as const },
      { path: "/articles", type: "article" as const }
    ];
    const discoveredAt = new Date().toISOString();
    const artifacts: SourceArtifactRecord[] = [];

    for (const target of targets) {
      const payload = await this.fetchJson<GalaxyListResponse | unknown[]>(config.baseUrl, target.path);
      const records = listFromResponse(payload);
      for (const [index, record] of records.entries()) {
        const enrichedRecord = target.type === "article" ? await this.fetchArticleDetail(config.baseUrl, record) : record;
        const title = titleFromRecord(enrichedRecord, `${config.label} ${target.type} ${index + 1}`);
        const sourceUrl = urlFromRecord(config.baseUrl, target.path, enrichedRecord, `${target.type}-${index + 1}`);
        artifacts.push({
          id: artifactId(config.id, target.type, sourceUrl),
          connectorId: config.id,
          sourceFamily: config.sourceFamily,
          productId: null,
          moduleId: null,
          branchId: null,
          mappingScope: "review",
          mappingStatus: "unmapped",
          mappingConfidence: null,
          mappingRationale: null,
          ontologyPath: [],
          sourceUrl,
          title,
          artifactType: target.type,
          raw: enrichedRecord,
          discoveredAt,
          lastFetchedAt: discoveredAt
        });
      }
    }

    return artifacts;
  }

  private async fetchJson<T>(baseUrl: string, path: string): Promise<T> {
    const response = await fetch(`${baseUrl.replace(/\/$/, "")}${path}`, {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${this.token}`
      }
    });

    if (!response.ok) {
      throw new Error(`Galaxy ${path} returned ${response.status} ${response.statusText}`);
    }

    return (await response.json()) as T;
  }

  private async fetchArticleDetail(baseUrl: string, record: unknown) {
    if (!record || typeof record !== "object") {
      return record;
    }
    const articleID = (record as Record<string, unknown>).articleID ?? (record as Record<string, unknown>).id;
    if (typeof articleID !== "number" && typeof articleID !== "string") {
      return record;
    }

    try {
      return await this.fetchJson<unknown>(baseUrl, `/articles/${articleID}`);
    } catch {
      return record;
    }
  }
}
