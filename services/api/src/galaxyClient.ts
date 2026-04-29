import { createHash } from "node:crypto";
import { apiEndpointRegistry, products } from "../../../packages/core/src/index.ts";
import type { BranchId, ConnectorConfigRecord, OntologySpine, ProductId, SourceArtifactRecord, SourceFamily } from "../../../packages/core/src/index.ts";

interface GalaxyListResponse {
  data?: unknown[];
  results?: unknown[];
  items?: unknown[];
  [key: string]: unknown;
}

interface BreadcrumbRecord {
  name: string;
  url: string;
  recordID?: number | string;
}

interface NavigationNode {
  name?: unknown;
  url?: unknown;
  parentID?: unknown;
  recordID?: unknown;
  knowledgeBaseID?: unknown;
  recordType?: unknown;
  children?: unknown;
}

interface KnowledgeBaseNavigation {
  knowledgeBaseID: number | string;
  rootCategoryID: number | string | null;
  rootBreadcrumb: BreadcrumbRecord;
  nodesByKey: Map<string, NavigationNode>;
}

const listFromResponse = (payload: GalaxyListResponse | unknown[]): unknown[] => {
  if (Array.isArray(payload)) {
    return payload;
  }
  return payload.data ?? payload.results ?? payload.items ?? [];
};

const objectRecord = (record: unknown): Record<string, unknown> | null =>
  record && typeof record === "object" ? (record as Record<string, unknown>) : null;

const titleFromRecord = (record: unknown, fallback: string) => {
  const candidate = objectRecord(record);
  if (!candidate) {
    return fallback;
  }
  return String(candidate.name ?? candidate.title ?? candidate.label ?? candidate.urlCode ?? candidate.id ?? fallback);
};

const urlFromRecord = (baseUrl: string, path: string, record: unknown, fallback: string) => {
  const candidate = objectRecord(record);
  if (!candidate) {
    return `${baseUrl}${path}`;
  }
  const directUrl = candidate.url ?? candidate.canonicalUrl ?? candidate.canonical_url;
  if (typeof directUrl === "string" && directUrl.startsWith("http")) {
    return directUrl;
  }
  return `${baseUrl}${path}#${encodeURIComponent(String(candidate.id ?? candidate.urlCode ?? fallback))}`;
};

const artifactId = (connectorId: string, artifactType: string, sourceUrl: string) =>
  `${connectorId}-${artifactType}-${createHash("sha256").update(sourceUrl).digest("hex").slice(0, 24)}`;

const contentHash = (artifact: { title: string; sourceUrl: string; artifactType: string; raw: unknown }) =>
  createHash("sha256")
    .update(JSON.stringify({ title: artifact.title, sourceUrl: artifact.sourceUrl, artifactType: artifact.artifactType, raw: artifact.raw }))
    .digest("hex");

const initialSpine = (artifact: {
  id: string;
  title: string;
  sourceUrl: string;
  productId: ProductId | null;
  branchId: BranchId | null;
  moduleId: null;
  ontologyPath: string[];
}): OntologySpine => ({
  root: "Maropost",
  product: artifact.productId
    ? { id: artifact.productId, label: products.find((product) => product.id === artifact.productId)?.label ?? artifact.productId }
    : null,
  branch: artifact.branchId ? { id: artifact.branchId, label: artifact.branchId } : null,
  module: null,
  feature: null,
  task: null,
  folder: { path: [] },
  article: { id: artifact.id, title: artifact.title, url: artifact.sourceUrl },
  section: null,
  chunk: null,
  evidence: null,
  path: artifact.ontologyPath.length > 0 ? artifact.ontologyPath : ["Maropost", artifact.title]
});

const idValue = (value: unknown): number | string | null =>
  typeof value === "number" || typeof value === "string" ? value : null;

const nodeKey = (recordType: string, recordID: number | string) => `${recordType}:${String(recordID)}`;

const flattenNavigation = (records: unknown[]): NavigationNode[] => {
  const flattened: NavigationNode[] = [];
  const visit = (record: unknown) => {
    const node = objectRecord(record) as NavigationNode | null;
    if (!node) {
      return;
    }
    flattened.push(node);
    if (Array.isArray(node.children)) {
      node.children.forEach(visit);
    }
  };
  records.forEach(visit);
  return flattened;
};

