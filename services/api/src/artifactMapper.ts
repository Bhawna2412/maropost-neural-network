import { products } from "../../../packages/core/src/index.ts";
import type {
  ArtifactMappingResult,
  ArtifactMappingRun,
  BranchId,
  MaropostProduct,
  ProductId,
  SourceArtifactRecord
} from "../../../packages/core/src/index.ts";

const productAliases: Record<ProductId, string[]> = {
  "commerce-cloud": ["commerce cloud", "commerce-cloud"],
  "marketing-cloud": ["marketing cloud", "marketing-cloud"],
  "merchandising-cloud": ["merchandising cloud", "merchandising-cloud"],
  "service-cloud": ["service cloud", "service-cloud"],
  "neto-by-maropost": ["neto by maropost", "neto", "nito", "neto-by-maropost"],
  "retail-express": ["retail express", "retail-express", "retail express by maropost"],
  "da-vinci-ai": ["da vinci ai", "davinci", "da-vinci-ai"],
  inboxaware: ["inboxaware", "inbox aware"],
  jetsend: ["jetsend", "jet send"],
  "retail-cloud": ["retail cloud", "retail-cloud"],
  "category-x": ["category x", "unassigned repository", "product releases", "reported posts"]
};

const moduleAliases: Record<string, string[]> = {
  catalog: ["catalog", "product", "products", "variant", "variants", "category", "categories"],
  orders: ["order", "orders", "fulfillment", "return", "returns"],
  promotions: ["promotion", "promotions", "discount", "coupon", "coupons"],
  campaigns: ["campaign", "campaigns", "journey", "journeys", "email", "sms"],
  segments: ["segment", "segments", "contact", "contacts", "list", "lists", "audience"],
  analytics: ["analytics", "report", "reports", "reporting", "dashboard"],
  search: ["search", "facet", "facets", "synonym", "ranking"],
  recommendations: ["recommendation", "recommendations"],
  rules: ["rule", "rules", "boost", "boosts", "pin", "pins"],
  cases: ["case", "cases", "queue", "queues", "assignment"],
  conversations: ["conversation", "conversations", "message", "messages", "participant"],
  knowledge: ["knowledge", "article", "articles"],
  inventory: ["inventory", "stock", "warehouse", "warehouses", "supplier", "transfer"],
  shipping: ["shipping", "carrier", "label", "labels", "shipment", "fulfillment"],
  "sales-channels": ["sales channel", "sales channels", "marketplace", "storefront"],
  pos: ["pos", "register", "sale", "sales", "refund", "layby", "payment", "payments"],
  reporting: ["report", "reports", "reporting"]
};

const urlProductOverrides: Record<string, ProductId> = {
  "/categories/da-vinci-ai": "da-vinci-ai",
  "/categories/inboxaware": "inboxaware",
  "/kb/inboxaware": "inboxaware",
  "/categories/jetsend": "jetsend",
  "/kb/jetsend": "jetsend",
  "/categories/retail-cloud": "retail-cloud",
  "/kb/help-articles": "retail-express",
  "/kb/marketing-cloud": "marketing-cloud",
  "/kb/marketing-cloud-releases": "marketing-cloud",
  "/kb/commerce-cloud": "commerce-cloud",
  "/kb/merchandising-cloud": "merchandising-cloud",
  "/kb/service-cloud": "service-cloud",
  "/kb/neto-by-maropost": "neto-by-maropost",
  "/kb/neto-releases": "neto-by-maropost",
  "/categories/neto-discussions": "neto-by-maropost",
  "/categories/neto-ideas": "neto-by-maropost",
  "/kb/retail-express": "retail-express",
  "/kb/retail-express-releases": "retail-express"
};

