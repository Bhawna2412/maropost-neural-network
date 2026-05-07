# Roadmap: Maropost Neural Network

**Created:** 2026-04-28
**Updated:** 2026-05-07 (implementation status, continuation handoff, release-gate closeout pass)
**Granularity:** Coarse
**Requirements covered:** 118/118 (mapped to phases; verification status is tracked in `REQUIREMENTS.md` as Pending/Partial/Verified)

**Continuation:** Executable verification and stabilization tasks live in [.planning/EXECUTION-HANDOFF.md](./EXECUTION-HANDOFF.md). Phases 2–6 include **prototype or partial implementations** in the repo; roadmap success criteria are **not** waived until exercised and signed off through that handoff.

## Phase Overview

| Phase | Name | Goal | Requirements | UI hint |
|-------|------|------|--------------|---------|
| 1 | Product Shell | Establish the React/Vite product shell, Galaxy root, verified product hubs, six products, universal branches, modules, features, tasks, role/source semantics, Vanilla API v2 registry seed, managed configuration foundation, product overview pages, and base link graph schema. | SHELL-01..SHELL-06, FTI-01..FTI-04, ROLE-01, SRCSEM-01..SRCSEM-02, LINK-01..LINK-05, GAL-01..GAL-04, API-01..API-02, SYS-01, SYS-06 | yes |
| 2 | Recursive Hierarchy And Ingestion | Build connector configuration, event-driven ingestion, Galaxy branch hub discovery, Vanilla API hierarchy/content/media ingestion, immutable raw payloads, artifact normalization, UAT evidence records, multimodal section/chunk pipeline, feature/task inference, embeddings, module mapping, and link extraction. | FTI-05, LINK-06..LINK-09, GAL-05..GAL-06, API-03..API-06, API-08, NLP-03..NLP-07, UATE-01..UATE-05, ING-01..ING-07, PIPE-01..PIPE-08 | yes |
| 3 | Search And Explorer | Enable hierarchy exploration, feature/task search, multimodal intent routing, role-aware retrieval, UAT evidence views, link-aware navigation, citation-backed results, product-aware answer generation, and answer feedback. | FTI-07, ROLE-02..ROLE-04, LINK-11, NLP-01..NLP-02, NLP-08, UATE-08, SRCH-01..SRCH-06 | yes |
| 4 | Full Connector Suite And Admin Console | Expand to all branch types and provide admin workflows for connectors, managed data/configuration, design governance, ingestion runs, API/governance signal intake, feature/task correction, link verification, source health, RBAC separation, and retries. | FTI-06, ROLE-06, LINK-12, API-07, SYS-02..SYS-05, SYS-08..SYS-09, ADMIN-01..ADMIN-05 | yes |
| 5 | Knowledge Quality Signals And Ecosystem Readiness | Produce knowledge quality signals, candidate stale/missing coverage indicators, feedback signals, and integration-ready outputs for future stacked gap intelligence and content update apps. | FTI-08, ROLE-05, LINK-10, SRCH-08 | yes |
| 6 | Truth Governance And Observability | Implement confidence logic, evidence ranking, module policies, conflict resolution, resolved truth records, UAT evidence controls, configuration versioning/export, audit logs, SLAs, structured logging, and alerting. | CONF-01..CONF-06, SRCH-07, UATE-06..UATE-07, SYS-07, SYS-10, ADMIN-06, TRUTH-01..TRUTH-05, OBS-01..OBS-04 | yes |

## Phase Details

### Phase 1: Product Shell

**Implementation status:** Present in codebase; treat as **implemented—under validation** until Workstream 1 checks in [.planning/EXECUTION-HANDOFF.md](./EXECUTION-HANDOFF.md) pass (products/hubs, link graph rebuild behavior, managed config).

**Goal:** Establish the React/Vite product shell, Galaxy root, verified product hubs, six products, universal branches, modules, features, tasks, role/source semantics, Vanilla API v2 registry seed, managed configuration foundation, product overview pages, and base link graph schema.

**Requirements:** SHELL-01, SHELL-02, SHELL-03, SHELL-04, SHELL-05, SHELL-06, FTI-01, FTI-02, FTI-03, FTI-04, ROLE-01, SRCSEM-01, SRCSEM-02, LINK-01, LINK-02, LINK-03, LINK-04, LINK-05, GAL-01, GAL-02, GAL-03, GAL-04, API-01, API-02, SYS-01, SYS-06