const withoutNestedChildren = (record: Record<string, unknown>) => ({
  ...record,
  children: Array.isArray(record.children)
    ? record.children
        .map((child) => objectRecord(child))
        .filter((child): child is Record<string, unknown> => child !== null)
        .map((child) => ({
          categoryID: child.categoryID ?? child.id,
          name: child.name ?? child.title,
          url: child.url,
          parentCategoryID: child.parentCategoryID
        }))
    : []
});

const flattenCategoryRecords = (records: unknown[]) => {
  const flattened: Record<string, unknown>[] = [];
  const seen = new Set<string>();

  const visit = (record: unknown) => {
    const category = objectRecord(record);
    if (!category) {
      return;
    }

    const categoryID = idValue(category.categoryID ?? category.id);
    const url = typeof category.url === "string" ? category.url : null;
    const key = url ?? (categoryID === null ? JSON.stringify(category) : String(categoryID));
    if (!seen.has(key)) {
      seen.add(key);
      flattened.push(withoutNestedChildren(category));
    }

    if (Array.isArray(category.children)) {
      category.children.forEach(visit);
    }
  };

  records.forEach(visit);
  return flattened;
};

const breadcrumbsFromRecord = (record: Record<string, unknown>) =>
  Array.isArray(record.breadcrumbs)
    ? record.breadcrumbs
        .map((item) => objectRecord(item))
        .filter((item): item is Record<string, unknown> => item !== null)
        .map((item) => ({
          name: String(item.name ?? ""),
          url: String(item.url ?? ""),
          recordID: idValue(item.recordID) ?? undefined
        }))
        .filter((item) => item.name || item.url)
    : [];

const sourceFamilyBranchId = (sourceFamily: SourceFamily): BranchId | null => {
  switch (sourceFamily) {
    case "community":
      return "community-discussions";
    case "product-ideas":
      return "product-ideas";
    case "resources-blogs":
      return "resources-blogs";
    case "training-video":
      return "training-videos";
    case "api-docs":
      return "api-documentation";
    case "release-notes":
      return "release-notes";
    case "galaxy-help":
    default:
      return null;
  }
};

const recordSearchText = (record: unknown) => {
  const candidate = objectRecord(record);
  if (!candidate) {
    return "";
  }
  const breadcrumbText = breadcrumbsFromRecord(candidate).map((breadcrumb) => `${breadcrumb.name} ${breadcrumb.url}`).join(" ");
  return [
    candidate.name,
    candidate.title,
    candidate.url,
    candidate.urlCode,
    candidate.description,
    candidate.recordType,
    candidate.type,
    candidate.categoryName,
    candidate.categoryUrl,
    breadcrumbText
  ]
    .filter((item) => typeof item === "string")
    .join(" ")
    .toLowerCase();
};

const matchesSourceFamily = (record: unknown, sourceFamily: SourceFamily) => {
  if (sourceFamily === "galaxy-help") {
    return true;
  }
  const text = recordSearchText(record);
  switch (sourceFamily) {
    case "release-notes":
      return /\b(release|releases|release notes|changelog|change log|version|versions)\b/.test(text) || /\/kb\/[^/\s]+-releases\b/.test(text);
    case "community":
      return /\b(discussion|discussions|question|forum|community)\b/.test(text) && !/\b(idea|ideas)\b/.test(text);
    case "product-ideas":
      return /\b(idea|ideas|feature request|enhancement|request)\b/.test(text);
    case "resources-blogs":
      return /\b(resource|resources|blog|blogs|guide|best practice|webinar)\b/.test(text);
    case "training-video":
      return /\b(training|video|videos|tutorial|tutorials|course|lesson)\b/.test(text);
    default:
      return true;
  }
};

const artifactBranchForSource = (sourceFamily: SourceFamily, record: unknown, fallback: BranchId | null) =>
  sourceFamilyBranchId(sourceFamily) ?? fallback ?? null;

export class GalaxyClient {
  constructor(private readonly token = process.env.GALAXY_BEARER_TOKEN) {}

