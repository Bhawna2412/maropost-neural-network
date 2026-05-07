import type {
  ApiEndpointRegistryEntry,
  BranchId,
  EvidenceTier,
  KnowledgeQualitySignal,
  ManagedConfigRecord,
  MaropostProduct,
  ProductBranch,
  ConnectorConfigRecord,
  SourceFamily,
  UatEvidenceRecord
} from "./types";

const branchPurposes: Record<
  BranchId,
  { label: string; sourceFamily: SourceFamily; evidenceTier: EvidenceTier; purpose: string; pattern: string }
> = {
  "help-articles": {
    label: "Help Articles",
    sourceFamily: "galaxy-help",
    evidenceTier: "tier-1",
    purpose: "How users do things.",
    pattern: "/kb/{product-slug}"
  },
  "release-notes": {
    label: "Release Notes",
    sourceFamily: "release-notes",
    evidenceTier: "tier-2",
    purpose: "What changed.",
    pattern: "Discovered from product hub"
  },
  "api-documentation": {
    label: "API Documentation",
    sourceFamily: "api-docs",
    evidenceTier: "tier-1",
    purpose: "Technical contract and integration behavior.",
    pattern: "Discovered from product hub"
  },
  "resources-blogs": {
    label: "Resources & Blogs",
    sourceFamily: "resources-blogs",
    evidenceTier: "tier-4",
    purpose: "Education and thought leadership.",
    pattern: "/categories/{product-slug}-resources"
  },
  "community-discussions": {
    label: "Community Discussions",
    sourceFamily: "community",
    evidenceTier: "tier-4",
    purpose: "Confusion, pain points, and common misunderstandings.",
    pattern: "/categories/{product-slug}-discussions"
  },
  "product-ideas": {
    label: "Product Ideas",
    sourceFamily: "product-ideas",
    evidenceTier: "tier-4",
    purpose: "Demand and future signal.",
    pattern: "/categories/{product-slug}-ideas"
  },
  "training-videos": {
    label: "Training Videos",
    sourceFamily: "training-video",
    evidenceTier: "tier-1",
    purpose: "Guided learning and workflow demonstration.",
    pattern: "/categories/{product-slug}-training"
  }
};

const branchTemplate = (slug: string): ProductBranch[] =>
  (Object.keys(branchPurposes) as BranchId[]).map((id, index) => {
    const branch = branchPurposes[id];
    const discoveredCount = id === "help-articles" ? 18 + index : id === "release-notes" ? 4 : index + 2;
    return {
      id,
      label: branch.label,
      sourceFamily: branch.sourceFamily,
      evidenceTier: branch.evidenceTier,
      purpose: branch.purpose,
      hubUrlPattern: branch.pattern.replace("{product-slug}", slug),
      configured: id === "help-articles" || id === "resources-blogs" || id === "training-videos",
      discoveredCount,
      health: id === "api-documentation" || id === "release-notes" ? "warning" : "healthy"
    };
  });

export const galaxyRoot = "https://galaxy.maropost.com/";

