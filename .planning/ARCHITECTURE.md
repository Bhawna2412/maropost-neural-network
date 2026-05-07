# Architecture: Maropost Neural Network

**Created:** 2026-04-28
**Sources:** User architecture brief, `/Users/0441mpind/Desktop/maropost-knowledge-universe-blueprint.docx`, and `https://v0-system-architecture-design-sandy-eta.vercel.app/`

## Principal Architecture View

Maropost Neural Network is a Product Knowledge Operating System. It should not be planned as a chatbot with documents attached, and it is not only documentation search. The system is a governed, role-aware, feature-aware, task-aware knowledge pipeline and link-aware knowledge graph that converts fragmented product documentation into evidence-backed, product-aware truth records.

The core app must become the enhanced, layered, deep Maropost knowledge substrate. UAT/product-observation evidence belongs inside this core so the knowledge graph is comprehensive. Adjacent products, including advanced gap intelligence, content update workflows, and future UAT/browser automation, should stack on top through integrations after this knowledge core is reliable.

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
8. Make data, ingestion, governance, navigation, dashboards, and design settings manageable from inside the system instead of hardcoding operational assumptions.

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

## Vanilla API v2 Source Contract

Galaxy exposes a Vanilla API v2 surface at:

```text
https://galaxy.maropost.com/api/v2
```

The auth model is Bearer. The Galaxy Hub is public, but individual API operations may still require authorization or permissions, so the platform should model auth as endpoint metadata instead of assuming every route is equally available.

The API must be represented as a source contract and endpoint registry, not a pasted list. Endpoint records should store method, path, resource group, purpose, auth/permission notes, expected authority, pagination behavior, connector ownership, last verified timestamp, and mapping targets.

MVP endpoint groups:

| Group | Key endpoints | Purpose |
|-------|---------------|---------|
| Hierarchy | `/categories`, `/categories/{id}`, `/knowledge-bases`, `/knowledge-bases/{id}/navigation-tree`, `/knowledge-bases/{id}/navigation-flat`, `/knowledge-categories` | Discover products, branches, folders, category paths, and navigation. |
| Articles | `/articles`, `/articles/{id}`, `/articles/by-alias`, `/articles/{id}/articles-related`, `/articles/{id}/revisions`, `/article-revisions/{id}`, `/articles/{id}/translations` | Ingest canonical articles, revisions, aliases, related links, status, and language variants. |
| Community and Ideas | `/discussions`, `/discussions/search`, `/discussions/idea`, `/discussions/question`, `/comments`, `/comments/search`, `/discussions/statuses` | Capture confusion, pain points, demand, answers, status, and user signals. |
| Media and Resources | `/media`, `/media/scrape`, `/media/by-url`, `/assets/embed-script`, `/resources`, `/collections` | Capture attachments, scraped media, linked resources, training references, and embeddable assets. |
| Discovery and Metadata | `/search`, `/tags`, `/keywords`, `/site-totals`, `/widgets` | Support discovery, tagging, source statistics, and source health comparisons. |
| Governance and Operations | `/audit-logs`, `/webhooks`, `/webhooks/events`, `/job-queue/health-check`, `/analytics/*`, `/reports`, `/escalations`, `/roles`, `/users` | Feed source health, audit, observability, permissions, and governance signals where authorized. |

API documentation itself is also a source branch. Endpoint definitions should map to product, module, feature, and task nodes so developer questions can retrieve technical contract evidence instead of generic help content.

## Multimodal NLP And Input Processing

The platform must understand user and source inputs across text, links, images, videos, and conversations. This is part of the Product Knowledge Operating System, not a standalone chat feature.

Input modalities:

- Text questions and long-form prompts.
- URLs and pasted links.
- Screenshots and UAT/product-observation images.
- Training videos and video transcripts.
- Community, support, or assistant conversation threads.
- API endpoint definitions and response examples.

Processing principles:

1. Intent routing extracts product, branch, module, feature, task, role, modality, source family, and evidence need.
2. Link intake creates source URL nodes and graph relationships before content is scraped or chunked.
3. Image intake performs OCR and visual-context extraction, then stores the result as UAT/screenshot evidence with its original image reference.
4. Video intake stores metadata, transcript chunks, timestamps, and relationships to training, feature, module, and task nodes.
5. Conversation intake preserves turns, speakers/roles where available, timestamps, topic labels, and user signals.
6. Every artifact, chunk, embedding, and evidence record stores modality metadata.
7. Multimodal evidence does not outrank its source tier by default; a transcript, OCR result, or conversation quote inherits the authority and uncertainty of its source.

## UAT Evidence Records

UAT/product-observation evidence is core to Maropost Neural Network. The app does not need to run browser automation in the MVP, but it must store and reason over the evidence produced by manual UAT, screenshots, videos, notes, files, links, or future automation apps.

A UAT evidence record should include:

- Product, branch, module, feature, task, role, and UI path.
- Environment, build/version, observed behavior, expected behavior, result, timestamp, source/tester identity, and review status.
- Screenshot/video/transcript/note/link/file references.
- OCR/transcript/extraction metadata, modality, source tier, freshness, confidence, citation metadata, and redaction status.
- Relationships to articles, sections, chunks, release notes, API endpoints, training assets, product ideas, community discussions, truth records, and future gap records.

UAT evidence can be current, stale, superseded, disputed, or reviewed. This prevents old product observations from silently overriding newer documentation, release notes, or verified truth records.

## Architecture Diagram Alignment

The shared loose architecture diagram fits the product model and should guide implementation shape. It reinforces these boundaries:

- Galaxy Root Hub flows into product shells for the six Maropost products.
- Product shells contain branch families for Community Discussions, Resources & Blogs, Help Articles, Product Ideas, Training & Videos, API Documentation, and Release Notes.
- Connectors feed a processing layer: connector fetch, raw store, canonical artifacts, enrichment and reasoning, chunking and embeddings, module mapping, and read models/APIs.
- Product Intelligence stores Product, Module, Branch, Folder, Article, and Chunk nodes.
- Evidence is tiered: Tier 1 Help/API/Training, Tier 2 Release Notes, Tier 3 Internal Planning, Tier 4 Community/Ideas/Blogs, and Tier 5 UAT/Screenshots/Observations.
- Admin Console covers ingestion runs, source health, module policies, gap review, UAT jobs, truth conflicts, and audit logs.
- User Console covers documentation branches, knowledge hub, product overview, explorer, what changed, search, and evidence view.
- Intelligence outputs include product-aware answers, release-note drift detection, content-gap insights, module truth view, admin-approved resolved truth, and citation-backed responses.
- The user-answer path is User Question -> Intent Router -> Tier-aware Retrieval -> Evidence Ranking -> Answer Generator.

## System Management And Design Governance

The application should be operated from within the system. Code should provide safe primitives, validation, rendering components, and platform rules; administrators should manage product data, ingestion behavior, governance policies, navigation, dashboards, and approved design settings as versioned configuration.

Admin-managed configuration should include:

- Product, branch, module, feature, task, role, source-family, source-purpose, evidence-tier, relationship-type, and confidence-rule definitions.
- Connector definitions, endpoint registry entries, credential references, schedules, retry policies, freshness SLAs, crawl limits, and branch-specific ingestion policies.
- Navigation structure, product page sections, dashboard panels, saved views, default filters, and role-based visibility rules.
- Design tokens for theme, light/dark mode, status colors, density, spacing scale, chart palettes, icon mappings, and product/branch visual identity.

Governance rules:

1. Configuration must be stored in Postgres as versioned records, not scattered through frontend/backend constants.
2. Critical platform behavior remains code-owned: authentication, permission enforcement, audit logging, validation, migrations, queue semantics, and evidence safety rules.
3. Admin edits must be validated against schemas and guardrails before publish.
4. High-impact changes should support draft, preview, publish, rollback, and audit history.
5. RBAC must separate data configuration, ingestion configuration, governance policy editing, and design/UI configuration.
6. Export/import or migration support should let environments promote approved configuration without manual recreation.

