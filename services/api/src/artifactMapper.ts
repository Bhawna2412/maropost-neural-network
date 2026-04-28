import { products } from "../../../packages/core/src/index.ts";
import type {
  ArtifactMappingResult,
  ArtifactMappingRun,
  MaropostProduct,
  ProductId,
  SourceArtifactRecord
} from "../../../packages/core/src/index.ts";

const productAliases: Record<ProductId, string[]> = {
  "commerce-cloud": ["commerce cloud", "commerce", "commerce-cloud"],
  "marketing-cloud": ["marketing cloud", "marketing", "marketing-cloud"],
  "merchandising-cloud": ["merchandising cloud", "merchandising", "merchandising-cloud"],
  "service-cloud": ["service cloud", "service-cloud"],
  "neto-by-maropost": ["neto by maropost", "neto", "neto-releases", "neto-by-maropost"],
  "retail-express": ["retail express", "retail-express", "retail express by maropost"]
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

const normalize = (value: string) => value.toLowerCase().replace(/[_/]+/g, " ");

const artifactText = (artifact: SourceArtifactRecord) =>
  normalize(`${artifact.title} ${artifact.sourceUrl} ${JSON.stringify(artifact.raw)}`);

const countMatches = (text: string, aliases: string[]) =>
  aliases.reduce((score, alias) => {
    const normalizedAlias = normalize(alias);
    if (!text.includes(normalizedAlias)) {
      return score;
    }
    return score + (normalizedAlias.includes(" ") || normalizedAlias.includes("-") ? 3 : 1);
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

export const classifyArtifacts = (artifacts: SourceArtifactRecord[]): ArtifactMappingRun => {
  const results: ArtifactMappingResult[] = artifacts.map((artifact) => {
    const text = artifactText(artifact);
    const [bestProduct, secondProduct] = productScore(text);
    const productMargin = bestProduct.score - (secondProduct?.score ?? 0);

    if (!bestProduct || bestProduct.score < 2) {
      return {
        artifactId: artifact.id,
        productId: null,
        moduleId: null,
        mappingStatus: "unmapped",
        mappingConfidence: null,
        rationale: "No product alias matched strongly enough."
      };
    }

    const [bestModule] = moduleScore(text, bestProduct.product);
    const confidence = Math.min(0.98, 0.45 + bestProduct.score * 0.08 + Math.max(productMargin, 0) * 0.04);
    const mappingStatus = confidence >= 0.75 && productMargin >= 2 ? "mapped" : "needs-review";
    const moduleId = bestModule && bestModule.score >= 2 ? bestModule.module.id : null;

    return {
      artifactId: artifact.id,
      productId: bestProduct.product.id,
      moduleId,
      mappingStatus,
      mappingConfidence: Number(confidence.toFixed(4)),
      rationale: `${bestProduct.product.label} matched with score ${bestProduct.score}; margin ${productMargin}.`
    };
  });

  return {
    total: results.length,
    mapped: results.filter((result) => result.mappingStatus === "mapped").length,
    needsReview: results.filter((result) => result.mappingStatus === "needs-review").length,
    unmapped: results.filter((result) => result.mappingStatus === "unmapped").length,
    results
  };
};