const branchOverrides: Record<string, BranchId | null> = {
  "/categories/da-vinci-ai": "help-articles",
  "/categories/inboxaware": "help-articles",
  "/kb/inboxaware": "help-articles",
  "/categories/jetsend": "help-articles",
  "/kb/jetsend": "help-articles",
  "/categories/retail-cloud": "help-articles",
  "/kb/help-articles": "help-articles",
  "/kb/marketing-cloud": "help-articles",
  "/kb/marketing-cloud-releases": "release-notes",
  "/kb/commerce-cloud": "help-articles",
  "/kb/merchandising-cloud": "help-articles",
  "/kb/service-cloud": "help-articles",
  "/kb/neto-by-maropost": "help-articles",
  "/kb/neto-releases": "release-notes",
  "/categories/neto-discussions": "community-discussions",
  "/categories/neto-ideas": "product-ideas",
  "/kb/retail-express": "help-articles",
  "/kb/retail-express-releases": "release-notes"
};

const categoryXPaths = new Set([
  "/categories/product-releases",
  "/categories/reported-posts",
  "/categories/resources"
]);

const globalPaths = new Set([
  "/categories/ideas",
  "/categories/news-announcements"
]);

interface BreadcrumbItem {
  name?: unknown;
  url?: unknown;
}

const normalize = (value: string) => value.toLowerCase().replace(/[_/:-]+/g, " ").replace(/\s+/g, " ").trim();

const artifactText = (artifact: SourceArtifactRecord) =>
  normalize(`${artifact.title} ${artifact.sourceUrl} ${JSON.stringify(artifact.raw)}`);

const rawObject = (artifact: SourceArtifactRecord) =>
  artifact.raw && typeof artifact.raw === "object" ? (artifact.raw as Record<string, unknown>) : {};

const breadcrumbsFor = (artifact: SourceArtifactRecord) => {
  const raw = rawObject(artifact);
  const breadcrumbs = Array.isArray(raw.breadcrumbs) ? raw.breadcrumbs : [];
  return breadcrumbs
    .filter((item): item is BreadcrumbItem => item !== null && typeof item === "object")
    .map((item) => ({
      name: typeof item.name === "string" ? item.name : "",
      url: typeof item.url === "string" ? item.url : ""
    }))
    .filter((item) => item.name || item.url);
};

const countMatches = (text: string, aliases: string[]) =>
  aliases.reduce((score, alias) => {
    const normalizedAlias = normalize(alias);
    if (!text.includes(normalizedAlias)) {
      return score;
    }
    return score + (normalizedAlias.includes(" ") ? 3 : 1);
  }, 0);

const productScore = (text: string) =>
  products
    .map((product) => ({
      product,
      score: countMatches(text, productAliases[product.id])
    }))
    .sort((left, right) => right.score - left.score);

const moduleScore = (text: string, product: MaropostProduct) =>
  product.modules
    .map((module) => ({
      module,
      score: countMatches(text, moduleAliases[module.id] ?? [module.label, module.id])
    }))
    .sort((left, right) => right.score - left.score);

const findProductFromText = (text: string) => {
  if (text.includes("retail cloud")) {
    return { product: null, invalidSlug: "retail-cloud" };
  }

  const [bestProduct, secondProduct] = productScore(text);
  if (!bestProduct || bestProduct.score < 2) {
    return { product: null, invalidSlug: null };
  }
  return {
    product: bestProduct.product,
    score: bestProduct.score,
    margin: bestProduct.score - (secondProduct?.score ?? 0),
    invalidSlug: null
  };
};

const findBranch = (text: string, artifact: SourceArtifactRecord): BranchId | null => {
  if (text.includes("release note") || text.includes("releases")) {
    return "release-notes";
  }
  if (
    artifact.sourceFamily === "api-docs" ||
    text.includes("developer documentation") ||
    text.includes("developer docs") ||
    text.includes("api documentation")
  ) {
    return "api-documentation";
  }
  if (text.includes("training") || text.includes("video")) {
    return "training-videos";
  }
  if (text.includes("idea") || text.includes("ideas")) {
    return "product-ideas";
  }
  if (text.includes("discussion") || text.includes("question")) {
    return "community-discussions";
  }
  if (text.includes("resource") || text.includes("blog")) {
    return "resources-blogs";
  }
  if (text.includes("knowledge base") || text.includes("kb home") || artifact.sourceUrl.includes("/kb/")) {
    return "help-articles";
  }
  return artifact.artifactType === "article" || artifact.artifactType === "knowledge-base" ? "help-articles" : null;
};