  async discover(config: ConnectorConfigRecord): Promise<SourceArtifactRecord[]> {
    if (!this.token) {
      throw new Error("GALAXY_BEARER_TOKEN is required before live Galaxy ingestion can run.");
    }
    if (config.sourceFamily === "api-docs") {
      return this.discoverApiDocs(config);
    }

    const targets =
      config.sourceFamily === "galaxy-help" || config.sourceFamily === "release-notes"
        ? [
            { path: "/categories", type: "category" as const },
            { path: "/knowledge-bases", type: "knowledge-base" as const },
            { path: "/articles", type: "article" as const }
          ]
        : [{ path: "/categories", type: "category" as const }];
    const discoveredAt = new Date().toISOString();
    const artifacts: SourceArtifactRecord[] = [];
    const targetRecords = new Map<string, unknown[]>();

    for (const target of targets) {
      const payload = await this.fetchJson<GalaxyListResponse | unknown[]>(config.baseUrl, target.path);
      const records = listFromResponse(payload);
      const discoveredRecords =
        target.type === "category"
          ? flattenCategoryRecords(records).filter((record) => matchesSourceFamily(record, config.sourceFamily))
          : config.sourceFamily === "release-notes"
            ? records.filter((record) => matchesSourceFamily(record, config.sourceFamily))
            : records;
      targetRecords.set(target.path, discoveredRecords);
    }

    const knowledgeBaseNavigations =
      config.sourceFamily === "galaxy-help" || config.sourceFamily === "release-notes"
        ? await this.fetchKnowledgeBaseNavigations(config.baseUrl, targetRecords.get("/knowledge-bases") ?? [])
        : new Map<string, KnowledgeBaseNavigation>();
    const categoryRecords = targetRecords.get("/categories") ?? [];
    const categoryBreadcrumbs = this.buildCategoryBreadcrumbs(categoryRecords);
    const discussionRecords = await this.fetchCategoryDiscussions(config.baseUrl, categoryRecords);
    targetRecords.set("/discussions", discussionRecords);

    for (const target of [...targets, { path: "/discussions", type: "discussion" as const }]) {
      const records = targetRecords.get(target.path) ?? [];
      for (const [index, record] of records.entries()) {
        const detailedRecord =
          target.type === "article"
            ? await this.fetchArticleDetail(config.baseUrl, record)
            : target.type === "discussion"
              ? await this.fetchDiscussionDetail(config.baseUrl, record)
              : record;
        const enrichedRecord = this.enrichRecordWithBreadcrumbs(target.type, detailedRecord, {
          categoryBreadcrumbs,
          knowledgeBaseNavigations
        });
        if (!matchesSourceFamily(enrichedRecord, config.sourceFamily)) {
          continue;
        }
        const title = titleFromRecord(enrichedRecord, `${config.label} ${target.type} ${index + 1}`);
        const sourceUrl = urlFromRecord(config.baseUrl, target.path, enrichedRecord, `${target.type}-${index + 1}`);
        const hash = contentHash({ title, sourceUrl, artifactType: target.type, raw: enrichedRecord });
        const id = artifactId(config.id, target.type, sourceUrl);
        const ontologyPath = ["Maropost", title];
        const branchId = artifactBranchForSource(config.sourceFamily, enrichedRecord, null);
        artifacts.push({
          id,
          connectorId: config.id,
          sourceFamily: config.sourceFamily,
          productId: null,
          moduleId: null,
          branchId,
          mappingScope: "review",
          mappingStatus: "unmapped",
          mappingConfidence: null,
          mappingRationale: null,
          ontologyPath,
          sourceUrl,
          title,
          artifactType: target.type,
          raw: enrichedRecord,
          contentHash: hash,
          artifactVersion: 1,
          contentChangedAt: discoveredAt,
          ontologySpine: initialSpine({ id, title, sourceUrl, productId: null, branchId, moduleId: null, ontologyPath }),
          discoveredAt,
          lastFetchedAt: discoveredAt
        });
      }
    }

    return artifacts;
  }

