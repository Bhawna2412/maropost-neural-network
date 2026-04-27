# Architecture: Maropost Neural Network

**Created:** 2026-04-28
**Sources:** User architecture brief, `/Users/0441mpind/Desktop/maropost-knowledge-universe-blueprint.docx`, and `https://v0-system-architecture-design-sandy-eta.vercel.app/`

## Principal Architecture View

Maropost Neural Network is a Product Knowledge Operating System. It should not be planned as a chatbot with documents attached, and it is not only documentation search. The system is a governed, role-aware, feature-aware, task-aware knowledge pipeline and link-aware knowledge graph that converts fragmented product documentation into evidence-backed, product-aware truth records.

## Ontology Spine

Every component must preserve lineage through:

```text
Maropost -> Product -> Branch -> Module -> Feature -> Task -> Folder -> Article -> Section -> Chunk -> Evidence -> Truth
```

If a record, endpoint, worker, or UI screen cannot connect back to this spine, it should be questioned before implementation.

## Core Thinking Model

The system should reason in this order:

```text
Product -> Branch -> Module -> Feature -> Task -> Article -> Section -> Chunk -> Evidence -> Answer
```

This is intentionally richer than `Product -> Branch -> Article -> Chunk` because users usually ask about tasks and features, not article names.

## Feature Layer

Features sit beneath modules and connect the practical user/product surface to evidence.

```text
Module
└── Feature
    ├── User task
    ├── UI path
    ├── Help article
    ├── Release note
    ├── API endpoint
    ├── Training video
    └── Known gaps
```

Example:

```text
Retail Express
└── POS
    └── Layby Payments
        ├── How to add layby payment
        ├── Related POS article
        ├── Related payment configuration
        ├── Release note changes
        └── Training video
```

## Task And User Journey Layer

Tasks represent what users are trying to accomplish. A task record should support:

- Goal.
- User role.
- Starting point.
- UI navigation path.
- Steps.
- Expected result.
- Permissions.
- Common errors.
- Related articles.
- Evidence.

## Role Awareness

The same feature needs different answers for different users. The app must understand at least these roles:

- Merchant.
- Store staff.
- Admin.
- Developer.
- Support agent.
- Technical writer.
- Product manager.
- Customer success.
- Future customer.

Role examples:

- Developer asks: prioritize API docs and technical contracts.
- Store staff asks: prioritize POS steps and operational workflow.
- Technical writer asks: prioritize article gaps, stale content, and source coverage.
- Admin asks: prioritize configuration, permissions, connectors, and governance.

## Source Purpose

The system must understand why each source exists:

| Source | Purpose |
|--------|---------|
| Help Articles | How users do things. |
| Release Notes | What changed. |
| API Documentation | Technical contract and integration behavior. |
| Training Videos | Guided learning and workflow demonstration. |
| Community Discussions | Confusion, pain points, and common misunderstandings. |
| Product Ideas | Demand and future signal. |
| Resources & Blogs | Education and thought leadership. |
| UAT/Screenshots | Product behavior proof. |

## Confidence Logic

Confidence is evidence composition, not a generic score.

| Confidence State | Rule |
|------------------|------|
| High confidence | Help article, release note, and UAT evidence agree. |
| Medium confidence | Help article evidence only. |
| Low confidence | Community only, idea only, or stale source. |
| Conflict | Release note says behavior changed but KB still says old behavior. |

## App Behavior Principles

1. Prefer structured evidence over generic text.
2. Never answer without source traceability.
3. Show uncertainty when sources conflict.
4. Detect stale documentation.
5. Separate user answers from admin operations.
6. Treat every product as reusable configuration.
7. Store relationships, not just documents.

## Link Intelligence Layer

Links are graph relationships, not plain URL fields. The platform must store hub links, branch links, article links, module links, related links, and cross-product dependencies as typed relationship records that connect ontology nodes.

Every product should support:

1. Product root hub link.
2. Branch hub links.
3. Canonical URLs.
4. Related article links.
5. Module-to-module links.
6. Cross-product links.
7. Release note links.
8. Training links.
9. API documentation links.
10. Suggested next-step links.

The canonical relationship shape is:

```json
{
  "from_node": "node-id",
  "to_node": "node-id",
  "relationship_type": "product_root_hub | branch_hub | canonical_url | related_article | module_dependency | cross_product_dependency | release_note_reference | training_reference | api_doc_reference | suggested_next_step",
  "source": "connector | parser | admin | inference | user_feedback",
  "confidence": 0.95,
  "created_at": "2026-04-28T00:00:00Z",
  "last_verified_at": "2026-04-28T00:00:00Z"
}
```

