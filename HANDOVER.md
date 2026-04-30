# Maropost Neural Network - Agent Handover

Last updated: 2026-04-30

This handover is written for another coding agent taking over the Maropost Neural Network build. It intentionally over-explains the product vision, repo state, backend architecture, implemented capabilities, operational constraints, and recommended next steps so the next agent can continue without needing the original conversation.

## 1. Product Identity

Project name: Maropost Neural Network

This is not a chatbot.
This is not only documentation search.
This is a Product Knowledge Operating System.

The system is intended to become the internal product brain for Maropost. It should understand:

- what exists
- where it exists
- what changed
- what is outdated
- what is connected
- what evidence proves it
- where there are gaps
- which source is authoritative for each kind of claim

North Star:

Maropost Neural Network should become the internal product brain that knows every product, every module, every feature, every source, every change, and every gap, with evidence.

## 2. Core Mental Model

The desired ontology spine is:

Maropost -> Product -> Branch -> Module -> Feature -> Task -> Folder -> Article -> Section -> Chunk -> Evidence -> Truth

Earlier versions used:

Maropost -> Product -> Branch -> Module -> Folder -> Article -> Chunk -> Evidence -> Truth

The richer model adds Feature and Task because users ask about tasks and workflows, not article names.

Examples:

Retail Express -> POS -> Layby Payments -> How to add layby payment -> Article -> Section -> Chunk -> Evidence -> Truth

Task layer should eventually include:

- goal
- user role
- starting point
- UI navigation path
- steps
- expected result
- permissions
- common errors
- related articles
- evidence

## 3. User and Role Awareness

The app must support different views/answers by role:

- Merchant
- Store staff
- Admin
- Developer
- Support agent
- Technical writer
- Product manager
- Customer success
- Future customer

Same feature, different answer:

- Developer asks: show API docs and contracts.
- Store staff asks: show POS steps.
- Technical writer asks: show gaps, stale docs, and article quality issues.
- Admin asks: show configuration, permissions, and governance.

## 4. Source Purpose Policy

Each source family has a different purpose:

- Help Articles: how users do things.
- Release Notes: what changed.
- API Docs: technical contract and integration behavior.
- Training Videos: guided workflow learning.
- Community Discussions: confusion, pain points, common misunderstandings.
- Product Ideas: demand and future signal.
- Resources & Blogs: education and thought leadership.
- UAT/Screenshots/Product Observations: proof of product behavior.

Confidence logic:

- High confidence: Help article + release note + UAT agree.
- Medium confidence: Help article only.
- Low confidence: community only, idea only, stale source, or unverified source.
- Conflict: release note says behavior changed but KB still says old behavior.

The system should prefer structured evidence over generic text, never answer without source traceability, show uncertainty when sources conflict, detect stale documentation, separate user answers from admin operations, treat every product as reusable configuration, and store relationships rather than plain URLs.

## 5. Primary Products and Shells

Core active products:

- Commerce Cloud
- Marketing Cloud
- Merchandising Cloud
- Service Cloud
- Neto by Maropost
- Retail Express by Maropost

Additional configured shells:

- Da Vinci AI: pipeline shell, hidden.
- InboxAware: legacy shell, hidden.
- JetSend: legacy shell, hidden.
- Retail Cloud: legacy shell, hidden.
- Category X: admin-only/draft shell for preserved but unassigned or future-use content.

Visibility rules:

- active: visible in user-facing product flows.
- hidden: ingested and maintained but hidden from normal users.
- admin-only: only visible in admin/source/governance screens.

## 6. Link Intelligence Layer

Links must not be stored only as strings.

The app stores graph relationship records with:

- from_node
- to_node
- relationship_type
- source
- confidence
- created_at
- last_verified_at

Supported relationship concepts include:

- product root hub
- branch hub
- canonical URL
- related article
- module dependency
- cross-product dependency
- release note reference
- training reference
- API doc reference
- suggested next step
- potential future evidence
- UAT evidence for
- source supports claim

Implementation:

- Domain types live in `packages/core/src/types.ts`.
- Relationship build logic lives in `services/api/src/repository.ts` in `buildLinkGraphFromArtifacts`.
- API routes:
  - `GET /api/link-relationships`
  - `GET /api/link-relationships/counts`
  - `POST /api/link-relationships/build`

## 7. Technology Stack

Frontend:

- React
- Vite
- TypeScript
- lucide-react

Backend:

- Node.js
- TypeScript
- native `node:http` server
- `tsx` for local dev

Database:

- Postgres
- schema file: `db/schema.sql`

Queue:

- Redis is desired in the product vision, but it is not implemented yet.

Search:

- Current implementation has local hybrid search:
  - text search
  - semantic signals
  - local deterministic embeddings
  - ontology/confidence ranking
- Real vector provider integration is not implemented yet.

## 8. Important Repo Files

Root:

- `README.md`: high-level build notes and commands.
- `HANDOVER.md`: this file.
- `AGENTS.md`: workspace/project instructions.
- `package.json`: scripts and dependencies.
- `docker-compose.yml`: local Postgres.
- `db/schema.sql`: storage contract and migrations via `create table if not exists` / `alter table if not exists`.

Core shared package:

- `packages/core/src/types.ts`: all shared TypeScript domain contracts.
- `packages/core/src/seed.ts`: product shells, branch template, API endpoint registry, managed config seed, UAT evidence seed, stacked apps, connector seed.
- `packages/core/src/index.ts`: exports.

API service:

- `services/api/src/server.ts`: HTTP routes and request parsing.
- `services/api/src/repository.ts`: persistence, pipeline processors, queries, graph building, search, governance.
- `services/api/src/galaxyClient.ts`: Galaxy connector discovery.
- `services/api/src/artifactMapper.ts`: mapping logic from artifacts to product/branch/module ontology.
- `services/api/src/chunker.ts`: artifact to chunk/evidence generation.
- `services/api/src/semanticProcessor.ts`: local semantic extraction.
- `services/api/src/embeddingProcessor.ts`: local hash/deterministic embeddings.
- `services/api/src/answerEngine.ts`: cited answer generation.
- `services/api/src/answerPlanner.ts`: answer planning intent and retrieval strategy.

Frontend:

- `apps/web/src/App.tsx`: current React shell.
- `apps/web/src/styles/main.css`: current styling.
- `apps/web/src/components/*`: current frontend components.
- `apps/web/src/data/knowledgeSeed.ts`: older illustrative frontend seed.

## 9. Current Build State

Current latest commit at time of handover:

`39547f7 feat: add source artifact review queue`

Recent backend commits:

- `39547f7 feat: add source artifact review queue`
- `6d37eaf feat: add artifact sorting controls`
- `68ba33d feat: add artifact search pagination`
- `eb9ab0a feat: add source artifact facets`
- `fd57e6c feat: add source artifact filters`
- `4e75717 feat: report scoped ingestion execution`
- `0fbba91 feat: scope ingestion selection by product`
- `538c1cd feat: add ingestion pipeline planning`
- `5a43071 feat: scope api docs to product branches`
- `c09314a feat: add galaxy release notes connector`
- `a9b3937 feat: add admin remediation APIs`
- `0d79e22 feat: add operations readiness snapshot`
- `5173ac7 feat: add managed ingestion orchestration`
- `1fb0365 feat: add source-specific galaxy connectors`
- `e75a2d2 feat: add answer planning layer`
- `9a52513 feat: add artifact mapping review APIs`
- `460355c feat: add connector management APIs`
- `6a54708 feat: add admin configuration APIs`
- `5b9326b feat: add uat evidence capture substrate`
- `5229f24 feat: add truth governance layer`
- `9f0053f feat: add candidate review workflow`
- `416c9be feat: add feature task candidate layer`
- `53e7d3e feat: add source health projection`
- `b70674a feat: add backend gap analysis`
- `0fe302a feat: add embedding processing layer`
- `dbd1952 feat: add cited answer engine`
- `76a78fc feat: rank search with semantic signals`
- `e10f9d0 feat: add semantic processing pipeline`
- `749fa9c feat: persist typed ontology spine`
- `77fa4b2 feat: store artifact version snapshots`

Worktree was clean before creating this handover.

## 10. Local Environment and Commands

Useful commands:

```bash
npm install
npm run db:up
npm run dev:api
npm run dev
npm run build
npm run typecheck
```

Default local Postgres URL:

```bash
DATABASE_URL=postgres://maropost:maropost_local_password@127.0.0.1:5433/maropost_neural_network
```

Galaxy token:

```bash
GALAXY_BEARER_TOKEN=...
```

Do not commit `.env` or tokens.

User previously confirmed:

- Galaxy token is in `.env`.
- Postgres is running.
- API health showed `storageMode: postgres`.
- Galaxy ingestion was successfully verified earlier.

Important operational warning:

The Codex thread repeatedly showed:

`Warning: The maximum number of unified exec processes you can keep open is 60...`

Avoid starting dev servers unless necessary. If you start one, stop it before final response. Prefer `npm run build` over runtime smoke tests until process pressure is resolved.

