# Roadmap: Maropost Neural Network

**Created:** 2026-04-28
**Updated:** 2026-04-28 after architecture refinement
**Granularity:** Coarse
**Requirements covered:** 51/51

## Phase Overview

| Phase | Name | Goal | Requirements | UI hint |
|-------|------|------|--------------|---------|
| 1 | Product Shell | Establish the React/Vite product shell, Galaxy root, six products, universal branches, modules, and product overview pages. | SHELL-01, SHELL-02, SHELL-03, SHELL-04, SHELL-05, SHELL-06 | yes |
| 2 | Recursive Hierarchy And Ingestion | Build connector configuration, event-driven ingestion, immutable raw payloads, artifact normalization, chunking, embeddings, and module mapping. | ING-01..ING-07, PIPE-01..PIPE-08 | yes |
| 3 | Search And Explorer | Enable hierarchy exploration, hybrid search, citation-backed results, product-aware answer generation, and answer feedback. | SRCH-01, SRCH-02, SRCH-03, SRCH-04, SRCH-05, SRCH-06 | yes |
| 4 | Full Connector Suite And Admin Console | Expand to all branch types and provide admin workflows for connectors, ingestion runs, source health, RBAC separation, and retries. | ADMIN-01, ADMIN-02, ADMIN-03, ADMIN-04, ADMIN-05 | yes |
| 5 | Gap Analyzer And Drift Detection | Detect stale, missing, weak, or inaccurate knowledge from release notes, KB claims, freshness drift, and user interaction signals. | SRCH-08, GAP-01..GAP-07 | yes |
| 6 | Truth Governance And Observability | Implement evidence ranking, module policies, conflict resolution, resolved truth records, audit logs, SLAs, structured logging, and alerting. | SRCH-07, ADMIN-06, TRUTH-01..TRUTH-05, OBS-01..OBS-04 | yes |

## Phase Details

### Phase 1: Product Shell

**Goal:** Establish the React/Vite product shell, Galaxy root, six products, universal branches, modules, and product overview pages.

**Requirements:** SHELL-01, SHELL-02, SHELL-03, SHELL-04, SHELL-05, SHELL-06

**Success Criteria:**
1. React + Vite + TypeScript app runs with enterprise clean layout, dark/light readiness, fast navigation, and modular dashboard panels.
2. Postgres schema supports Galaxy root, products, branches, modules, and product/branch health placeholders.
3. Product overview API returns all six products with branch template metadata.
4. User can view six product cards and navigate to individual product pages.
5. Product pages show branch cards, module structure, and initial source health placeholders.

**Dependencies:** None.

### Phase 2: Recursive Hierarchy And Ingestion

**Goal:** Build connector configuration, event-driven ingestion, immutable raw payloads, artifact normalization, chunking, embeddings, and module mapping.

**Requirements:** ING-01, ING-02, ING-03, ING-04, ING-05, ING-06, ING-07, PIPE-01, PIPE-02, PIPE-03, PIPE-04, PIPE-05, PIPE-06, PIPE-07, PIPE-08

**Success Criteria:**
1. Admin can configure connector instances by product and branch.
2. At least one Galaxy Help connector can recursively ingest a real product hierarchy and preserve folder/article/category paths.
3. Raw payloads, canonical artifacts, artifact versions, chunks, embeddings, and module mappings are stored separately.
4. Queue events decouple connector fetches from processing workers.
5. Processing failures support retry, dead letter review, and circuit breaker protection.
6. Product hierarchy explorer can drill down from product to folder to article to chunk.

**Dependencies:** Phase 1.

### Phase 3: Search And Explorer

**Goal:** Enable hierarchy exploration, hybrid search, citation-backed results, product-aware answer generation, and answer feedback.

**Requirements:** SRCH-01, SRCH-02, SRCH-03, SRCH-04, SRCH-05, SRCH-06

**Success Criteria:**
1. User can search indexed chunks with product, branch, module, evidence tier, and freshness filters.
2. Search combines vector retrieval with metadata filters and keyword matching.
3. Results show citations, source links, confidence, evidence tier, and module tags.
4. Product-aware answer endpoint uses intent routing before retrieval.
5. Answers include inline citations, supporting chunks, confidence meter, and source trail.

**Dependencies:** Phase 2.

### Phase 4: Full Connector Suite And Admin Console

**Goal:** Expand to all branch types and provide admin workflows for connectors, ingestion runs, source health, RBAC separation, and retries.

**Requirements:** ADMIN-01, ADMIN-02, ADMIN-03, ADMIN-04, ADMIN-05

**Success Criteria:**
1. Connector dashboard represents the 6 products x 7 branches model.
2. Admin can inspect connector status, credentials state, last sync, next sync, success rate, schedules, and manual triggers.
3. Ingestion run screens show stage progress, artifacts processed, chunks created, embeddings generated, and errors.
4. Source health dashboard exposes freshness, failures, duplicates, unmapped content, and weak mappings by product/branch/module.
5. RBAC separates admin console workflows from user console workflows.

**Dependencies:** Phase 2; can run partly in parallel with Phase 3 after ingestion primitives exist.

### Phase 5: Gap Analyzer And Drift Detection

**Goal:** Detect stale, missing, weak, or inaccurate knowledge from release notes, KB claims, freshness drift, and user interaction signals.

**Requirements:** SRCH-08, GAP-01, GAP-02, GAP-03, GAP-04, GAP-05, GAP-06, GAP-07

**Success Criteria:**
1. Release notes produce structured change events mapped to product and module.
2. Help/API/training content produces KB claims that can be compared against change events.
3. Gap analyzer creates stale, missing, weak coverage, undocumented topic, and inaccurate content insights.
4. Search no-result, low-confidence answer, and negative feedback events feed gap detection.
5. Drift detector flags stale artifacts, stale chunks, evidence freshness changes, and module policy mismatches.
6. Admin can review, assign, dismiss, or link gap insights to existing content.

**Dependencies:** Phases 2-4.

### Phase 6: Truth Governance And Observability

**Goal:** Implement evidence ranking, module policies, conflict resolution, resolved truth records, audit logs, SLAs, structured logging, and alerting.

**Requirements:** SRCH-07, ADMIN-06, TRUTH-01, TRUTH-02, TRUTH-03, TRUTH-04, TRUTH-05, OBS-01, OBS-02, OBS-03, OBS-04

**Success Criteria:**
1. Evidence ranking combines source authority, freshness, module match, semantic similarity, and conflict status.
2. Module policies control which evidence is valid for each product/module.
3. Conflict detector flags contradictory chunks from different source types for admin review.
4. Admin conflict workflow writes governance resolutions and resolved truth records with audit trail.
5. Answers refuse or mark unsupported claims when evidence is insufficient.
6. Observability tracks freshness SLAs, pipeline SLAs, queue depth, errors, retries, dead letters, circuit breakers, structured logs, and alert escalation.

**Dependencies:** Phases 1-5.

## Coverage Validation

All 51 v1 requirements are mapped to exactly one phase.

---
*Roadmap created: 2026-04-28*