## Architecture Layers

| Layer | Responsibility |
|-------|----------------|
| Source Hierarchy | Defines Galaxy root, products, branches, modules, folders, articles, chunks, evidence, and truth lineage. |
| Feature & Task Intelligence | Models features, user tasks, UI journeys, permissions, common errors, role-specific needs, and known gaps. |
| Link Intelligence | Stores hub links, canonical URLs, related links, module dependencies, cross-product dependencies, source references, and next-step links as graph relationships. |
| API Source Contract | Registers Vanilla API v2 endpoint definitions, auth/permission metadata, connector ownership, and product/module/feature/task mapping targets. |
| System Management | Stores admin-managed data configuration, ingestion configuration, governance policy settings, navigation, dashboard, and design-token configuration with validation and audit history. |
| Connector | Fetches raw content per product and branch with isolated credentials and source-specific rules. |
| Multimodal Intake | Normalizes text, URLs, images, screenshots, videos, transcripts, conversations, and API examples into source artifacts with modality metadata. |
| UAT Evidence | Stores product observations, screenshots, videos, notes, files, review state, freshness, confidence, redaction, and relationships as first-class evidence. |
| Processing | Converts raw payloads through fetch, normalize, enrich, chunk, embed, and module mapping stages. |
| Storage | Preserves immutable raw payloads, canonical artifacts, versions, chunks, embeddings, modality metadata, evidence, audit events, and truth records. |
| Intelligence | Powers multimodal intent routing, tier-aware retrieval, evidence ranking, answers, knowledge quality signals, and future stacked gap/drift analysis. |
| Truth & Governance | Applies evidence tiers, source priority, module policies, conflict checks, human approval, and resolved truth records. |
| Application | Provides RBAC-separated user and admin consoles. |
| Observability | Tracks freshness, pipeline SLAs, failures, retries, dead letters, circuit breakers, logs, alerts, and audit trails. |

## Processing Pipeline

1. Connector fetches source content.
2. Raw payload is stored immutably.
3. Connector publishes `content.fetched`.
4. Workers normalize raw content into canonical artifacts.
5. Multimodal intake extracts link targets, OCR text, visual context, video transcripts, conversation turns, API endpoint definitions, and modality metadata where applicable.
6. Enrichment extracts headings, sections, feature candidates, task candidates, UI paths, module candidates, claims, references, outbound links, related articles, API endpoints, media references, and search tags.
7. Chunking creates semantic chunks using branch-specific and modality-specific strategies.
8. Embedding generation writes vector records.
9. Module, feature, and task mapping assigns chunks using category paths, content analysis, UI paths, source purpose, role hints, modality, API endpoint metadata, and module policies.
10. Link intelligence creates or verifies relationship records between products, branches, modules, features, tasks, folders, articles, sections, chunks, evidence, truth, source URL nodes, media nodes, conversation nodes, and API endpoint nodes.
11. Evidence records are created for chunks that can support answers or truth resolution.

Each stage must be retryable independently. Failed stages use exponential backoff, dead letter queues, and circuit breakers.

## Intelligence Pipeline

User questions flow through:

1. Intent router: determines product, branch, module, feature, task, user role, modality, source family, and evidence needs from text, links, images, videos, or conversation context.
2. Tier-aware retrieval: searches filtered vector and keyword indexes.
3. Role-aware source targeting: prefers source types that match the role and question purpose.
4. Link expansion: follows trusted relationship records for related articles, module dependencies, release notes, training assets, API docs, tasks, features, and cross-product dependencies.
5. Evidence ranking: combines source authority, source purpose, freshness, module/feature/task match, link confidence, semantic similarity, role fit, and conflict status.
6. Answer generation: produces cited answers only from ranked evidence, preserves modality/source trail, and flags low-confidence claims.

