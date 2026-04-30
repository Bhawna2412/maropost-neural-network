# Maropost Neural Network — Agent Handover

Last updated: 2026-04-30 (session 2)

This handover is written for a coding agent taking over the build. It captures product vision, current repo state, every implemented capability, architectural decisions, and the recommended next steps.

---

## 1. Product Identity

**Project name:** Maropost Neural Network
**What it is:** A Product Knowledge Operating System — not a chatbot, not documentation search.

The system is the internal product brain for Maropost. It answers:
- What exists, where it exists, what changed, what is outdated
- What is connected, what evidence proves it, where the gaps are
- Which source is authoritative for each kind of claim

**North Star:** Every product, module, feature, source, change, and gap — with evidence.

**Never pivot to chatbot framing.** Evidence-first. Lineage-preserved. Role-aware. Relationship-stored.

---

## 2. Ontology Spine

```
Maropost → Product → Branch → Module → Feature → Task → Folder → Article → Section → Chunk → Evidence → Truth
```

Six active products:
- Commerce Cloud, Marketing Cloud, Merchandising Cloud, Service Cloud, Neto by Maropost, Retail Express by Maropost

Five hidden shells (admin-only):
- Da Vinci AI, InboxAware, JetSend, Retail Cloud, Category X

Seven universal branches per product (42 total connectors):
1. Help Articles (Tier 1)
2. Release Notes (Tier 2)
3. API Documentation (Tier 1)
4. Resources & Blogs (Tier 4)
5. Community Discussions (Tier 4)
6. Product Ideas (Tier 4)
7. Training Videos (Tier 1)

Nine user roles: merchant, store-staff, admin, developer, support-agent, technical-writer, product-manager, customer-success, future-customer

---

## 3. Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19 + Vite 7 + TypeScript 5.8 + Lucide icons |
| Backend | Node.js + TypeScript, native `node:http` (no framework) |
| Database | PostgreSQL 27-table schema |
| Search | Local hybrid: text + semantic + local embeddings + answer plan scoring |
| Package manager | npm workspaces (monorepo) |

**Monorepo layout:**
```
apps/web/src/          — React frontend
packages/core/src/     — Shared TypeScript types + seed data
services/api/src/      — Node.js API server
db/schema.sql          — PostgreSQL schema (452 lines)
scripts/               — smoke-test.ts
.planning/             — ARCHITECTURE.md, ROADMAP.md, REQUIREMENTS.md
```

**Run locally:**
```bash
npm install
cp .env.example .env      # set GALAXY_BEARER_TOKEN
npm run db:up             # Docker Postgres on port 5433
# Terminal 1:
npm run dev:api            # API on http://127.0.0.1:4310
# Terminal 2:
npm run dev                # Vite on http://127.0.0.1:5173
# Run smoke tests (with API running):
npm run smoke-test
```

**Key env vars:**
```
PORT=4310
DATABASE_URL=postgres://maropost:maropost_local_password@127.0.0.1:5433/maropost_neural_network
GALAXY_BEARER_TOKEN=<token>
VITE_API_BASE_URL=http://127.0.0.1:4310
ADMIN_TOKEN=<optional — enforces auth on write endpoints when set>
```

---

## 4. Complete Git History (most recent first)

```
77fc5a9  feat: multi-view frontend — admin console, search/answer, connectors, gap analysis, governance
092e367  feat: UAT automation preparation and governance audit layer
cb07864  feat: add backend smoke/regression test script (scripts/smoke-test.ts)
5d939e9  feat: backend API hardening — auth middleware, sendError helper, pagination meta, moduleId wiring
7a2c7a2  feat: search plan scoring, gap analysis v2, relationship enrichment, feature promotion
54abe4b  feat: add artifact review audit trail
c703612  docs: add agent handover
39547f7  feat: add source artifact review queue
... (earlier commits — full foundation)
```

---

## 5. Backend — Fully Implemented

### API Server (`services/api/src/server.ts`, ~1250 lines)

**Response conventions (established this session):**
- Errors: `{ error: string, code: string, details?: unknown }` via `sendError()`
- Paginated lists: `{ items: T[], meta: { offset, limit, count, hasMore } }` via `paginated()`
- Auth: `ADMIN_TOKEN` env var gates write endpoints via `isAuthorised()` middleware (open in dev when unset)

**All API routes:**