`from_node` and `to_node` must refer to known graph nodes such as product, branch, module, feature, task, folder, article, section, chunk, evidence, truth, source URL, release note, training asset, API endpoint, or external canonical URL nodes. URL strings may be stored as node attributes, but navigability and intelligence must come from relationship records.

## Products

1. Commerce Cloud
2. Marketing Cloud
3. Merchandising Cloud
4. Service Cloud
5. Neto by Maropost
6. Retail Express by Maropost

## Universal Branch Template

Each product uses the same source branch template:

1. Help Articles
2. Release Notes
3. API Documentation
4. Resources & Blogs
5. Community Discussions
6. Product Ideas
7. Training Videos

This creates 42 connector instances in a fully configured deployment: 6 products x 7 branch types.

## Galaxy Source Topology

Galaxy root: `https://galaxy.maropost.com/`

The live Galaxy navigation exposes product hubs under `/categories/{product-slug}` and branch hubs under a mix of `/kb/{product-slug}` and `/categories/{product-slug}-{branch}` paths. Connectors should not hard-code inferred slugs only; Phase 1 must seed known hubs and Phase 2 must verify/refresh discovered hub links from the Galaxy navigation payload.

### Verified Product Hub Slugs

| Product | Product Hub |
|---------|-------------|
| Commerce Cloud | `https://galaxy.maropost.com/categories/commerce-cloud` |
| Marketing Cloud | `https://galaxy.maropost.com/categories/marketing-cloud` |
| Merchandising Cloud | `https://galaxy.maropost.com/categories/merchandising-cloud` |
| Service Cloud | `https://galaxy.maropost.com/categories/service-cloud` |
| Neto by Maropost | `https://galaxy.maropost.com/categories/neto-by-maropost` |
| Retail Express by Maropost | `https://galaxy.maropost.com/categories/retail-express` |

`https://galaxy.maropost.com/categories/neto` returns category not found and must not be used as the Neto product hub. `https://galaxy.maropost.com/categories/retail-cloud` exists as a legacy/coming-soon Retail Cloud category and should be tracked separately from Retail Express unless explicitly mapped by an admin.

### Branch Hub URL Pattern

| Branch | Pattern | Example |
|--------|---------|---------|
| Help Articles | `/kb/{product-slug}` | `/kb/retail-express` |
| Resources & Blogs | `/categories/{product-slug}-resources` | `/categories/retail-express-resources` |
| Training & Videos | `/categories/{product-slug}-training` | `/categories/retail-express-training` |
| Community Discussions | `/categories/{product-slug}-discussions` | `/categories/retail-express-discussions` |
| Product Ideas | `/categories/{product-slug}-ideas` | `/categories/retail-express-ideas` |
| API Documentation | Product hub links to developer/API documentation; exact targets must be discovered per product. |
| Release Notes | Product hub may expose a What's New / release notes region; exact release history links must be discovered per product. |

These branch links are first-class `branch_hub` relationships from product nodes to branch/source nodes. Product page widgets also produce related links such as featured articles, discussions, ideas, resources, release notes, support links, status links, and video/tutorial links. Those should become relationship records, not plain URL fields.

## Architecture Layers

| Layer | Responsibility |
|-------|----------------|
| Source Hierarchy | Defines Galaxy root, products, branches, modules, folders, articles, chunks, evidence, and truth lineage. |
| Feature & Task Intelligence | Models features, user tasks, UI journeys, permissions, common errors, role-specific needs, and known gaps. |
| Link Intelligence | Stores hub links, canonical URLs, related links, module dependencies, cross-product dependencies, source references, and next-step links as graph relationships. |
| Connector | Fetches raw content per product and branch with isolated credentials and source-specific rules. |
| Processing | Converts raw payloads through fetch, normalize, enrich, chunk, embed, and module mapping stages. |
| Storage | Preserves immutable raw payloads, canonical artifacts, versions, chunks, embeddings, evidence, audit events, and truth records. |
| Intelligence | Powers intent routing, tier-aware retrieval, evidence ranking, answers, gap analysis, and drift detection. |
| Truth & Governance | Applies evidence tiers, source priority, module policies, conflict checks, human approval, and resolved truth records. |
| Application | Provides RBAC-separated user and admin consoles. |
| Observability | Tracks freshness, pipeline SLAs, failures, retries, dead letters, circuit breakers, logs, alerts, and audit trails. |

## Processing Pipeline