**Success Criteria:**
1. React + Vite + TypeScript app runs with enterprise clean layout, dark/light readiness, fast navigation, and modular dashboard panels.
2. Postgres schema supports Galaxy root, products, branches, modules, features, tasks, sections, roles, source purposes, and product/branch health placeholders.
3. Product overview API returns all six products with branch template metadata.
4. User can view six product cards and navigate to individual product pages.
5. Product pages show branch cards, module structure, and initial source health placeholders.
6. Link relationship schema exists with `from_node`, `to_node`, `relationship_type`, `source`, `confidence`, `created_at`, and `last_verified_at`.
7. Product root hub links and branch hub links are stored as typed graph relationships.
8. Feature and task records exist as first-class graph nodes beneath modules.
9. Source purpose metadata exists for all source families.
10. Product hub seeds include valid Galaxy URLs for all six primary products, including `neto-by-maropost` and `retail-express`.
11. Legacy `/categories/retail-cloud` is tracked separately from Retail Express.
12. Vanilla API v2 base URL, Bearer auth model, endpoint registry, endpoint groups, and endpoint ownership metadata are seeded.
13. Foundational configuration tables distinguish admin-managed settings from code-level platform behavior.

**Dependencies:** None.

### Phase 2: Recursive Hierarchy And Ingestion

**Goal:** Build connector configuration, event-driven ingestion, Galaxy branch hub discovery, Vanilla API hierarchy/content/media ingestion, immutable raw payloads, artifact normalization, UAT evidence records, multimodal section/chunk pipeline, feature/task inference, embeddings, module mapping, and link extraction.

**Requirements:** FTI-05, LINK-06, LINK-07, LINK-08, LINK-09, GAL-05, GAL-06, API-03, API-04, API-05, API-06, API-08, NLP-03, NLP-04, NLP-05, NLP-06, NLP-07, UATE-01, UATE-02, UATE-03, UATE-04, UATE-05, ING-01, ING-02, ING-03, ING-04, ING-05, ING-06, ING-07, PIPE-01, PIPE-02, PIPE-03, PIPE-04, PIPE-05, PIPE-06, PIPE-07, PIPE-08

**Success Criteria:**
1. Admin can configure connector instances by product and branch.
2. At least one Galaxy Help connector can recursively ingest a real product hierarchy and preserve folder/article/category paths.
3. Raw payloads, canonical artifacts, artifact versions, chunks, embeddings, and module mappings are stored separately.
4. Queue events decouple connector fetches from processing workers.
5. Processing failures support retry, dead letter review, and circuit breaker protection.
6. Product hierarchy explorer can drill down from product to folder to article to chunk.
7. Canonical URLs, related article links, module-to-module links, release note links, training links, and API documentation links are captured as graph relationship records.
8. Enrichment can infer feature and task candidates from headings, UI labels, category paths, release changes, API endpoints, and training content.
9. Product hub widgets and Galaxy navigation payload are parsed to discover branch hub, support/status, featured article, discussion, idea, resource, training, API, and release-note links.
10. Vanilla API v2 connectors ingest categories, knowledge-base navigation, articles, revisions, related articles, discussions, comments, ideas, media, scrape outputs, and API endpoint documentation where available.
11. Link, image/screenshot, video/transcript, and conversation inputs normalize into modality-aware artifacts, chunks, evidence records, and graph relationships.
12. UAT/product-observation evidence records store structured behavior proof with product, module, feature, task, role, UI path, environment, build/version, modality, extraction, freshness, confidence, and citation metadata.

**Dependencies:** Phase 1.

### Phase 3: Search And Explorer

**Goal:** Enable hierarchy exploration, feature/task search, multimodal intent routing, role-aware retrieval, UAT evidence views, link-aware navigation, citation-backed results, product-aware answer generation, and answer feedback.

**Requirements:** FTI-07, ROLE-02, ROLE-03, ROLE-04, LINK-11, NLP-01, NLP-02, NLP-08, UATE-08, SRCH-01, SRCH-02, SRCH-03, SRCH-04, SRCH-05, SRCH-06

**Success Criteria:**
1. User can search indexed chunks with product, branch, module, evidence tier, and freshness filters.
2. Search combines vector retrieval with metadata filters and keyword matching.
3. Results show citations, source links, confidence, evidence tier, and module tags.
4. Product-aware answer endpoint uses intent routing before retrieval.
5. Answers include inline citations, supporting chunks, confidence meter, and source trail.
6. User-facing product, article, search, and answer surfaces can show suggested next-step links from trusted relationships.
7. Search and answers can resolve user questions by feature and task.
8. Developer questions prioritize API docs; merchant/store staff questions prioritize steps, UI paths, permissions, expected results, and common errors.
9. User requests can include text, links, screenshots/images, videos, and conversation context.
10. Multimodal evidence citations preserve source trail, modality, evidence tier, and uncertainty.
11. Admin and permitted user evidence views can expose UAT/product-observation evidence alongside help, release, API, training, community, and idea evidence.