  private discoverApiDocs(config: ConnectorConfigRecord): SourceArtifactRecord[] {
    const discoveredAt = new Date().toISOString();
    const productIds = config.productIds.length > 0 ? config.productIds : products.map((product) => product.id);
    return productIds.flatMap((productId) => {
      const product = products.find((item) => item.id === productId);
      return apiEndpointRegistry.map((endpoint) => {
        const canonicalUrl = `${config.baseUrl.replace(/\/$/, "")}${endpoint.path}`;
        const sourceUrl = `${canonicalUrl}#product=${encodeURIComponent(productId)}`;
        const title = `${product?.label ?? productId} ${endpoint.method} ${endpoint.path}`;
        const id = artifactId(config.id, "api-response", sourceUrl);
        const ontologyPath = ["Maropost", product?.label ?? productId, "API Documentation", endpoint.group, title];
        const raw = {
          ...endpoint,
          name: title,
          url: sourceUrl,
          canonicalUrl,
          productId,
          productLabel: product?.label ?? productId,
          apiScope: "product-scoped-copy-of-global-api-contract",
          body: [
            `${endpoint.method} ${endpoint.path}`,
            `Product scope: ${product?.label ?? productId}`,
            `Group: ${endpoint.group}`,
            `Purpose: ${endpoint.purpose}`,
            `Authentication: ${endpoint.auth}`,
            `Owner: ${endpoint.owner}`,
            "This endpoint record is a product-scoped evidence copy of the Vanilla API v2 source contract used by Maropost Neural Network for ingestion, governance, and developer intelligence."
          ].join("\n\n")
        };
        const hash = contentHash({ title, sourceUrl, artifactType: "api-response", raw });
        return {
          id,
          connectorId: config.id,
          sourceFamily: config.sourceFamily,
          productId,
          moduleId: null,
          branchId: "api-documentation",
          mappingScope: "product",
          mappingStatus: "unmapped",
          mappingConfidence: null,
          mappingRationale: null,
          ontologyPath,
          sourceUrl,
          title,
          artifactType: "api-response",
          raw,
          contentHash: hash,
          artifactVersion: 1,
          contentChangedAt: discoveredAt,
          ontologySpine: initialSpine({ id, title, sourceUrl, productId, branchId: "api-documentation", moduleId: null, ontologyPath }),
          discoveredAt,
          lastFetchedAt: discoveredAt
        };
      });
    });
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
    const candidate = objectRecord(record);
    if (!candidate) {
      return record;
    }
    const articleID = candidate.articleID ?? candidate.id;
    if (typeof articleID !== "number" && typeof articleID !== "string") {
      return record;
    }

    try {
      return await this.fetchJson<unknown>(baseUrl, `/articles/${articleID}`);
    } catch {
      return record;
    }
  }

  private async fetchDiscussionDetail(baseUrl: string, record: unknown) {
    const candidate = objectRecord(record);
    if (!candidate) {
      return record;
    }
    const discussionID = candidate.discussionID ?? candidate.id;
    if (typeof discussionID !== "number" && typeof discussionID !== "string") {
      return record;
    }

    try {
      const detail = await this.fetchJson<unknown>(baseUrl, `/discussions/${discussionID}`);
      return {
        ...candidate,
        ...(objectRecord(detail) ?? {}),
        discussionDetailEnrichment: {
          strategy: "discussion-detail",
          discussionID,
          enrichedAt: new Date().toISOString()
        }
      };
    } catch {
      return record;
    }
  }

  private async fetchKnowledgeBaseNavigations(baseUrl: string, knowledgeBases: unknown[]) {
    const navigations = new Map<string, KnowledgeBaseNavigation>();

    for (const record of knowledgeBases) {
      const knowledgeBase = objectRecord(record);
      if (!knowledgeBase) {
        continue;
      }
      const knowledgeBaseID = idValue(knowledgeBase.knowledgeBaseID ?? knowledgeBase.id);
      if (knowledgeBaseID === null) {
        continue;
      }

      const rootCategoryID = idValue(knowledgeBase.rootCategoryID);
      const rootBreadcrumb = {
        name: String(knowledgeBase.name ?? knowledgeBase.label ?? `Knowledge Base ${knowledgeBaseID}`),
        url: typeof knowledgeBase.url === "string" ? knowledgeBase.url : `${baseUrl.replace(/\/$/, "")}/knowledge-bases/${knowledgeBaseID}`,
        recordID: rootCategoryID ?? knowledgeBaseID
      };

      const navigationRecords = await this.fetchNavigationRecords(baseUrl, knowledgeBaseID);
      const nodesByKey = new Map<string, NavigationNode>();
      for (const node of navigationRecords) {
        const recordID = idValue(node.recordID);
        const recordType = typeof node.recordType === "string" ? node.recordType : null;
        if (recordID !== null && recordType) {
          nodesByKey.set(nodeKey(recordType, recordID), node);
        }
      }

      navigations.set(String(knowledgeBaseID), {
        knowledgeBaseID,
        rootCategoryID,
        rootBreadcrumb,
        nodesByKey
      });
    }

    return navigations;
  }

  private async fetchNavigationRecords(baseUrl: string, knowledgeBaseID: number | string) {
    for (const endpoint of ["navigation-flat", "navigation-tree"] as const) {
      try {
        const payload = await this.fetchJson<GalaxyListResponse | unknown[]>(
          baseUrl,
          `/knowledge-bases/${knowledgeBaseID}/${endpoint}`
        );
        const records = listFromResponse(payload);
        const flattened = flattenNavigation(records);
        if (flattened.length > 0) {
          return flattened;
        }
      } catch {
        // Some knowledge bases may not expose both navigation shapes; try the next one.
      }
    }
    return [];
  }