export const products: MaropostProduct[] = [
  {
    id: "commerce-cloud",
    label: "Commerce Cloud",
    galaxyHubUrl: "https://galaxy.maropost.com/categories/commerce-cloud",
    description: "Commerce operations, storefront, orders, promotions, fulfillment, and catalog knowledge.",
    status: "seeded",
    shellType: "core",
    visibilityStatus: "active",
    branches: branchTemplate("commerce-cloud"),
    modules: [
      { id: "catalog", label: "Catalog", description: "Products, variants, categories, and merchandising data.", featureCount: 8, taskCount: 21, evidenceCount: 47, openSignals: 3 },
      { id: "orders", label: "Orders", description: "Order lifecycle, fulfillment, returns, and exceptions.", featureCount: 11, taskCount: 26, evidenceCount: 64, openSignals: 5 },
      { id: "promotions", label: "Promotions", description: "Discounts, rules, coupons, and campaign mechanics.", featureCount: 6, taskCount: 14, evidenceCount: 29, openSignals: 2 }
    ]
  },
  {
    id: "marketing-cloud",
    label: "Marketing Cloud",
    galaxyHubUrl: "https://galaxy.maropost.com/categories/marketing-cloud",
    description: "Campaigns, journeys, segments, messages, analytics, and marketing automation.",
    status: "seeded",
    shellType: "core",
    visibilityStatus: "active",
    branches: branchTemplate("marketing-cloud"),
    modules: [
      { id: "campaigns", label: "Campaigns", description: "Email, SMS, journeys, sending rules, and approvals.", featureCount: 12, taskCount: 33, evidenceCount: 72, openSignals: 4 },
      { id: "segments", label: "Segments", description: "Audience filters, profiles, lists, and targeting logic.", featureCount: 9, taskCount: 19, evidenceCount: 38, openSignals: 3 },
      { id: "analytics", label: "Analytics", description: "Reporting, dashboards, attribution, and performance metrics.", featureCount: 7, taskCount: 13, evidenceCount: 26, openSignals: 4 }
    ]
  },
  {
    id: "merchandising-cloud",
    label: "Merchandising Cloud",
    galaxyHubUrl: "https://galaxy.maropost.com/categories/merchandising-cloud",
    description: "Search, merchandising rules, recommendations, product discovery, and optimization.",
    status: "seeded",
    shellType: "core",
    visibilityStatus: "active",
    branches: branchTemplate("merchandising-cloud"),
    modules: [
      { id: "search", label: "Search", description: "Search relevance, facets, synonyms, and ranking rules.", featureCount: 8, taskCount: 16, evidenceCount: 34, openSignals: 2 },
      { id: "recommendations", label: "Recommendations", description: "Recommendation strategy, placement, and tuning.", featureCount: 5, taskCount: 10, evidenceCount: 19, openSignals: 2 },
      { id: "rules", label: "Rules", description: "Merchandising boosts, pins, exclusions, and campaigns.", featureCount: 9, taskCount: 18, evidenceCount: 37, openSignals: 6 }
    ]
  },
  {
    id: "service-cloud",
    label: "Service Cloud",
    galaxyHubUrl: "https://galaxy.maropost.com/categories/service-cloud",
    description: "Support workflows, cases, conversations, service operations, and customer context.",
    status: "seeded",
    shellType: "core",
    visibilityStatus: "active",
    branches: branchTemplate("service-cloud"),
    modules: [
      { id: "cases", label: "Cases", description: "Case lifecycle, queues, assignment, and resolution workflows.", featureCount: 10, taskCount: 24, evidenceCount: 52, openSignals: 5 },
      { id: "conversations", label: "Conversations", description: "Messages, participants, private notes, and customer context.", featureCount: 7, taskCount: 17, evidenceCount: 31, openSignals: 3 },
      { id: "knowledge", label: "Knowledge", description: "Service knowledge surfaces, related content, and support articles.", featureCount: 6, taskCount: 12, evidenceCount: 28, openSignals: 2 }
    ]
  },
  {
    id: "neto-by-maropost",
    label: "Neto by Maropost",
    galaxyHubUrl: "https://galaxy.maropost.com/categories/neto-by-maropost",
    description: "Neto commerce, inventory, shipping, sales channels, and operational workflows.",
    status: "seeded",
    shellType: "core",
    visibilityStatus: "active",
    branches: branchTemplate("neto-by-maropost"),
    modules: [
      { id: "inventory", label: "Inventory", description: "Stock, warehouses, variants, and inventory synchronization.", featureCount: 13, taskCount: 31, evidenceCount: 68, openSignals: 4 },
      { id: "shipping", label: "Shipping", description: "Carriers, rates, labels, fulfillment, and exceptions.", featureCount: 9, taskCount: 23, evidenceCount: 49, openSignals: 5 },
      { id: "sales-channels", label: "Sales Channels", description: "Marketplace and storefront channel configuration.", featureCount: 8, taskCount: 18, evidenceCount: 41, openSignals: 4 },
      { id: "marketing-add-ons", label: "Marketing Add-ons", description: "Third-party marketing add-ons, reviews, UGC, and related storefront integrations (Add-ons › Marketing).", featureCount: 0, taskCount: 0, evidenceCount: 0, openSignals: 0 }
    ]
  },
  {
    id: "retail-express",
    label: "Retail Express by Maropost",
    galaxyHubUrl: "https://galaxy.maropost.com/categories/retail-express",
    description: "POS, inventory, customers, payments, reporting, registers, and retail operations.",
    status: "seeded",
    shellType: "core",
    visibilityStatus: "active",
    branches: branchTemplate("retail-express"),
    modules: [
      { id: "pos", label: "POS", description: "Register workflows, sales, refunds, layby, payments, and staff operations.", featureCount: 14, taskCount: 38, evidenceCount: 86, openSignals: 8 },
      { id: "inventory", label: "Inventory", description: "Stock control, transfers, adjustments, and supplier workflows.", featureCount: 11, taskCount: 27, evidenceCount: 61, openSignals: 6 },
      { id: "reporting", label: "Reporting", description: "Sales, register, inventory, and operational reporting.", featureCount: 8, taskCount: 15, evidenceCount: 35, openSignals: 5 }
    ]
  },
  {
    id: "da-vinci-ai",
    label: "Da Vinci AI",
    galaxyHubUrl: "https://galaxy.maropost.com/categories/da-vinci-ai",
    description: "Pipeline product shell for Da Vinci AI knowledge captured before public launch.",
    status: "needs-review",
    shellType: "pipeline",
    visibilityStatus: "hidden",
    branches: branchTemplate("da-vinci-ai"),
    modules: [
      { id: "ai-workflows", label: "AI Workflows", description: "Emerging AI product workflows, launch material, and support knowledge.", featureCount: 0, taskCount: 0, evidenceCount: 0, openSignals: 0 }
    ]
  },
  {
    id: "inboxaware",
    label: "InboxAware",
    galaxyHubUrl: "https://galaxy.maropost.com/categories/inboxaware",
    description: "Legacy product shell for InboxAware knowledge maintained separately until consolidation.",
    status: "needs-review",
    shellType: "legacy",
    visibilityStatus: "hidden",
    branches: branchTemplate("inboxaware"),
    modules: [
      { id: "deliverability", label: "Deliverability", description: "Inbox placement, reputation, and deliverability workflows.", featureCount: 0, taskCount: 0, evidenceCount: 0, openSignals: 0 }
    ]
  },
  {
    id: "jetsend",
    label: "JetSend",
    galaxyHubUrl: "https://galaxy.maropost.com/categories/jetsend",
    description: "Legacy product shell for JetSend knowledge maintained separately until consolidation.",
    status: "needs-review",
    shellType: "legacy",
    visibilityStatus: "hidden",
    branches: branchTemplate("jetsend"),
    modules: [
      { id: "messaging", label: "Messaging", description: "JetSend messaging, delivery, and integration knowledge.", featureCount: 0, taskCount: 0, evidenceCount: 0, openSignals: 0 }
    ]
  },
  {
    id: "retail-cloud",
    label: "Retail Cloud",
    galaxyHubUrl: "https://galaxy.maropost.com/categories/retail-cloud",
    description: "Legacy retail product shell tracked separately to avoid data bleed into Retail Express.",
    status: "needs-review",
    shellType: "legacy",
    visibilityStatus: "hidden",
    branches: branchTemplate("retail-cloud"),
    modules: [
      { id: "retail-operations", label: "Retail Operations", description: "Legacy retail cloud operations and knowledge.", featureCount: 0, taskCount: 0, evidenceCount: 0, openSignals: 0 }
    ]
  },
  {
    id: "category-x",
    label: "Category X",
    galaxyHubUrl: "https://galaxy.maropost.com/categories/product-releases",
    description: "Admin-only staging shell for preserved Galaxy links that are not ready to influence user answers.",
    status: "needs-review",
    shellType: "draft",
    visibilityStatus: "admin-only",
    branches: branchTemplate("category-x"),
    modules: [
      { id: "unassigned-repository", label: "Unassigned Repository", description: "Preserved future-use links awaiting product, module, feature, or task assignment.", featureCount: 0, taskCount: 0, evidenceCount: 0, openSignals: 0 }
    ]
  }
];