**Dependencies:** Phase 2.

### Phase 4: Full Connector Suite And Admin Console

**Goal:** Expand to all branch types and provide admin workflows for connectors, managed data/configuration, design governance, ingestion runs, API/governance signal intake, feature/task correction, link verification, source health, RBAC separation, and retries.

**Requirements:** FTI-06, ROLE-06, LINK-12, API-07, SYS-02, SYS-03, SYS-04, SYS-05, SYS-08, SYS-09, ADMIN-01, ADMIN-02, ADMIN-03, ADMIN-04, ADMIN-05

**Success Criteria:**
1. Connector dashboard represents the 6 products x 7 branches model.
2. Admin can inspect connector status, credentials state, last sync, next sync, success rate, schedules, and manual triggers.
3. Ingestion run screens show stage progress, artifacts processed, chunks created, embeddings generated, and errors.
4. Source health dashboard exposes freshness, failures, duplicates, unmapped content, and weak mappings by product/branch/module.
5. RBAC separates admin console workflows from user console workflows.
6. Admin can inspect, verify, downgrade, or remove link relationships and see relationship confidence and last verification status.
7. Admin can inspect and correct feature, task, UI path, and known-gap mappings.
8. Admin can inspect API/search/tag/audit/webhook/job/analytics/report metadata used for governance and source health where authorized.
9. Admin can manage products, branches, modules, roles, source rules, connector policies, navigation, dashboard panels, saved views, and user-console visibility without code changes.
10. Admin can manage design tokens, light/dark mode settings, status colors, density, chart palettes, and product/branch visual identity within platform guardrails.
11. Admin can draft and preview configuration or design changes before publishing.

**Dependencies:** Phase 2; can run partly in parallel with Phase 3 after ingestion primitives exist.

### Phase 5: Knowledge Quality Signals And Ecosystem Readiness

**Goal:** Produce knowledge quality signals, candidate stale/missing coverage indicators, feedback signals, and integration-ready outputs for future stacked gap intelligence and content update apps.

**Requirements:** FTI-08, ROLE-05, LINK-10, SRCH-08

**Success Criteria:**
1. System emits search no-result, low-confidence answer, negative feedback, stale evidence, weak mapping, and unmapped content signals with product/module/feature/task context.
2. Technical writer workflows can inspect stale-coverage and missing-coverage candidates without requiring a full advanced gap workbench in the core app.
3. Cross-product dependency links and relationship confidence are available as structured inputs for future gap intelligence.
4. Evidence, claims, release events, UAT observations, and source health records are shaped so a stacked gap app can consume them without re-ingesting core knowledge.
5. The core app remains the enhanced, layered Maropost knowledge substrate while advanced gap scoring, content conflict analysis, and update workflows are deferred to stacked applications.
6. Core exposes stable integration feeds/aliases for stacked apps (`/api/quality-signals`, `/api/gap-analysis/signals`, `/api/knowledge-quality/signals`) without promising full stacked-app remediation UX in-core.

**Dependencies:** Phases 2-4.

### Phase 6: Truth Governance And Observability

**Goal:** Implement confidence logic, evidence ranking, module policies, conflict resolution, resolved truth records, UAT evidence controls, configuration versioning/export, audit logs, SLAs, structured logging, and alerting.

**Requirements:** CONF-01, CONF-02, CONF-03, CONF-04, CONF-05, CONF-06, SRCH-07, UATE-06, UATE-07, SYS-07, SYS-10, ADMIN-06, TRUTH-01, TRUTH-02, TRUTH-03, TRUTH-04, TRUTH-05, OBS-01, OBS-02, OBS-03, OBS-04

**Success Criteria:**
1. Evidence ranking combines source authority, source purpose, freshness, module/feature/task match, semantic similarity, role fit, and conflict status.
2. Module policies control which evidence is valid for each product/module.
3. Conflict detector flags contradictory chunks from different source types for admin review.
4. Admin conflict workflow writes governance resolutions and resolved truth records with audit trail.
5. Confidence logic marks high, medium, low, conflict, and uncertain answers using evidence composition rules.
6. Answers refuse or mark unsupported claims when evidence is insufficient.
7. Observability tracks freshness SLAs, pipeline SLAs, queue depth, errors, retries, dead letters, circuit breakers, structured logs, and alert escalation.
8. Configuration and design changes are versioned, audited, diffable, reversible, and exportable/importable for environment promotion.
9. UAT evidence permissions, redaction, retention, export controls, freshness states, and review states are governed.

**Dependencies:** Phases 1-5.

## Coverage Validation

All 118 v1 requirements are mapped to exactly one phase.

---
*Roadmap created: 2026-04-28. Implementation status note added 2026-05-07.*