const folderPath = (
  breadcrumbs: ReturnType<typeof breadcrumbsFor>,
  product: MaropostProduct,
  branchId: BranchId | null,
  artifactTitle: string
) =>
  breadcrumbs
    .map((breadcrumb) => breadcrumb.name)
    .filter((name) => {
      const normalizedName = normalize(name);
      const normalizedTitle = normalize(artifactTitle);
      return (
        normalizedName !== "home" &&
        normalizedName !== normalizedTitle &&
        !productAliases[product.id].some((alias) => normalizedName.includes(normalize(alias))) &&
        !(branchId && normalize(name).includes(normalize(branchId.replaceAll("-", " "))))
      );
    });

const result = (
  artifact: SourceArtifactRecord,
  partial: Omit<ArtifactMappingResult, "artifactId">
): ArtifactMappingResult => ({
  artifactId: artifact.id,
  ...partial
});

const classifyOne = (artifact: SourceArtifactRecord): ArtifactMappingResult => {
  const text = artifactText(artifact);
  const breadcrumbs = breadcrumbsFor(artifact);
  const breadcrumbText = normalize(breadcrumbs.map((item) => `${item.name} ${item.url}`).join(" "));
  const sourcePath = new URL(artifact.sourceUrl).pathname;

  if (artifact.sourceUrl.includes("/kb/article-archive")) {
    return result(artifact, {
      productId: null,
      moduleId: null,
      branchId: null,
      mappingScope: "ignored",
      mappingStatus: "ignored",
      mappingConfidence: 1,
      ontologyPath: [],
      rationale: "Ignored by explicit article archive exception."
    });
  }

  if (artifact.sourceUrl.includes("/kb/contact-us") || normalize(artifact.title) === "contact us") {
    return result(artifact, {
      productId: null,
      moduleId: null,
      branchId: null,
      mappingScope: "global",
      mappingStatus: "mapped",
      mappingConfidence: 0.7,
      ontologyPath: ["Maropost", "Global Evidence", artifact.title],
      rationale: "Mapped to Maropost global evidence by contact/support exception."
    });
  }

  if (categoryXPaths.has(sourcePath)) {
    return result(artifact, {
      productId: "category-x",
      moduleId: "unassigned-repository",
      branchId: null,
      mappingScope: "product",
      mappingStatus: "needs-review",
      mappingConfidence: 0.6,
      ontologyPath: ["Maropost", "Category X", artifact.title],
      rationale: "Mapped to admin-only Category X staging shell for deprecated or repurposed hub links."
    });
  }

  if (globalPaths.has(sourcePath)) {
    return result(artifact, {
      productId: null,
      moduleId: null,
      branchId: sourcePath.includes("ideas") ? "product-ideas" : null,
      mappingScope: "global",
      mappingStatus: "mapped",
      mappingConfidence: 0.7,
      ontologyPath: ["Maropost", sourcePath.includes("ideas") ? "Idea Portal Hub" : "Global News", artifact.title],
      rationale: "Mapped to Maropost root shell as global company-level content."
    });
  }

  const overrideProductId = urlProductOverrides[sourcePath];
  if (overrideProductId) {
    const product = products.find((item) => item.id === overrideProductId);
    const branchId = branchOverrides[sourcePath] ?? findBranch(breadcrumbText || text, artifact);
    if (product) {
      const [bestModule] = moduleScore(text, product);
      const moduleId = bestModule && bestModule.score >= 2 ? bestModule.module.id : null;
      return result(artifact, {
        productId: product.id,
        moduleId,
        branchId,
        mappingScope: "product",
        mappingStatus: "mapped",
        mappingConfidence: product.shellType === "core" ? 0.8 : 0.75,
        ontologyPath: ["Maropost", product.label, ...(branchId ? [branchId] : []), artifact.title],
        rationale: `Mapped by managed URL override to ${product.label} ${product.shellType} shell.`
      });
    }
  }

  if (sourcePath === "/categories/neto") {
    return result(artifact, {
      productId: "neto-by-maropost",
      moduleId: null,
      branchId: "help-articles",
      mappingScope: "product",
      mappingStatus: "needs-review",
      mappingConfidence: 0.5,
      ontologyPath: ["Maropost", "Neto by Maropost", "Review Queue", artifact.title],
      rationale: "Exact /categories/neto slug preserved for review; expected Neto by Maropost canonical hub."
    });
  }

  const productMatch = findProductFromText(breadcrumbText || text);
  if (productMatch.invalidSlug) {
    return result(artifact, {
      productId: productMatch.invalidSlug === "retail-cloud" ? "retail-cloud" : null,
      moduleId: null,
      branchId: productMatch.invalidSlug === "retail-cloud" ? "help-articles" : null,
      mappingScope: "review",
      mappingStatus: "needs-review",
      mappingConfidence: 0.5,
      ontologyPath:
        productMatch.invalidSlug === "retail-cloud"
          ? ["Maropost", "Retail Cloud", "Review Queue", artifact.title]
          : ["Maropost", "Review Queue", artifact.title],
      rationale: `Legacy or ambiguous slug routed to review queue: ${productMatch.invalidSlug}.`
    });
  }

  if (!productMatch.product) {
    return result(artifact, {
      productId: null,
      moduleId: null,
      branchId: null,
      mappingScope: "review",
      mappingStatus: "needs-review",
      mappingConfidence: null,
      ontologyPath: ["Maropost", "Knowledge Quality Review Queue", artifact.title],
      rationale: breadcrumbs.length === 0 ? "No breadcrumb metadata available." : "Breadcrumb did not match a verified product."
    });
  }

  const branchId = findBranch(breadcrumbText || text, artifact);
  const [bestModule] = moduleScore(text, productMatch.product);
  const moduleId = bestModule && bestModule.score >= 2 ? bestModule.module.id : null;
  const folders = folderPath(breadcrumbs, productMatch.product, branchId, artifact.title);
  const ontologyPath = [
    "Maropost",
    productMatch.product.label,
    ...(branchId ? [branchId] : []),
    ...folders,
    artifact.title
  ];
  const hasBreadcrumbProduct = breadcrumbs.some((breadcrumb) =>
    productAliases[productMatch.product.id].some((alias) => normalize(`${breadcrumb.name} ${breadcrumb.url}`).includes(normalize(alias)))
  );
  const confidence = hasBreadcrumbProduct ? 0.7 : Math.min(0.65, 0.45 + (productMatch.score ?? 0) * 0.05);

  return result(artifact, {
    productId: productMatch.product.id,
    moduleId,
    branchId,
    mappingScope: "product",
    mappingStatus: hasBreadcrumbProduct ? "mapped" : "needs-review",
    mappingConfidence: Number(confidence.toFixed(4)),
    ontologyPath,
    rationale: hasBreadcrumbProduct
      ? "Mapped by breadcrumb-first product and branch logic."
      : "Mapped by URL/title alias without breadcrumb; requires review."
  });
};

export const classifyArtifacts = (artifacts: SourceArtifactRecord[]): ArtifactMappingRun => {
  const results = artifacts.map(classifyOne);

  return {
    total: results.length,
    mapped: results.filter((item) => item.mappingStatus === "mapped").length,
    needsReview: results.filter((item) => item.mappingStatus === "needs-review").length,
    unmapped: results.filter((item) => item.mappingStatus === "unmapped").length,
    ignored: results.filter((item) => item.mappingStatus === "ignored").length,
    results
  };
};