## 11. Implemented Data Model Highlights

Major tables in `db/schema.sql`:

- `products`
- `product_branches`
- `product_modules`
- `product_features`
- `product_tasks`
- `knowledge_nodes`
- `relationship_records`
- `api_endpoint_registry`
- `managed_config_records`
- `evidence_records`
- `uat_evidence_records`
- `uat_target_configs`
- `uat_journeys`
- `uat_runs`
- `knowledge_quality_signals`
- `truth_assertions`
- `truth_conflicts`
- `connector_configs`
- `ingestion_runs`
- `source_artifacts`
- `source_artifact_versions`
- `artifact_chunks`
- `chunk_semantics`
- `chunk_embeddings`

Schema initialization is handled by `KnowledgeRepository.initialize()`:

1. reads `db/schema.sql`
2. runs schema
3. seeds foundation
4. backfills artifact versions

## 12. Implemented Backend Capabilities

### Product hierarchy

Implemented:

- Product shells with active/hidden/admin-only visibility.
- Universal seven-branch source template:
  - Help Articles
  - Release Notes
  - API Documentation
  - Resources & Blogs
  - Community Discussions
  - Product Ideas
  - Training Videos
- Product modules.
- Product/branch/module admin upsert routes.

Important API routes:

- `GET /api/products`
- `GET /api/products/:productId`
- `PATCH /api/products/:productId`
- `PUT|PATCH /api/products/:productId/branches/:branchId`
- `PUT|PATCH /api/products/:productId/modules/:moduleId`
- `GET /api/products/:productId/knowledge`
- `GET /api/branches`

### Connector management

Implemented connectors:

- `connector-galaxy-help`
- `connector-galaxy-community`
- `connector-galaxy-release-notes`
- `connector-galaxy-product-ideas`
- `connector-galaxy-resources`
- `connector-galaxy-training`
- `connector-galaxy-api-docs`

Connector routes:

- `GET /api/connectors`
- `POST /api/connectors`
- `PATCH /api/connectors/:connectorId`
- `GET /api/ingestion/runs`
- `GET /api/connectors/:connectorId/runs`

### Galaxy ingestion

Implemented in `services/api/src/galaxyClient.ts`.

Behavior:

- Requires `GALAXY_BEARER_TOKEN`.
- Help and release-note connectors inspect:
  - `/categories`
  - `/knowledge-bases`
  - `/articles`
- Non-help/non-release source families currently use categories and discussion enrichment.
- API docs connector uses the seeded Vanilla API v2 endpoint registry rather than live endpoint crawling.
- API docs are now product-scoped evidence copies with canonical global API URL preserved.
- Discussion detail enrichment attempts `/discussions/{id}`.
- Knowledge-base navigation enrichment uses `/knowledge-bases/{id}/navigation-flat` or `/navigation-tree` when available.

Ingestion routes:

- `POST /api/ingestion/connectors/:connectorId/discover`
- `POST /api/ingestion/connectors/:connectorId/pipeline`
- `POST /api/ingestion/discover`
- `POST /api/ingestion/pipeline`
- `POST /api/ingestion/plan`

Batch ingestion supports:

- `connectorIds`
- `sourceFamilies`
- `productIds`
- `includePaused`
- `includeDraft`
- `includeDisabled`

Product-scoped connector selection was added:

- Batch plan/discover/pipeline respects `productIds`.
- Single connector discover/pipeline accepts `productIds`.
- Scope is echoed in pipeline responses.

### Post-ingestion pipeline

Batch pipeline order:

1. classify artifacts
2. update artifact mappings
3. chunk mapped artifacts
4. process semantics
5. generate feature/task candidates
6. process embeddings
7. build link graph
8. run gap analysis
9. process truth governance

Implemented in `runPostIngestionPipeline()` inside `services/api/src/server.ts`.

Manual processor routes:

- `POST /api/source-artifacts/classify`
- `POST /api/source-artifacts/chunk`
- `POST /api/semantics/process`
- `POST /api/embeddings/process`
- `POST /api/feature-task-candidates/process`
- `POST /api/link-relationships/build`
- `POST /api/gap-analysis/run`
- `POST /api/truth/evaluate`

### Artifact mapping

Implemented in `services/api/src/artifactMapper.ts`.

Important logic:

- Ignore `/kb/article-archive`.
- Map `/kb/contact-us` to global Maropost evidence.
- API docs map to product API Documentation branch if `raw.productId` is present.
- Explicit category slug rules:
  - `/categories/neto-discussions` -> Neto by Maropost / Community Discussions
  - `/categories/neto-ideas` -> Neto by Maropost / Product Ideas
  - `/categories/neto-resources` -> Neto by Maropost / Resources & Blogs
  - `/categories/neto-training` -> Neto by Maropost / Training Videos
  - `/categories/inboxaware-idea` -> InboxAware / Product Ideas
  - `/categories/jetsend-idea` -> JetSend / Product Ideas
  - `/categories/retail-cloud-ideas` -> Retail Cloud / Product Ideas
  - category-x policies for unsorted/news/product-releases/reported-posts/resources
- URL overrides for known Galaxy hubs:
  - `/kb/help-articles` -> Retail Express Help Articles
  - `/kb/marketing-cloud`
  - `/kb/marketing-cloud-releases`
  - `/kb/commerce-cloud`
  - `/kb/merchandising-cloud`
  - `/kb/service-cloud`
  - `/kb/neto-by-maropost`
  - `/kb/neto-releases`
  - `/kb/retail-express`
  - `/kb/retail-express-releases`
- Breadcrumb-first product detection.
- Module alias scoring.
- Unknown or ambiguous artifacts go to review queue.

### Source artifact admin APIs

Routes:

- `GET /api/source-artifacts`
- `GET /api/source-artifacts/review-queue`
- `GET /api/source-artifacts/facets`
- `GET /api/source-artifacts/counts`
- `GET /api/source-artifacts/mapping-counts`
- `GET /api/source-artifacts/:artifactId`
- `GET /api/source-artifacts/:artifactId/versions`
- `PATCH /api/source-artifacts/:artifactId/mapping`
- `PATCH /api/source-artifacts/mappings/bulk`

`GET /api/source-artifacts` supports:

- `q`
- `artifactType`
- `mappingStatus`
- `mappingScope`
- `connectorId`
- `sourceFamily`
- `productId`
- `branchId`
- `moduleId`
- `offset`
- `limit`
- `sortBy`
- `sortDirection`

Allowed `sortBy` values:

- `lastFetchedAt`
- `discoveredAt`
- `title`
- `mappingStatus`
- `mappingConfidence`
- `artifactVersion`
- `sourceFamily`

`GET /api/source-artifacts/review-queue`:

- defaults to `needs-review` and `unmapped`
- returns items and facets together
- supports same filters/search/pagination/sorting

`GET /api/source-artifacts/facets`:

- returns total plus counts by:
  - artifact type
  - mapping status
  - mapping scope
  - source family
  - product
  - branch
  - connector

### Chunking, semantics, embeddings

Chunking:

- `services/api/src/chunker.ts`
- stores `artifact_chunks`
- creates `evidence_records`

Semantics:

- `services/api/src/semanticProcessor.ts`
- extracts:
  - intents
  - topics
  - entities
  - roles
  - feature candidates
  - task candidates

Embeddings:

- `services/api/src/embeddingProcessor.ts`
- deterministic local embedding/hash strategy
- not a real vector provider yet

Routes:

- `GET /api/chunks`
- `GET /api/semantics`
- `GET /api/semantics/counts`
- `GET /api/embeddings`
- `GET /api/embeddings/counts`

### Feature and task candidates

Implemented:

- candidate generation from semantic records
- admin review for feature/task candidates
- candidate counts
- verified candidates feed truth governance

Routes:

- `GET /api/features`
- `GET /api/tasks`
- `PATCH /api/features/:id/review`
- `PATCH /api/tasks/:id/review`

Review statuses:

- candidate
- verified
- rejected

### Search, answer planning, cited answer

Search:

- `GET /api/search`
- supports `q`, `productId`, `branchId`, `role`, `limit`
- hybrid text + semantic + embedding scoring

Answer plan:

- `GET /api/answer-plan`
- implemented in `services/api/src/answerPlanner.ts`
- infers:
  - intent
  - modules
  - features
  - tasks
  - source priorities
  - retrieval queries
  - synthesis mode
  - warnings

Answer:

- `GET /api/answer`
- implemented in `services/api/src/answerEngine.ts`
- returns:
  - answer status
  - answer text
  - confidence
  - uncertainty
  - citations
  - evidence summary
  - retrieval metadata
  - answer plan

Important:

The current answer engine is still a simple cited synthesis layer, not the final rich reasoning style the user described. Do not prematurely overbuild answer synthesis until backend foundations are done.

### Gap analysis

Implemented in `KnowledgeRepository.runGapAnalysis()`.

Detects:

- missing source coverage
- weak evidence
- unmapped/review backlog
- stale/freshness candidates

Routes:

- `GET /api/gap-analysis`
- `POST /api/gap-analysis/run`
- `GET /api/quality-signals`

The user clarified:

- Gap analyzer for conflicting content and content update model can be stacked later.
- UAT evidence records need to be present in this app.
- Advanced gap/update automation is likely a stacked application later.

### Truth governance

Implemented:

- truth assertions
- truth conflicts
- truth graph nodes
- conflict status update

Routes:

- `GET /api/truth/assertions`
- `GET /api/truth/conflicts`
- `PATCH /api/truth/conflicts/:id/status`
- `POST /api/truth/evaluate`

Conflict statuses:

- open
- acknowledged
- resolved
- dismissed

Truth governance currently generates assertions/conflicts from:

- source coverage
- quality signals
- UAT evidence
- verified feature/task candidates

### UAT evidence substrate

Implemented:

- UAT target configs
- UAT journeys
- UAT runs
- UAT observations/evidence records

Routes:

- `GET /api/evidence/uat`
- `GET /api/uat/targets`
- `POST /api/uat/targets`
- `GET /api/uat/journeys`
- `POST /api/uat/journeys`
- `GET /api/uat/runs`
- `POST /api/uat/runs`
- `POST /api/uat/observations`

Important product intent:

The user wants eventual UAT automation where the system can store URLs and credential references, log into UAT/demo/staging environments, click through pages, capture screenshots/downloads, and create product-observation evidence. This is not implemented as browser automation yet. Current implementation is only the substrate/config/evidence model.

Do not store raw credentials in the database. Use `credentialRef` and build a secret-store integration later.

### Operations and source health

Routes:

- `GET /api/source-coverage`
- `GET /api/source-coverage/blockers`
- `GET /api/source-health`
- `GET /api/operations/snapshot`

Operations snapshot includes:

- totals
- connector readiness
- coverage readiness
- pipeline readiness
- review backlog
- next recommended actions

Source coverage blockers include:

- product
- branch
- source family
- severity
- reason
- connector candidates
- recommended action

This was added to prepare future admin dashboards.

### Managed configuration

Routes:

- `GET /api/config`
- `POST /api/config`

Managed config areas:

- product-data
- source-rules
- connector-policy
- navigation
- dashboard
- design-token
- evidence-policy

The user specifically wants the app to be managed from inside the system rather than hardcoding everything. Some admin APIs exist, but the UI for full in-system management is not built yet.

### Stacked apps list

Route:

- `GET /api/stacked-apps`

Seeded stacked apps:

- Gap Intelligence & Content Update
- Synthetic UAT Automation
- AI Support Copilot
- Product Launch Readiness
- Product Insights & Demand
- Developer Intelligence

## 13. Current Known Runtime Data State

Earlier verified runtime snapshot from Postgres showed approximately:

- products: 11
- activeProducts: 6
- connectors: 6 before release-note connector was added, then 7 after seed update when initialized/seeded
- artifacts: 606
- mappedArtifacts: 605
- ignoredArtifacts: 1
- chunks: 1037
- semantics: 1037
- embeddings: 1037
- relationships: 6232
- qualitySignals: 26
- truthAssertions: 15
- truthConflicts: 5

After later changes, the seed includes one more connector:

- `connector-galaxy-release-notes`

However, because later slices avoided runtime API startup due to process warnings, the live database may not yet have run the updated seed depending on whether `initialize()` has run since the connector addition. Starting the API with Postgres should run `seedFoundation()` and upsert seed data.

## 14. Product-Specific Mapping Rules from User

The user supplied explicit mapping logic and examples. Preserve these:

Ignore:

- `https://galaxy.maropost.com/kb/article-archive`

Global:

- `https://galaxy.maropost.com/kb/contact-us`
- global/system content should anchor to Maropost root shell where appropriate.

Core product examples:

- `https://galaxy.maropost.com/kb/help-articles` -> Retail Express Help Articles
- `https://galaxy.maropost.com/kb/marketing-cloud` -> Marketing Cloud Help Articles
- `https://galaxy.maropost.com/kb/marketing-cloud-releases` -> Marketing Cloud Release Notes
- `https://galaxy.maropost.com/kb/commerce-cloud` -> Commerce Cloud Help Articles
- `https://galaxy.maropost.com/kb/merchandising-cloud` -> Merchandising Cloud Help Articles
- `https://galaxy.maropost.com/kb/neto-by-maropost` -> Neto Help Articles
- `https://galaxy.maropost.com/kb/neto-releases` -> Neto Release Notes
- `https://galaxy.maropost.com/categories/neto-discussions` -> Neto Community Discussions
- `https://galaxy.maropost.com/categories/neto-ideas` -> Neto Product Ideas