## Knowledge Quality Signals For Stacked Gap Apps

The core app should prepare high-quality signals that future stacked gap intelligence and content update apps can consume. These signals include:

- Release note drift candidates: new or changed behavior without obvious help/API/training alignment.
- Search no-result events: users asked for a topic with no useful result.
- Low-confidence answers: retrieval found weak or insufficient evidence.
- Negative feedback: users marked an answer inaccurate or unhelpful.
- Source freshness signals: source updated but artifact/chunk/evidence is stale.
- Module policy signals: existing mappings no longer satisfy current policy rules.
- Link drift candidates: canonical URLs, related links, module dependencies, or cross-product dependencies are stale, broken, low-confidence, or no longer supported by evidence.
- Feature/task stale candidates: release notes or UAT evidence suggest a feature or user task changed.
- API drift candidates: endpoint definitions, article references, or developer documentation may no longer match product behavior, release notes, or current API source metadata.
- Multimodal observation mismatch candidates: OCR, transcripts, screenshots, or conversation-derived observations may disagree with higher-authority source evidence or become stale.

## Future Synthetic UAT Companion App

Synthetic UAT automation is a strong future expansion, but it should be a companion app stacked with Maropost Neural Network after the deep knowledge system is established. Maropost Neural Network should remain the knowledge, evidence, and truth-governance platform. A future UAT automation app can specialize in logging into controlled product environments, running browser journeys, capturing screenshots/DOM/network/download evidence, and sending normalized product observations back into this platform.

The integration contract should preserve:

- Product, module, feature, task, role, UI path, environment, and build/version mapping.
- Screenshot, DOM, visible text, network, console, and download metadata as evidence references.
- Run ID, journey ID, step ID, timestamp, tester/automation identity, pass/fail state, and redaction status.
- Evidence tier, confidence, source authority, retention rules, and RBAC constraints.
- Gap, drift, and truth-conflict candidate links.

This keeps the current app focused on enhanced, layered, deep Maropost knowledge while leaving a clean path for a later automation product to multiply evidence quality.

## Stacked Application Ecosystem

Maropost Neural Network is the core knowledge substrate. The ecosystem should grow through stacked applications that consume and contribute to its ontology, evidence records, citations, relationships, and truth governance.

Boundary rule: the core app emits integration-ready signals and evidence lineage, but does not embed a full remediation workbench. Keep advanced prioritization/remediation UX and automation-heavy policy engines in stacked apps.

| Stacked app | Purpose | Relationship to core |
|-------------|---------|----------------------|
| Gap Intelligence And Content Update App | Advanced gap detection, conflict analysis, prioritization, remediation suggestions, and documentation update workflows. | Consumes claims, evidence, UAT observations, source health, release events, links, and feedback from the core app. |
| Synthetic UAT Automation App | Controlled browser journeys, product behavior capture, screenshots, DOM/network/download observations. | Feeds normalized product-observation evidence into the core app. |
| AI Support Copilot | Cited support answers and safe assistant workflows. | Uses governed retrieval, evidence, and truth records from the core app. |
| Product Launch Readiness App | Release documentation coverage and readiness scoring. | Consumes release notes, coverage, UAT evidence, source health, and future gap records. |
| Product Insights And Demand App | PM view of community pain, ideas, demand, weak coverage, and feature trends. | Consumes community, idea, search, feedback, and product hierarchy signals. |
| Developer Intelligence App | API behavior search, endpoint drift, examples, and integration intelligence. | Consumes API docs, endpoint registry, release notes, and developer evidence. |
| Documentation Authoring Assistant | Drafting, rewrite, cleanup, and update suggestions. | Consumes evidence, citations, truth records, and future approved gap records. |

## Core Integration Extension Points