/** Primary user-facing hubs only — excludes hidden/admin-only shells from default connector scope. */
export const activeProductIds = (): MaropostProduct["id"][] =>
  products.filter((product) => product.visibilityStatus === "active").map((product) => product.id);

export const apiEndpointRegistry: ApiEndpointRegistryEntry[] = [
  { id: "api-categories", method: "GET", path: "/categories", group: "Hierarchy", purpose: "Discover product, branch, and category roots.", auth: "bearer", owner: "hierarchy", lastVerifiedAt: null },
  { id: "api-kb-tree", method: "GET", path: "/knowledge-bases/{id}/navigation-tree", group: "Hierarchy", purpose: "Discover full knowledge-base tree.", auth: "bearer", owner: "hierarchy", lastVerifiedAt: null },
  { id: "api-articles", method: "GET", path: "/articles", group: "Articles", purpose: "Ingest article list and canonical article metadata.", auth: "bearer", owner: "content", lastVerifiedAt: null },
  { id: "api-related", method: "GET", path: "/articles/{id}/articles-related", group: "Articles", purpose: "Capture related article relationships.", auth: "bearer", owner: "content", lastVerifiedAt: null },
  { id: "api-discussions", method: "GET", path: "/discussions/search", group: "Community", purpose: "Capture confusion, pain, and demand signals.", auth: "bearer", owner: "content", lastVerifiedAt: null },
  { id: "api-media-scrape", method: "POST", path: "/media/scrape", group: "Media", purpose: "Capture linked media and page assets.", auth: "bearer", owner: "media", lastVerifiedAt: null },
  { id: "api-search", method: "GET", path: "/search", group: "Discovery", purpose: "Compare Galaxy search behavior to local retrieval.", auth: "bearer", owner: "search", lastVerifiedAt: null },
  { id: "api-audit", method: "GET", path: "/audit-logs", group: "Governance", purpose: "Source governance and operational traceability.", auth: "bearer", owner: "governance", lastVerifiedAt: null }
];