  private async fetchCategoryDiscussions(baseUrl: string, categories: unknown[]) {
    const discussionRecords: Record<string, unknown>[] = [];
    const seen = new Set<string>();

    for (const record of categories) {
      const category = objectRecord(record);
      if (!category) {
        continue;
      }
      const categoryID = idValue(category.categoryID ?? category.id);
      const discussionCount = Number(category.countAllDiscussions ?? category.countDiscussions ?? 0);
      if (categoryID === null || !Number.isFinite(discussionCount) || discussionCount <= 0) {
        continue;
      }

      try {
        const payload = await this.fetchJson<GalaxyListResponse | unknown[]>(baseUrl, `/discussions?categoryID=${categoryID}`);
        for (const discussion of listFromResponse(payload)) {
          const discussionRecord = objectRecord(discussion);
          if (!discussionRecord) {
            continue;
          }
          const discussionID = idValue(discussionRecord.discussionID ?? discussionRecord.id);
          const url = typeof discussionRecord.url === "string" ? discussionRecord.url : null;
          const key = url ?? (discussionID === null ? JSON.stringify(discussionRecord) : String(discussionID));
          if (seen.has(key)) {
            continue;
          }
          seen.add(key);
          discussionRecords.push({
            ...discussionRecord,
            categoryID,
            categoryName: category.name,
            categoryUrl: category.url,
            breadcrumbs: [
              ...breadcrumbsFromRecord(category),
              {
                name: String(discussionRecord.name ?? discussionRecord.title ?? discussionID ?? "Discussion"),
                url: typeof discussionRecord.url === "string" ? discussionRecord.url : "",
                recordID: discussionID ?? undefined
              }
            ].filter((breadcrumb, index, list) => {
              if (!breadcrumb.name && !breadcrumb.url) {
                return false;
              }
              return index === 0 || breadcrumb.name !== list[index - 1]?.name || breadcrumb.url !== list[index - 1]?.url;
            }),
            discussionEnrichment: {
              strategy: "category-discussions",
              categoryID,
              enrichedAt: new Date().toISOString()
            }
          });
        }
      } catch {
        // Keep ingestion resilient if a category forbids discussion access.
      }
    }

    return discussionRecords;
  }

  private buildCategoryBreadcrumbs(categories: unknown[]) {
    const categoryRecords = categories
      .map((record) => objectRecord(record))
      .filter((record): record is Record<string, unknown> => record !== null);
    const byId = new Map<string, Record<string, unknown>>();

    for (const category of categoryRecords) {
      const categoryID = idValue(category.categoryID ?? category.id);
      if (categoryID !== null) {
        byId.set(String(categoryID), category);
      }
    }

    const buildForCategory = (category: Record<string, unknown>, seen = new Set<string>()): BreadcrumbRecord[] => {
      const directBreadcrumbs = breadcrumbsFromRecord(category);
      if (directBreadcrumbs.length > 1) {
        return directBreadcrumbs;
      }

      const categoryID = idValue(category.categoryID ?? category.id);
      const parentCategoryID = idValue(category.parentCategoryID);
      const current = {
        name: String(category.name ?? category.title ?? category.urlcode ?? categoryID ?? "Category"),
        url: typeof category.url === "string" ? category.url : "",
        recordID: categoryID ?? undefined
      };

      if (parentCategoryID === null || seen.has(String(parentCategoryID))) {
        return [{ name: "Home", url: "https://galaxy.maropost.com/" }, current];
      }

      const parent = byId.get(String(parentCategoryID));
      if (!parent) {
        return [{ name: "Home", url: "https://galaxy.maropost.com/" }, current];
      }

      seen.add(String(categoryID));
      return [...buildForCategory(parent, seen), current];
    };

    return new Map(
      categoryRecords
        .map((category) => {
          const categoryID = idValue(category.categoryID ?? category.id);
          return categoryID === null ? null : ([String(categoryID), buildForCategory(category)] as const);
        })
        .filter((item): item is readonly [string, BreadcrumbRecord[]] => item !== null)
    );
  }