- Gap/quality signal feed: `/api/quality-signals`, `/api/gap-analysis/signals`, `/api/knowledge-quality/signals`
- Source health + coverage: `/api/source-health`, `/api/source-coverage`, `/api/source-coverage/blockers`, `/api/operations/snapshot`
- Truth governance: `/api/truth/assertions`, `/api/truth/conflicts`
- Evidence compatibility routes: `/api/uat/observations` (primary), plus `/api/uat-evidence` and `/api/evidence-records` aliases

## Application Surfaces

### User Console

- Dashboard with product cards, health indicators, latest changes, open gaps, and global search.
- Product pages with overview, hierarchy/explorer, search, gaps, and source context.
- Search with product, branch, module, feature, task, role, evidence tier, and freshness filters.
- Link-aware navigation showing related articles, release notes, training, API docs, module dependencies, cross-product dependencies, and suggested next steps.
- Natural-language and multimodal request intake for text, URLs, screenshots, videos, and conversation context.
- Answers with inline citations, role-aware framing, supporting chunks, confidence meter, modality/source trail, uncertainty/conflict state, and feedback.

### Admin Console

- Products and module management.
- Managed configuration for products, branches, modules, features, tasks, roles, source families, evidence tiers, relationship types, and confidence rules.
- Feature, task, UI path, and role-purpose mapping.
- Connector configuration and 42-instance dashboard.
- Connector policy, schedule, retry, freshness SLA, crawl-limit, and endpoint registry management.
- Ingestion run monitoring.
- Vanilla API v2 endpoint registry and connector coverage.
- Source health dashboard.
- Module policy editor.
- Navigation, dashboard panel, saved view, default filter, and user-console visibility management.
- Design-token management for theme, color modes, status colors, density, spacing, chart palettes, icons, and product/branch visual identity.
- Draft, preview, publish, rollback, export, and import workflows for configuration.
- Link relationship explorer and verification queue.
- Knowledge quality review queue for stale/missing/weak/unmapped candidates.
- Truth conflict queue.
- Audit log viewer.

## Data Model Groups

- Core entities: organizations, products, product branches, modules, features, tasks, role profiles.
- Managed configuration: config records, config versions, config drafts, config validation results, config publish events, config exports/imports.
- Design system configuration: themes, design tokens, chart palettes, icon mappings, product/branch visual identity, UI density profiles.
- Graph entities: knowledge nodes, relationship records, relationship verification events.
- Ingestion: connectors, connector configs, ingestion runs, ingestion run steps.
- Content: raw payloads, artifacts, artifact versions, chunks, chunk embeddings, modality metadata.
- API sources: endpoint registry, endpoint groups, endpoint versions, endpoint-product mappings, endpoint-feature/task mappings.
- Knowledge structure: categories, folders, articles, module chunk mappings.
- User journey structure: task steps, UI paths, permissions, common errors, expected results.
- Intelligence: release notes, release change events, KB claims, gap insights.
- Truth and governance: evidence records, truth records, conflict records, governance resolutions.
- Multimodal evidence: source URLs, screenshots, OCR outputs, video transcripts, media assets, conversation threads, conversation turns, API examples.
- UAT and audit: UAT runs, observations, screenshots, audit events.
- Access control: users, roles, permissions.

## Database Bootstrap And Schema Evolution

- **MVP posture:** Treat [`db/schema.sql`](../db/schema.sql) as the **authoritative bootstrap** for new databases. The API applies it programmatically when `DATABASE_URL` is configured (lazy initialization on first repository use), then seeds foundation data from code.
- **Task migrations:** Supplemental files such as [`db/migrate-*.sql`](../db/) capture incremental workstreams; they are **not** wired into an automatic migration runner today. Required DDL for any release must be **folded into** `schema.sql` (or an explicit runner must be introduced project-wide — see [.planning/EXECUTION-HANDOFF.md](./EXECUTION-HANDOFF.md) Task 0.3).
- **Verification:** Integrity checks live in `db/verify-*.sql` and should pass before marking schema or seed changes complete.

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