Legacy/pipeline:

- Da Vinci AI: `/categories/da-vinci-ai`
- InboxAware: `/categories/inboxaware`, `/kb/inboxaware`
- JetSend: `/categories/jetsend`, `/kb/jetsend`
- Retail Cloud: preserve separately from Retail Express

Category X:

- `/categories/product-releases`
- `/categories/reported-posts`
- `/categories/resources`
- `/categories/unsorted`
- `/categories/news-announcements` as appropriate

Neto typo/legacy:

- "Nito" should map to Neto by Maropost.
- Avoid invalid `/categories/neto` bleed; preserve/review carefully.

## 15. Galaxy API Notes

Galaxy root:

- `https://galaxy.maropost.com/`

Vanilla API v2 base:

- `https://galaxy.maropost.com/api/v2`

Auth:

- Bearer token

Important endpoint categories supplied by user included:

- Addons
- AI Processing Preferences
- AI Settings
- Analytics
- Articles
- Article Revisions
- Categories
- Collections
- Comments
- Discussions
- Knowledge Bases
- Knowledge Bases Navigation
- Knowledge Categories
- Media
- Resources
- Search
- Themes
- Users
- Webhooks
- Widgets

The current `apiEndpointRegistry` is a seed subset, not a complete registry of all provided endpoints. The user pasted a long endpoint list. If continuing developer intelligence, consider expanding `apiEndpointRegistry` or storing endpoint docs from a structured OpenAPI-like source if available.

## 16. Important Constraints and Preferences

User preference:

- Finish backend foundations before frontend.
- Do not jump into artificial answer synthesis because the user asks conceptual questions.
- Keep the plan aligned with backend-first work.
- Gap detection is the most important eventual outcome, but advanced gap/content-update app can be stacked later.
- UAT evidence must be in this app, but full browser automation can be later or stacked.

Developer/project constraints from conversation:

- Use `rg` for search.
- Use `apply_patch` for file edits.
- Do not revert user changes.
- Commit completed slices.
- Avoid destructive git commands.
- Keep dev servers stopped before final.
- Network access may require approval.
- Process count warning is active; avoid unnecessary long-running exec sessions.

## 17. What Has NOT Been Built Yet

Important gaps:

1. Frontend admin console for the new backend APIs is not built yet.

2. Frontend user console/product explorer is still mostly early shell/illustrative and not fully wired to all backend endpoints.

3. Redis queue is not implemented.

4. Real vector DB/provider is not implemented.

5. Full NLP/LLM pipeline is not integrated.

6. Full multimodal processing is not implemented:
   - screenshots
   - videos
   - downloads
   - transcripts
   - image understanding

7. UAT browser automation is not implemented:
   - no Playwright crawler/login runner
   - no credential vault
   - no download capture
   - no screenshot evidence capture

8. Advanced gap analyzer/content update model is not implemented:
   - stale-vs-current article diffs
   - release-note-to-KB drift
   - auto documentation suggestions
   - writer workflow

9. Real permission/RBAC enforcement is not implemented.

10. Real auth is not implemented.

11. No test suite exists beyond TypeScript build checks.

12. API endpoint registry is incomplete compared to the full user-provided Galaxy endpoint list.

13. Release notes connector was added, but may need live ingestion and verification.

14. Product-scoped API docs were added, but existing DB data may need re-running API docs connector/pipeline to materialize new scoped artifacts.

15. Existing frontend still uses some illustrative seed data; do not assume all UI is API-backed.

## 18. Suggested Next Backend Tasks

The last sequence focused heavily on source artifact admin APIs. Good next backend tasks:

### 18.1 Add source artifact review actions audit trail

Current mapping updates store the latest mapping, but a durable admin review event/audit table for source artifact decisions would be useful.

Suggested table:

- `source_artifact_review_events`
  - id
  - artifact_id
  - previous_mapping_status
  - new_mapping_status
  - previous_product_id
  - new_product_id
  - previous_branch_id
  - new_branch_id
  - reviewed_by
  - review_note
  - created_at

Then expose:

- `GET /api/source-artifacts/:id/review-events`

### 18.2 Add artifact review queue bulk actions

There is already bulk mapping:

- `PATCH /api/source-artifacts/mappings/bulk`

But review queue would benefit from:

- bulk ignore
- bulk assign product/branch/module
- bulk mark review status
- bulk reason/note

### 18.3 Add release-note ingestion verification