  private enrichRecordWithBreadcrumbs(
    artifactType: SourceArtifactRecord["artifactType"],
    record: unknown,
    context: {
      categoryBreadcrumbs: Map<string, BreadcrumbRecord[]>;
      knowledgeBaseNavigations: Map<string, KnowledgeBaseNavigation>;
    }
  ) {
    const candidate = objectRecord(record);
    if (!candidate) {
      return record;
    }

    const existingBreadcrumbs = breadcrumbsFromRecord(candidate);
    const enrichedBreadcrumbs =
      artifactType === "article"
        ? this.breadcrumbsForArticle(candidate, context.knowledgeBaseNavigations) ?? existingBreadcrumbs
        : artifactType === "knowledge-base"
          ? this.breadcrumbsForKnowledgeBase(candidate, context.knowledgeBaseNavigations) ?? existingBreadcrumbs
          : artifactType === "category"
            ? this.breadcrumbsForCategory(candidate, context.categoryBreadcrumbs) ?? existingBreadcrumbs
            : existingBreadcrumbs;

    if (enrichedBreadcrumbs.length === 0) {
      return candidate;
    }

    return {
      ...candidate,
      breadcrumbs: enrichedBreadcrumbs,
      breadcrumbEnrichment: {
        strategy:
          artifactType === "article"
            ? "knowledge-base-navigation"
            : artifactType === "knowledge-base"
              ? "knowledge-base-root"
              : artifactType === "category"
                ? "category-parent-chain"
                : "existing",
        enrichedAt: new Date().toISOString()
      }
    };
  }

  private breadcrumbsForArticle(
    article: Record<string, unknown>,
    navigations: Map<string, KnowledgeBaseNavigation>
  ): BreadcrumbRecord[] | null {
    const knowledgeBaseID = idValue(article.knowledgeBaseID);
    const articleID = idValue(article.articleID ?? article.id);
    if (knowledgeBaseID === null || articleID === null) {
      return null;
    }

    const navigation = navigations.get(String(knowledgeBaseID));
    const articleNode = navigation?.nodesByKey.get(nodeKey("article", articleID));
    if (!navigation || !articleNode) {
      return null;
    }

    return [...this.breadcrumbPathForNode(articleNode, navigation), this.breadcrumbFromNode(articleNode)];
  }

  private breadcrumbsForKnowledgeBase(
    knowledgeBase: Record<string, unknown>,
    navigations: Map<string, KnowledgeBaseNavigation>
  ): BreadcrumbRecord[] | null {
    const knowledgeBaseID = idValue(knowledgeBase.knowledgeBaseID ?? knowledgeBase.id);
    if (knowledgeBaseID === null) {
      return null;
    }

    const navigation = navigations.get(String(knowledgeBaseID));
    if (!navigation) {
      return null;
    }

    const rootNode =
      navigation.rootCategoryID === null
        ? null
        : navigation.nodesByKey.get(nodeKey("knowledgeCategory", navigation.rootCategoryID));
    return [{ name: "Home", url: "https://galaxy.maropost.com/" }, rootNode ? this.breadcrumbFromNode(rootNode) : navigation.rootBreadcrumb];
  }

  private breadcrumbsForCategory(
    category: Record<string, unknown>,
    categoryBreadcrumbs: Map<string, BreadcrumbRecord[]>
  ): BreadcrumbRecord[] | null {
    const categoryID = idValue(category.categoryID ?? category.id);
    if (categoryID === null) {
      return null;
    }
    return categoryBreadcrumbs.get(String(categoryID)) ?? null;
  }

  private breadcrumbPathForNode(node: NavigationNode, navigation: KnowledgeBaseNavigation): BreadcrumbRecord[] {
    const parentID = idValue(node.parentID);
    if (parentID === null || String(parentID) === "-1") {
      return [{ name: "Home", url: "https://galaxy.maropost.com/" }, navigation.rootBreadcrumb];
    }

    const parentNode = navigation.nodesByKey.get(nodeKey("knowledgeCategory", parentID));
    if (!parentNode) {
      return [{ name: "Home", url: "https://galaxy.maropost.com/" }, navigation.rootBreadcrumb];
    }

    const parentPath = this.breadcrumbPathForNode(parentNode, navigation);
    const parentBreadcrumb = this.breadcrumbFromNode(parentNode);
    if (parentPath.some((breadcrumb) => breadcrumb.recordID !== undefined && breadcrumb.recordID === parentBreadcrumb.recordID)) {
      return parentPath;
    }
    return [...parentPath, parentBreadcrumb];
  }

  private breadcrumbFromNode(node: NavigationNode): BreadcrumbRecord {
    const recordID = idValue(node.recordID);
    return {
      name: String(node.name ?? recordID ?? "Untitled"),
      url: typeof node.url === "string" ? node.url : "",
      recordID: recordID ?? undefined
    };
  }
}