| Method | Path | Description |
|--------|------|-------------|
| GET | /health | Server health + product summary |
| GET | /api/bootstrap | Full state for frontend seed fallback |
| GET | /api/overview | Product summary |
| GET | /api/products | All products |
| GET | /api/products/:id | Single product |
| GET | /api/products/:id/knowledge | Product knowledge grouping |
| PATCH | /api/products/:id | Update product shell |
| PATCH | /api/products/:productId/branches/:branchId | Update branch config |
| GET | /api/branches | All branches |
| GET | /api/modules | All modules |
| GET | /api/modules/:productId/:moduleId | Single module |
| GET | /api/evidence/uat | UAT evidence records |
| GET | /api/uat/targets | UAT target configs |
| POST | /api/uat/targets | Create/update UAT target |
| GET | /api/uat/journeys | UAT journeys |
| POST | /api/uat/journeys | Create/update UAT journey |
| PATCH | /api/uat/journeys/:id/browser-payload | Update browser steps + automation status |
| GET | /api/uat/runs | UAT runs |
| POST | /api/uat/runs | Create UAT run |
| POST | /api/uat/observations | Record UAT observation (with modality) |
| GET | /api/quality-signals | Knowledge quality signals |
| GET | /api/endpoints | API endpoint registry |
| GET | /api/source-coverage | Coverage matrix |
| GET | /api/source-coverage/blockers | Coverage blockers |
| GET | /api/source-health/:connectorId | Connector health |
| GET | /api/connectors | All connector configs |
| PATCH | /api/connectors/:id | Update connector (records audit event) |
| GET | /api/connectors/:id/audit-events | Connector change history |
| GET | /api/configs | Managed configs |
| POST | /api/configs | Upsert managed config (records audit event) |
| GET | /api/configs/:id/audit-events | Config change history |
| GET | /api/governance/audit-events | Global audit log (filter: entityType) |
| GET | /api/operations/snapshot | Readiness snapshot |
| GET | /api/source-artifacts?offset&limit | Paginated artifacts |
| GET | /api/source-artifacts/review-queue | Review queue with facets |
| GET | /api/source-artifacts/facets | Facet counts |
| GET | /api/source-artifacts/counts | Artifact counts by type |
| GET | /api/source-artifacts/mapping-counts | Counts by mapping status |
| GET | /api/source-artifacts/:id | Single artifact |
| PATCH | /api/source-artifacts/:id/mapping | Update artifact mapping (with audit) |
| PATCH | /api/source-artifacts/mappings/bulk | Bulk mapping update |
| GET | /api/source-artifacts/:id/review-events | Artifact review audit trail |
| GET | /api/source-artifacts/:id/versions | Artifact version history |
| POST | /api/source-artifacts/classify | Run artifact classifier |
| POST | /api/source-artifacts/chunk | Chunk mapped artifacts |
| GET | /api/chunks | Recent chunks |
| GET | /api/semantics | Chunk semantics |
| GET | /api/semantics/counts | Semantic processing counts |
| POST | /api/semantics/process | Run semantic processor |
| GET | /api/embeddings | Chunk embeddings |
| GET | /api/embeddings/counts | Embedding counts |
| POST | /api/embeddings/process | Run embedding processor |
| GET | /api/features?offset&limit&status&productId&moduleId | Paginated feature candidates |
| PATCH | /api/features/:id/review | Review feature candidate (verify/reject) |
| GET | /api/tasks?offset&limit&status&productId&moduleId | Paginated task candidates |
| PATCH | /api/tasks/:id/review | Review task candidate |
| POST | /api/feature-task-candidates/process | Run candidate extractor |
| GET | /api/search?q&productId&branchId&moduleId&role&limit | Hybrid search |
| GET | /api/answer-plan?q&productId&role | Answer plan only |
| GET | /api/answer?q&productId&branchId&moduleId&role&limit | Full cited answer |
| GET | /api/link-relationships | Relationship records |
| GET | /api/link-relationships/counts | Counts by type |
| POST | /api/link-relationships/build | Rebuild link graph |
| POST | /api/gap-analysis/run | Run gap analysis |
| POST | /api/truth/evaluate | Run truth governance |
| GET | /api/ingestion/runs | Ingestion run history |
| POST | /api/ingestion/plan | Plan ingestion pipeline |
| POST | /api/ingestion/discover | Run connector discovery |
| POST | /api/ingestion/pipeline | Full ingestion pipeline |
| POST | /api/ingestion/connectors/:id/discover | Single connector discovery |
| POST | /api/ingestion/connectors/:id/pipeline | Single connector full pipeline |
| GET | /api/stacked-apps | Stacked app registry |