1. Connector fetches source content.
2. Raw payload is stored immutably.
3. Connector publishes `content.fetched`.
4. Workers normalize raw content into canonical artifacts.
5. Enrichment extracts headings, sections, feature candidates, task candidates, UI paths, module candidates, claims, references, outbound links, related articles, and search tags.
6. Chunking creates semantic chunks using branch-specific strategies.
7. Embedding generation writes vector records.
8. Module, feature, and task mapping assigns chunks using category paths, content analysis, UI paths, source purpose, role hints, and module policies.
9. Link intelligence creates or verifies relationship records between products, branches, modules, features, tasks, folders, articles, sections, chunks, evidence, truth, and source URL nodes.
10. Evidence records are created for chunks that can support answers or truth resolution.

Each stage must be retryable independently. Failed stages use exponential backoff, dead letter queues, and circuit breakers.

## Intelligence Pipeline

User questions flow through:

1. Intent router: determines product, branch, module, feature, task, user role, and evidence needs.
2. Tier-aware retrieval: searches filtered vector and keyword indexes.
3. Role-aware source targeting: prefers source types that match the role and question purpose.
4. Link expansion: follows trusted relationship records for related articles, module dependencies, release notes, training assets, API docs, tasks, features, and cross-product dependencies.
5. Evidence ranking: combines source authority, source purpose, freshness, module/feature/task match, link confidence, semantic similarity, role fit, and conflict status.
6. Answer generation: produces cited answers only from ranked evidence and flags low-confidence claims.

## Gap And Drift Signals

Gap analysis should use at least these signals:

- Release note drift: new or changed behavior without matching help/API/training content.
- Search no-result events: users asked for a topic with no useful result.
- Low-confidence answers: retrieval found weak or insufficient evidence.
- Negative feedback: users marked an answer inaccurate or unhelpful.
- Source freshness drift: source updated but artifact/chunk/evidence is stale.
- Module policy drift: existing mappings no longer satisfy current policy rules.
- Link drift: canonical URLs, related links, module dependencies, or cross-product dependencies are stale, broken, low-confidence, or no longer supported by evidence.
- Feature/task drift: release notes or UAT evidence show a feature or user task changed but related help articles, API docs, training, or task journeys still describe old behavior.

## Application Surfaces

### User Console

- Dashboard with product cards, health indicators, latest changes, open gaps, and global search.
- Product pages with overview, hierarchy/explorer, search, gaps, and source context.
- Search with product, branch, module, feature, task, role, evidence tier, and freshness filters.
- Link-aware navigation showing related articles, release notes, training, API docs, module dependencies, cross-product dependencies, and suggested next steps.
- Answers with inline citations, role-aware framing, supporting chunks, confidence meter, uncertainty/conflict state, and feedback.

### Admin Console

- Products and module management.
- Feature, task, UI path, and role-purpose mapping.
- Connector configuration and 42-instance dashboard.
- Ingestion run monitoring.
- Source health dashboard.
- Module policy editor.
- Link relationship explorer and verification queue.
- Gap review queue.
- Truth conflict queue.
- Audit log viewer.

## Data Model Groups

- Core entities: organizations, products, product branches, modules, features, tasks, role profiles.
- Graph entities: knowledge nodes, relationship records, relationship verification events.
- Ingestion: connectors, connector configs, ingestion runs, ingestion run steps.
- Content: raw payloads, artifacts, artifact versions, chunks, chunk embeddings.
- Knowledge structure: categories, folders, articles, module chunk mappings.
- User journey structure: task steps, UI paths, permissions, common errors, expected results.
- Intelligence: release notes, release change events, KB claims, gap insights.
- Truth and governance: evidence records, truth records, conflict records, governance resolutions.
- UAT and audit: UAT runs, observations, screenshots, audit events.
- Access control: users, roles, permissions.

## Stack

- Frontend: React + Vite + TypeScript.
- Backend: Node.js + TypeScript.
- Database: Postgres.
- Queue: Redis.
- Search: vector retrieval plus metadata filters.
- Graph: relationship records in Postgres for MVP, with optional graph projection later if traversal depth/performance requires it.
- UI style: enterprise clean, dark/light mode, graph-friendly dashboards, fast navigation, modular panels.

## Success Metrics

- 70% faster answer retrieval.
- Reduced stale documentation.
- Faster release note alignment.
- Higher support efficiency.
- Trusted AI answers with citations.

## Main Use Cases

1. Support agent asks a product question and gets a cited answer.
2. Technical writer checks which articles are stale after a release.
3. Product manager sees what users are asking or requesting.
4. Developer searches API behavior by product/module.
5. Admin checks whether a connector failed or source is stale.
6. AI assistant uses chunks and evidence to answer safely.

## North Star

Maropost Neural Network should become the internal product brain that knows every product, every module, every feature, every source, every change, and every gap - with evidence.