export const managedConfigs: ManagedConfigRecord[] = [
  { id: "cfg-products", area: "product-data", label: "Six-product hierarchy seed", state: "published", version: 1, updatedAt: "2026-04-28", updatedBy: "system" },
  { id: "cfg-branches", area: "source-rules", label: "Universal source branch template", state: "published", version: 1, updatedAt: "2026-04-28", updatedBy: "system" },
  { id: "cfg-design", area: "design-token", label: "Enterprise shell theme tokens", state: "draft", version: 1, updatedAt: "2026-04-28", updatedBy: "admin" },
  { id: "cfg-evidence", area: "evidence-policy", label: "Evidence tiers and source purpose policy", state: "published", version: 1, updatedAt: "2026-04-28", updatedBy: "system" }
];

export const uatEvidence: UatEvidenceRecord[] = [
  {
    id: "uat-retail-layby",
    productId: "retail-express",
    moduleId: "pos",
    feature: "Layby Payments",
    task: "Create layby transaction",
    role: "store-staff",
    uiPath: "POS > Sale > Payment > Layby",
    environment: "uat",
    buildVersion: "pending-capture",
    observedBehavior: "UAT placeholder ready for screenshot, note, or future automation output.",
    expectedBehavior: "Store staff can create layby payment and review receipt evidence.",
    result: "unknown",
    reviewStatus: "unreviewed",
    freshness: "unknown",
    evidenceTier: "tier-5",
    capturedAt: "2026-04-28",
    modality: null
  },
  {
    id: "uat-neto-shipping-label",
    productId: "neto-by-maropost",
    moduleId: "shipping",
    feature: "Shipping Labels",
    task: "Download carrier label",
    role: "admin",
    uiPath: "Orders > Fulfillment > Label",
    environment: "demo",
    buildVersion: "pending-capture",
    observedBehavior: "UAT evidence record seeded for download/file capture.",
    expectedBehavior: "Admin can generate and download a label with traceable evidence.",
    result: "unknown",
    reviewStatus: "unreviewed",
    freshness: "unknown",
    evidenceTier: "tier-5",
    capturedAt: "2026-04-28",
    modality: null
  }
];

export const qualitySignals: KnowledgeQualitySignal[] = [
  { id: "sig-retail-pos-layby", label: "Layby flow needs current behavior proof", productId: "retail-express", moduleId: "pos", type: "missing-coverage-candidate", severity: "high", sourceCount: 2, createdAt: "2026-04-28" },
  { id: "sig-commerce-promotions", label: "Promotion rule docs have weak evidence", productId: "commerce-cloud", moduleId: "promotions", type: "weak-evidence", severity: "medium", sourceCount: 1, createdAt: "2026-04-28" },
  { id: "sig-neto-shipping", label: "Shipping label task is missing UAT evidence", productId: "neto-by-maropost", moduleId: "shipping", type: "missing-coverage-candidate", severity: "medium", sourceCount: 3, createdAt: "2026-04-28" }
];