### Repository (`services/api/src/repository.ts`, ~4900 lines)

**Key methods added/updated this session:**

- `searchChunks()` — now accepts `moduleId`, `answerPlan`; applies branch priority weights from plan, module boost (+1.2), intent alignment (+0.6), verified feature/task boost (+1.5×); `scoreBreakdown` includes `plan` component
- `answerQuestion()` — computes plan first, infers top module, passes both into searchChunks
- `runGapAnalysis()` — four new signal types: release-note-vs-help staleness, verified features with no UAT, tier-1 vs tier-4 intent divergence, tier-4-only coverage
- `buildLinkGraphFromArtifacts()` — `relationshipTypeForUrl()` now emits `cross_product_dependency` and `module_dependency`; adds release-note→help staleness edges with time-decayed confidence
- `materializeVerifiedFeature/Task()` — stamps `verified_features`/`verified_tasks` JSONB columns in `chunk_semantics` via `ALTER TABLE IF NOT EXISTS`
- `recordGovernanceAudit()` — creates `governance_audit_events` table on demand, records every config/connector change
- `getGovernanceAuditEvents()` — filtered retrieval of audit events
- `upsertUatJourney()` — supports `browserPayload` (UatBrowserStep[]) and `automationStatus`
- `upsertUatTarget()` — supports `credentialSchema` (UatCredentialSchema)
- `createUatObservation()` — supports `modality` (UatEvidenceModality)

### Types (`packages/core/src/types.ts`)

**New types added this session:**
- `UatBrowserStep` — browser automation step (action, selector, value, waitMs, expectedResult)
- `UatCredentialSchema` — structured credential config (refType, ref, field selectors, scope)
- `UatEvidenceModality` — evidence capture metadata (screenshotUrl, videoUrl, downloadRef, extractedText)
- `GovernanceAuditEvent` — audit record (entityType, changedBy, changeNote, previousValue, newValue)

**Existing types updated:**
- `UatJourneyRecord` — added `browserPayload`, `automationStatus`
- `UatTargetConfigRecord` — added `credentialSchema`
- `UatEvidenceRecord` — added `modality`

---

## 6. Frontend — Fully Implemented

### Architecture

Single `App.tsx` shell + six view components + shared types file.

```
apps/web/src/
  App.tsx                    — Shell: view state, seed data, API hooks, sidebar nav
  appTypes.ts                — Shared AppData interface (avoids duplicate-type TS error)
  views/
    OverviewView.tsx          — Metrics, products, artifacts, coverage, pipeline panels
    AdminConsoleView.tsx      — 4-tab admin dashboard
    SearchView.tsx            — Answer plan + cited answer + chunks
    ConnectorsView.tsx        — Connector status, pipeline, runs, audit
    GapAnalysisView.tsx       — Gap signals, run analysis, filters
    GovernanceView.tsx        — Audit log with diff blocks
  components/
    MetricTile.tsx            — Metric card (unchanged)
    Panel.tsx                 — Panel wrapper (unchanged)
    ProductCard.tsx           — Product card (unchanged)
    StatusBadge.tsx           — Color-coded status badge (new)
  styles/main.css             — All styles, no external framework
```

**Navigation:** Sidebar buttons set `activeView` state. Views: `overview | admin | search | connectors | gap-analysis | governance`.

**Seed fallback:** If API is unreachable, all views fall back to seed data from `knowledgeSeed.ts`. Bootstrap endpoint populates live data on connect.

### AdminConsoleView tabs

| Tab | Data source | Actions |
|-----|------------|---------|
| Operations | GET /api/operations/snapshot | Read-only readiness cards |
| Review Queue | GET /api/source-artifacts/review-queue | Map / Ignore per artifact |
| Features & Tasks | GET /api/features + /api/tasks | Verify / Reject per candidate |
| Source Health | GET /api/source-coverage | Read-only coverage grid |

### SearchView

Calls `GET /api/answer` → renders: answer plan (intent badge, source priority bars, inferred modules), cited answer with confidence meter, citation cards, collapsible supporting chunks with score breakdown bars.

### Pagination

API returns `{ items, meta: { offset, limit, count, hasMore } }` for `/api/source-artifacts`, `/api/features`, `/api/tasks`. All frontend consumers read `.items`.

---

## 7. Database Schema

27 tables. Key ones:

| Table | Purpose |
|-------|---------|
| products | Product shells + visibility |
| product_branches | Branch templates per product |
| product_modules | Module definitions |
| product_features | Feature candidates |
| product_tasks | Task candidates |
| connector_configs | Ingestion connector configs |
| ingestion_runs | Ingestion run history |
| source_artifacts | Raw ingested content |
| source_artifact_versions | Immutable version history |
| artifact_chunks | Chunked text units |
| chunk_semantics | Semantic processing results (now includes `verified_features`, `verified_tasks` JSONB cols added lazily) |
| chunk_embeddings | Local embedding vectors |
| evidence_records | Canonical evidence units |
| uat_evidence_records | UAT observation records (now has `modality` JSONB col) |
| uat_target_configs | UAT target configs (now has `credential_schema` JSONB col) |
| uat_journeys | UAT journey definitions (now has `browser_payload`, `automation_status` cols) |
| uat_runs | UAT execution runs |
| knowledge_nodes | Link graph nodes |
| relationship_records | Link graph edges |
| knowledge_quality_signals | Gap / quality signals |
| truth_assertions | Governed truth records |
| truth_conflicts | Conflicting claims |
| managed_config_records | Admin-managed configuration |
| governance_audit_events | Config + connector change history (created on first write) |
| source_artifact_review_events | Artifact mapping audit trail |

**Schema additions this session (via ALTER TABLE IF NOT EXISTS — no migration needed):**
- `chunk_semantics.verified_features JSONB`
- `chunk_semantics.verified_tasks JSONB`
- `uat_evidence_records.modality JSONB`
- `uat_target_configs.credential_schema JSONB`
- `uat_journeys.browser_payload JSONB`
- `uat_journeys.automation_status TEXT`
- `governance_audit_events` table (full CREATE TABLE IF NOT EXISTS)

---

## 8. Smoke Tests

Run with: `npm run smoke-test` (API server must be running)

Covers: health, bootstrap, products, source artifacts, search/answer (including 400 validation), ingestion plan, bulk mapping review, features/tasks, gap analysis, link graph, operations snapshot, truth governance, error shapes.

File: `scripts/smoke-test.ts`

---

## 9. What's NOT Yet Done

### Intelligence layer (future stacked apps)
- Real vector embeddings (currently local deterministic only — no OpenAI/Cohere)
- Redis async queue (ingestion is synchronous)
- Multimodal intake (OCR, video transcripts, image analysis)
- Actual browser automation for UAT (infrastructure is ready; execution engine is not)
- Rich answer synthesis / cross-source reasoning

### Frontend polish
- Config management UI (draft/publish workflow — backend exists, no UI)
- Truth conflict resolution UI (table exists, no frontend)
- Design token editor
- Feature/task detail view (drill into evidence, related chunks, truth assertions)
- Pagination UI (load more buttons in overflow lists)
- UAT journey editor (browser step builder)
- Product explorer drill-down (product → branch → article → chunk)

### Production hardening
- Real RBAC (currently just `ADMIN_TOKEN` single-token stub)
- Structured logging + alerting
- Freshness SLA tracking
- Circuit breakers / retry policies
- Config export/import

---

## 10. Critical Principles (never violate)

1. **Product Knowledge Operating System** — never pivot to chatbot framing
2. **Evidence-first** — every answer traceable to a source
3. **Lineage preservation** — ontology spine through all processing
4. **Role-awareness** — same feature, different answer by role
5. **Relationship storage** — no plain URL fields; use graph records
6. **Truth governance** — confidence logic, conflict detection, admin approval
7. **Stacked ecosystem** — core app is the substrate; gap intelligence, UAT automation, AI copilot are future stacked apps

---

## 11. Recommended Next Steps (priority order)

1. **Config management UI** — wire the draft/publish config workflow to `AdminConsoleView` (backend fully ready)
2. **Truth conflict resolution UI** — surface `truth_conflicts` table with admin resolve/dismiss actions
3. **Feature/task detail drill-down** — click a verified feature → see its evidence chunks, UAT records, truth assertions
4. **Pagination UI** — load-more buttons in OverviewView artifact list and admin review queue
5. **Real embedding provider** — replace `buildLocalTextEmbedding()` with OpenAI/Cohere call; store real vectors in `chunk_embeddings`
6. **Product explorer** — drill-down from product → branch → folder → article → chunk with breadcrumb nav
7. **UAT journey editor** — visual step builder for `browserPayload` (uses the `UatBrowserStep` type already in place)
8. **Redis queue** — decouple ingestion from processing; add retry/DLQ