Because runtime server checks were avoided after process warnings, when safe:

1. Start API once.
2. Verify connectors include release notes.
3. Run `POST /api/ingestion/plan` for source family `release-notes`.
4. Run controlled pipeline for release notes if user approves live pull.
5. Verify `/api/source-coverage/blockers`.

### 18.4 Add product-scoped API docs migration/re-run

Product-scoped API docs only affect future ingestion output. Existing DB may still have old global API artifacts. When safe:

1. Run API docs connector pipeline.
2. Verify product-scoped artifacts appear.
3. Verify source coverage blockers for API docs reduce.

### 18.5 Add connector run dry-run count estimation

Current plan endpoint does not estimate discovered artifacts. A future dry-run could use cached data or last runs to estimate expected changes.

### 18.6 Add source artifact stale/freshness admin endpoint

Useful endpoint:

- `GET /api/source-artifacts/freshness`

Grouped by:

- content changed
- version > 1
- last fetched older than threshold
- product
- branch
- connector

### 18.7 Add tests

No automated tests currently exist. Good initial tests:

- artifact mapper unit tests
- connector selection unit tests
- source artifact filter/facet query tests with a test DB or repository seam
- answer planner tests
- semantic processor tests

### 18.8 Add frontend admin source artifacts page

Once backend is considered clear enough, build frontend pages:

- Operations snapshot dashboard
- Source health dashboard
- Connector management
- Source artifact review queue
- Product knowledge view by product -> branch -> artifacts
- Truth conflicts admin page
- UAT target/journey setup page

## 19. Suggested Frontend Direction When Backend Phase Ends

Design style from user:

- Enterprise clean UI
- Dark/light mode
- graph-friendly dashboards
- fast navigation
- modular panels
- admin/user console separation

Important UX split:

Admin Console:

- ingestion runs
- connector configs
- source health
- module policies
- gap review
- UAT jobs
- truth conflicts
- audit logs
- source artifact review queue

User Console:

- documentation branches
- knowledge hub
- product overview
- explorer
- what changed
- search
- evidence view
- product-aware answers

Recommended first frontend backend-wired page:

Admin Operations Dashboard:

- call `/api/operations/snapshot`
- call `/api/source-health`
- call `/api/source-coverage/blockers`
- call `/api/source-artifacts/review-queue`

This would give immediate visibility into the real backend work.

## 20. Endpoint Inventory

Health/overview:

- `GET /health`
- `GET /api/overview`
- `GET /api/bootstrap`

Products/hierarchy:

- `GET /api/products`
- `GET /api/products/:productId`
- `PATCH /api/products/:productId`
- `PUT|PATCH /api/products/:productId/branches/:branchId`
- `PUT|PATCH /api/products/:productId/modules/:moduleId`
- `GET /api/products/:productId/knowledge`
- `GET /api/branches`

UAT:

- `GET /api/evidence/uat`
- `GET /api/uat/targets`
- `POST /api/uat/targets`
- `GET /api/uat/journeys`
- `POST /api/uat/journeys`
- `GET /api/uat/runs`
- `POST /api/uat/runs`
- `POST /api/uat/observations`

Quality/gaps/truth:

- `GET /api/quality-signals`
- `GET /api/gap-analysis`
- `POST /api/gap-analysis/run`
- `GET /api/truth/assertions`
- `GET /api/truth/conflicts`
- `PATCH /api/truth/conflicts/:id/status`
- `POST /api/truth/evaluate`

Config/connectors:

- `GET /api/endpoints`
- `GET /api/config`
- `POST /api/config`
- `GET /api/connectors`
- `POST /api/connectors`
- `PATCH /api/connectors/:connectorId`
- `GET /api/ingestion/runs`
- `GET /api/connectors/:connectorId/runs`

Source health/operations:

- `GET /api/source-coverage`
- `GET /api/source-coverage/blockers`
- `GET /api/source-health`
- `GET /api/operations/snapshot`

Source artifacts:

- `GET /api/source-artifacts`
- `GET /api/source-artifacts/review-queue`
- `GET /api/source-artifacts/facets`
- `GET /api/source-artifacts/counts`
- `GET /api/source-artifacts/mapping-counts`
- `GET /api/source-artifacts/:artifactId`
- `GET /api/source-artifacts/:artifactId/versions`
- `POST /api/source-artifacts/classify`
- `POST /api/source-artifacts/chunk`
- `PATCH /api/source-artifacts/:artifactId/mapping`
- `PATCH /api/source-artifacts/mappings/bulk`

Chunks/semantics/embeddings:

- `GET /api/chunks`
- `GET /api/semantics`
- `GET /api/semantics/counts`
- `POST /api/semantics/process`
- `GET /api/embeddings`
- `GET /api/embeddings/counts`
- `POST /api/embeddings/process`

Feature/task:

- `GET /api/features`
- `GET /api/tasks`
- `PATCH /api/features/:id/review`
- `PATCH /api/tasks/:id/review`
- `POST /api/feature-task-candidates/process`

Search/answers:

- `GET /api/search`
- `GET /api/answer-plan`
- `GET /api/answer`

Links:

- `GET /api/link-relationships`
- `GET /api/link-relationships/counts`
- `POST /api/link-relationships/build`

Ingestion:

- `POST /api/ingestion/connectors/:connectorId/discover`
- `POST /api/ingestion/connectors/:connectorId/pipeline`
- `POST /api/ingestion/plan`
- `POST /api/ingestion/discover`
- `POST /api/ingestion/pipeline`

Stacked apps:

- `GET /api/stacked-apps`

## 21. Current API Query Examples

Review queue:

```bash
curl -sS "http://127.0.0.1:4320/api/source-artifacts/review-queue?limit=25"
```

Retail Express help artifacts:

```bash
curl -sS "http://127.0.0.1:4320/api/source-artifacts?productId=retail-express&branchId=help-articles&limit=25"
```

Search artifacts:

```bash
curl -sS "http://127.0.0.1:4320/api/source-artifacts?q=reports&productId=retail-express&limit=25"
```

Facets for a product:

```bash
curl -sS "http://127.0.0.1:4320/api/source-artifacts/facets?productId=retail-express"
```

Operations snapshot:

```bash
curl -sS "http://127.0.0.1:4320/api/operations/snapshot"
```

Ingestion dry-run plan:

```bash
curl -sS -X POST "http://127.0.0.1:4320/api/ingestion/plan" \
  -H "content-type: application/json" \
  -d '{"sourceFamilies":["api-docs"],"productIds":["retail-express"]}'
```

Targeted API docs pipeline:

```bash
curl -sS -X POST "http://127.0.0.1:4320/api/ingestion/pipeline" \
  -H "content-type: application/json" \
  -d '{"sourceFamilies":["api-docs"],"productIds":["retail-express"]}'
```

Do not run live ingestion without confirming the user wants to pull/update data.

## 22. Verification History

Frequently verified command:

```bash
npm run build
```

This passed after all recent commits.

Earlier runtime checks verified:

- API health on Postgres.
- connectors visible.
- source artifacts endpoints.
- source health.
- operations snapshot.
- source coverage blockers.

Recent slices avoided runtime server startup due to open process warnings. If a future agent wants runtime checks, first deal with process pressure.

## 23. Practical Advice for the Next Agent

1. Start by reading:
   - `HANDOVER.md`
   - `README.md`
   - `packages/core/src/types.ts`
   - `packages/core/src/seed.ts`
   - `services/api/src/server.ts`
   - `services/api/src/repository.ts`

2. Run:

```bash
git status --short
npm run build
```

3. Avoid starting dev servers unless needed. If you do:

```bash
PORT=4320 npm run dev:api
```

Then stop it before final response.

4. Do not run live Galaxy ingestion without user confirmation.

5. Do not change product vision to chatbot. Keep Product Knowledge Operating System framing.

6. Continue backend-first unless user explicitly asks to move to frontend.

7. Commit completed slices with focused commit messages.

8. Keep edits narrow. The repo is small but the domain model is growing quickly.

## 24. Best Immediate Next Step Recommendation

Best next backend task:

Add a durable source artifact review event/audit trail.

Why:

- The review queue and mapping update APIs now exist.
- Admins can change mappings.
- The system needs governance and traceability for who changed what and why.
- This aligns with the product principle: evidence and truth governance.

Suggested commit:

`feat: add source artifact review audit trail`

Suggested implementation:

1. Add table to `db/schema.sql`:
   - `source_artifact_review_events`

2. Add type to `packages/core/src/types.ts`:
   - `SourceArtifactReviewEventRecord`

3. In `repository.updateSourceArtifactMapping` and bulk mappings, record events.

4. Add route:
   - `GET /api/source-artifacts/:id/review-events`

5. Optional:
   - include latest review event in review queue items later.

Second-best next task:

Start wiring frontend admin operations dashboard against:

- `/api/operations/snapshot`
- `/api/source-health`
- `/api/source-coverage/blockers`
- `/api/source-artifacts/review-queue`

But only do this if user agrees backend is sufficiently ready to move frontend.