export const stackedApps = [
  {
    id: "gap-intelligence",
    label: "Gap Intelligence & Content Update",
    purpose: "Advanced gap scoring, conflict analysis, remediation, and update workflows."
  },
  {
    id: "synthetic-uat",
    label: "Synthetic UAT Automation",
    purpose: "Controlled browser journeys that feed product-observation evidence back in."
  },
  {
    id: "ai-support-copilot",
    label: "AI Support Copilot",
    purpose: "Cited assistant workflows powered by governed evidence and truth records."
  },
  {
    id: "launch-readiness",
    label: "Product Launch Readiness",
    purpose: "Readiness scoring from coverage, release notes, UAT evidence, and source health."
  },
  {
    id: "product-insights",
    label: "Product Insights & Demand",
    purpose: "Demand, community pain, ideas, weak coverage, and feature trends."
  },
  {
    id: "developer-intelligence",
    label: "Developer Intelligence",
    purpose: "API behavior search, endpoint drift, examples, and technical evidence views."
  }
] as const;

export const connectorConfigs: ConnectorConfigRecord[] = [
  {
    id: "connector-galaxy-help",
    sourceFamily: "galaxy-help",
    label: "Galaxy Help Articles",
    baseUrl: "https://galaxy.maropost.com/api/v2",
    authType: "bearer",
    state: "enabled",
    enabled: true,
    productIds: activeProductIds(),
    schedule: "manual-first, hourly-later",
    lastRunAt: null,
    lastStatus: "never-run"
  },
  {
    id: "connector-galaxy-community",
    sourceFamily: "community",
    label: "Galaxy Community Discussions",
    baseUrl: "https://galaxy.maropost.com/api/v2",
    authType: "bearer",
    state: "draft",
    enabled: false,
    productIds: activeProductIds(),
    schedule: "manual",
    lastRunAt: null,
    lastStatus: "never-run"
  },
  {
    id: "connector-galaxy-release-notes",
    sourceFamily: "release-notes",
    label: "Galaxy Release Notes",
    baseUrl: "https://galaxy.maropost.com/api/v2",
    authType: "bearer",
    state: "enabled",
    enabled: true,
    productIds: activeProductIds(),
    schedule: "manual-first, daily-later",
    lastRunAt: null,
    lastStatus: "never-run"
  },
  {
    id: "connector-galaxy-product-ideas",
    sourceFamily: "product-ideas",
    label: "Galaxy Product Ideas",
    baseUrl: "https://galaxy.maropost.com/api/v2",
    authType: "bearer",
    state: "draft",
    enabled: false,
    productIds: activeProductIds(),
    schedule: "manual",
    lastRunAt: null,
    lastStatus: "never-run"
  },
  {
    id: "connector-galaxy-resources",
    sourceFamily: "resources-blogs",
    label: "Galaxy Resources & Blogs",
    baseUrl: "https://galaxy.maropost.com/api/v2",
    authType: "bearer",
    state: "draft",
    enabled: false,
    productIds: activeProductIds(),
    schedule: "manual",
    lastRunAt: null,
    lastStatus: "never-run"
  },
  {
    id: "connector-galaxy-training",
    sourceFamily: "training-video",
    label: "Galaxy Training & Videos",
    baseUrl: "https://galaxy.maropost.com/api/v2",
    authType: "bearer",
    state: "draft",
    enabled: false,
    productIds: activeProductIds(),
    schedule: "manual",
    lastRunAt: null,
    lastStatus: "never-run"
  },
  {
    id: "connector-galaxy-api-docs",
    sourceFamily: "api-docs",
    label: "Vanilla API v2 Documentation",
    baseUrl: "https://galaxy.maropost.com/api/v2",
    authType: "bearer",
    state: "enabled",
    enabled: true,
    productIds: activeProductIds(),
    schedule: "manual-first, daily-later",
    lastRunAt: null,
    lastStatus: "never-run"
  }
];
