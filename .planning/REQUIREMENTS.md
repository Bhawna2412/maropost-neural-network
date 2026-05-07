# Requirements: Maropost Neural Network

**Defined:** 2026-04-28
**Updated:** 2026-05-07 (traceability note + release-gate verification updates)
**Core Value:** Maropost Neural Network should become the internal product brain that knows every product, every module, every feature, every source, every change, and every gap - with evidence.

## Traceability And Verification

Requirements below use `- [ ]` checkboxes as **verification gates**. The repository may already contain partial or full implementations for later phases (see [.planning/STATE.md](./STATE.md)); **do not** mark a requirement `[x]` until it is confirmed against running behavior using the checks in [.planning/EXECUTION-HANDOFF.md](./EXECUTION-HANDOFF.md) (and release gates there). Coverage in [.planning/ROADMAP.md](./ROADMAP.md) means *phase mapping*, not *completion*.

Traceability status labels:
- `Pending`: not runtime-validated yet.
- `Partial`: some acceptance behavior is runtime-validated, but full requirement scope still needs dedicated validation.
- `Verified (YYYY-MM-DD)`: validated against running behavior.

## v1 Requirements

### Product Shell

- [ ] **SHELL-01**: System models the Galaxy root as the top-level Maropost knowledge container.
- [ ] **SHELL-02**: Admin can manage the six primary products: Commerce Cloud, Marketing Cloud, Merchandising Cloud, Service Cloud, Neto by Maropost, and Retail Express by Maropost.
- [ ] **SHELL-03**: System creates the universal seven-branch template for each product: Help Articles, Release Notes, API Documentation, Resources & Blogs, Community Discussions, Product Ideas, and Training Videos.
- [ ] **SHELL-04**: Admin can define modules per product and associate modules with branch/folder/article paths.
- [ ] **SHELL-05**: User can view product cards with branch counts and source health indicators.
- [ ] **SHELL-06**: User can navigate to product overview pages through a fast React + Vite + TypeScript shell.

### Feature And Task Intelligence

- [ ] **FTI-01**: System models features beneath modules as first-class graph nodes.
- [ ] **FTI-02**: Feature records can link to user tasks, UI paths, help articles, release notes, API endpoints, training videos, and known gaps.
- [ ] **FTI-03**: System models user tasks as first-class records with goal, user role, starting point, UI navigation path, steps, expected result, permissions, common errors, related articles, and evidence.
- [ ] **FTI-04**: System supports sections beneath articles so chunks can trace to article sections, not only whole articles.
- [ ] **FTI-05**: Enrichment can infer feature and task candidates from headings, article text, UI labels, category paths, release changes, API endpoints, and training content.
- [ ] **FTI-06**: Admin can inspect and correct feature, task, UI path, and known-gap mappings.
- [ ] **FTI-07**: User-facing search and answers can resolve questions by feature and task, not only product/module/article.
- [ ] **FTI-08**: Knowledge quality signals can identify candidate missing or stale documentation at the feature and task level for evidence review and future stacked gap intelligence.

### Role And Source Semantics

- [ ] **ROLE-01**: System supports role profiles for merchant, store staff, admin, developer, support agent, technical writer, product manager, customer success, and future customer.
- [ ] **ROLE-02**: Intent routing detects or accepts the user's role and uses it to shape retrieval and answer framing.
- [ ] **ROLE-03**: Developer questions prioritize API documentation and technical contracts.
- [ ] **ROLE-04**: Store staff and merchant questions prioritize operational steps, UI paths, permissions, expected results, and common errors.
- [ ] **ROLE-05**: Technical writer questions prioritize stale articles, missing coverage, source conflicts, and documentation gaps.
- [ ] **ROLE-06**: Admin questions prioritize configuration, permissions, connectors, source health, and governance.
- [ ] **SRCSEM-01**: System stores source purpose metadata for each source family.
- [ ] **SRCSEM-02**: Source purpose rules distinguish Help Articles as how-to guidance, Release Notes as change evidence, API Docs as technical contract, Training Videos as guided workflows, Community as confusion/pain signal, Product Ideas as demand/future signal, Resources & Blogs as education, and UAT/Screenshots as behavior proof.
- [ ] **CONF-01**: System computes confidence using evidence composition, not only semantic similarity.
- [ ] **CONF-02**: System marks high confidence when help article, release note, and UAT/product behavior evidence agree.
- [ ] **CONF-03**: System marks medium confidence when only current help article evidence supports an answer.
- [ ] **CONF-04**: System marks low confidence when evidence is community-only, idea-only, stale, or weakly sourced.
- [ ] **CONF-05**: System marks conflict when release notes indicate changed behavior while KB/help content still describes old behavior.
- [ ] **CONF-06**: Answers expose uncertainty when confidence is low or sources conflict.

### Link Intelligence Graph

- [ ] **LINK-01**: System stores important navigational and semantic links as relationship records, not only as plain URL fields.
- [ ] **LINK-02**: Link relationship records include `from_node`, `to_node`, `relationship_type`, `source`, `confidence`, `created_at`, and `last_verified_at`.
- [ ] **LINK-03**: System maintains graph nodes for products, branches, modules, folders, articles, chunks, evidence, truth records, source URLs, release notes, training assets, and API documentation.
- [ ] **LINK-04**: Every product can store a product root hub link as a typed relationship.
- [ ] **LINK-05**: Every product branch can store a branch hub link as a typed relationship.
- [ ] **LINK-06**: System stores canonical URLs as typed relationships from knowledge nodes to canonical URL/source nodes.
- [ ] **LINK-07**: Ingestion and enrichment extract and store related article links as typed relationship records.
- [ ] **LINK-08**: Admin or enrichment logic can create module-to-module dependency links with confidence and verification metadata.
- [ ] **LINK-09**: System stores release note, training, and API documentation references as typed relationships to product, module, article, chunk, evidence, or truth nodes.
- [ ] **LINK-10**: System stores cross-product dependency links as typed relationship records and exposes them to search, answers, governance, and future stacked gap analysis.
- [ ] **LINK-11**: System generates or curates suggested next-step links from trusted graph relationships and evidence.
- [ ] **LINK-12**: Admin can inspect, verify, downgrade, or remove link relationships and see last verification status.

### Galaxy Source Topology

- [ ] **GAL-01**: System stores `https://galaxy.maropost.com/` as the Galaxy root hub.
- [ ] **GAL-02**: System seeds verified product hub links for Commerce Cloud, Marketing Cloud, Merchandising Cloud, Service Cloud, Neto by Maropost, and Retail Express by Maropost.
- [ ] **GAL-03**: System records Neto by Maropost with `/categories/neto-by-maropost` and rejects `/categories/neto` as an invalid product hub.
- [ ] **GAL-04**: System tracks `/categories/retail-cloud` as a separate legacy/coming-soon Retail Cloud category, not as Retail Express.
- [ ] **GAL-05**: System discovers branch hub links from Galaxy navigation and product hub widgets, including Help Articles, Resources & Blogs, Training & Videos, Community Discussions, Product Ideas, API Documentation, and Release Notes.
- [ ] **GAL-06**: System stores product hub, branch hub, support/status, featured article, discussion, idea, resource, training, API, and release-note links as relationship records with verification status.

### Vanilla API v2 Source Contract

- [ ] **API-01**: System stores `https://galaxy.maropost.com/api/v2` as the Vanilla API v2 base URL with Bearer auth metadata, public Galaxy Hub visibility, and per-endpoint permission notes.
- [ ] **API-02**: System maintains an endpoint registry with method, path, resource group, source purpose, expected authority, auth requirement, pagination support, last verified timestamp, and connector ownership.
- [ ] **API-03**: System can discover product and branch hierarchy through Categories, Knowledge Bases, Knowledge Base Navigation, and Knowledge Categories endpoints.
- [ ] **API-04**: System can ingest Articles, Article Revisions, article aliases, related articles, status, translations, drafts where authorized, and canonical article relationships.
- [ ] **API-05**: System can ingest Community, Discussion, Comment, Product Idea, status, tag, bookmark, canonical URL, and user-signal records as lower-authority evidence and demand/confusion signals.
- [ ] **API-06**: System can ingest Media, media scrape results, assets, attachments, training/video metadata, and resource references as multimodal or linked evidence sources.
- [ ] **API-07**: System can ingest Search, Tags, Audit Logs, Webhooks, Job Queue health, Analytics, Reports/Escalations, Roles, and Users metadata as governance, operational, and source-health signals where authorized.
- [ ] **API-08**: System maps API endpoint records and API documentation artifacts to products, branches, modules, features, tasks, link relationships, evidence records, and developer-oriented answers.

### Multimodal NLP Processing

- [ ] **NLP-01**: User requests can include text, links, images, screenshots, videos, and conversation context.
- [ ] **NLP-02**: Intent routing extracts product, branch, module, feature, task, role, source family, evidence need, modality, and confidence from natural language and multimodal inputs.
- [ ] **NLP-03**: Link intake fetches or scrapes provided URLs, creates source URL nodes, and stores resulting relationships and evidence metadata.
- [ ] **NLP-04**: Image and screenshot intake performs OCR, visual-context extraction, source attribution, and stores outputs as UAT/screenshot/product-observation evidence.
- [ ] **NLP-05**: Video intake supports metadata capture, transcript ingestion or generation, timeline-aware chunking, and training/source relationship mapping.
- [ ] **NLP-06**: Conversation intake preserves turns, participants/roles where available, timestamps, topic labels, user signals, and evidence lineage for support, community, or assistant contexts.
- [ ] **NLP-07**: Chunking, embeddings, and evidence records are modality-aware and preserve whether evidence came from article text, API endpoint, image, video transcript, link scrape, conversation, release note, or UAT observation.
- [ ] **NLP-08**: Answer generation can cite multimodal evidence and expose the source trail without treating extracted OCR, transcripts, or conversation signals as higher authority than their source tier allows.

### UAT Evidence Records

- [ ] **UATE-01**: System stores UAT/product-observation evidence records as first-class evidence, not just uploaded files or notes.
- [ ] **UATE-02**: UAT evidence records include product, branch, module, feature, task, role, UI path, environment, build/version, observed behavior, expected behavior, result, capture source, tester/source identity, timestamp, and review status.
- [ ] **UATE-03**: Admin can attach screenshots, videos, transcripts, notes, links, downloaded files, and structured observations to UAT evidence records.
- [ ] **UATE-04**: UAT evidence maps to articles, sections, chunks, release notes, API endpoints, training assets, product ideas, community discussions, and truth records through relationship records.
- [ ] **UATE-05**: UAT evidence stores modality, extraction metadata, OCR/transcript outputs, source tier, freshness, confidence, and citation metadata.
- [ ] **UATE-06**: UAT evidence access is governed by RBAC, audit logs, redaction status, retention rules, and export controls.
- [ ] **UATE-07**: UAT evidence can be marked current, stale, superseded, disputed, or reviewed so stale product observations do not override current source evidence.
- [ ] **UATE-08**: System exposes UAT evidence in admin evidence review and user citation/evidence views when the user's role and permissions allow it.

### System Management And Design Governance

- [ ] **SYS-01**: System stores product, branch, module, feature, role, source-purpose, evidence-tier, and connector defaults as database-managed configuration rather than hardcoded application constants.
- [ ] **SYS-02**: Admin can manage products, branches, modules, features, tasks, roles, source families, source purposes, evidence tiers, relationship types, and confidence rules from within the admin console.
- [ ] **SYS-03**: Admin can manage connector definitions, endpoint registry entries, credentials references, schedules, retry policies, freshness SLAs, crawl limits, and branch-specific ingestion policies from within the system.
- [ ] **SYS-04**: Admin can manage navigation structure, product page sections, dashboard panels, saved views, default filters, and user-console visibility rules without code changes.
- [ ] **SYS-05**: Admin can manage design tokens for theme, color modes, status colors, density, spacing scale, chart palettes, icon mappings, and product/branch visual identity within guardrails.
- [ ] **SYS-06**: System separates configurable content/design settings from immutable code-level platform behavior, with validation to prevent breaking critical workflows.
- [ ] **SYS-07**: Configuration changes are versioned, audited, diffable, previewable, and reversible.
- [ ] **SYS-08**: Admin can stage configuration/design changes in draft or preview state before publishing to user-facing surfaces.
- [ ] **SYS-09**: RBAC controls who can edit data configuration, ingestion configuration, governance policies, and design/UI configuration.
- [ ] **SYS-10**: System exposes configuration export/import or migration support so environments can be promoted without manually recreating admin-managed settings.

### Connectors And Ingestion

- [ ] **ING-01**: Admin can configure connector instances per product and branch, supporting the 42-instance deployment model.
- [ ] **ING-02**: Connector credentials are isolated by product and stored securely.
- [ ] **ING-03**: Admin can trigger ingestion for a product, branch, source root, or connector instance.
- [ ] **ING-04**: Connectors write immutable raw payload snapshots before processing.
- [ ] **ING-05**: Connectors publish fetch success and failure events to an async processing queue.
- [ ] **ING-06**: System tracks ingestion runs, run steps, discovered URLs, completed URLs, failed URLs, retry counts, and dead letter items.
- [ ] **ING-07**: System supports recursive hierarchy ingestion for folders, articles, and chunks while preserving category paths.

### Artifact And Chunk Pipeline

- [ ] **PIPE-01**: System normalizes raw payloads into canonical artifact records.
- [ ] **PIPE-02**: System stores artifact version history and content hashes for change detection.
- [ ] **PIPE-03**: System enriches artifacts with headings, section outlines, module candidates, references, keywords, and extracted claims.
- [ ] **PIPE-04**: System chunks artifacts using branch-specific strategies.
- [ ] **PIPE-05**: Every chunk stores product, branch, module, folder/category path, source URL, evidence tier, freshness, confidence, and citation metadata.
- [ ] **PIPE-06**: System generates embeddings for chunks and supports vector retrieval with metadata filters.
- [ ] **PIPE-07**: Module mapping uses category path inference, content analysis, and admin-defined module policies.
- [ ] **PIPE-08**: Processing stages can be retried independently with backoff, dead letter handling, and circuit breaker protection.

### Search And Answers

- [ ] **SRCH-01**: User can search across indexed product knowledge.
- [ ] **SRCH-02**: User can filter search by product, branch, module, evidence tier, and freshness.
- [ ] **SRCH-03**: Search results show snippets, source links, confidence badges, evidence tier badges, and module tags.
- [ ] **SRCH-04**: System routes questions by product, branch, module, and evidence need before retrieval.
- [ ] **SRCH-05**: System generates product-aware answers grounded only in retrieved cited chunks.
- [ ] **SRCH-06**: Answers include inline citations, confidence, supporting chunks, and a full source trail.
- [ ] **SRCH-07**: System refuses or clearly marks answers when evidence is insufficient.
- [ ] **SRCH-08**: User feedback on answers creates intelligence signals for knowledge quality review and future stacked gap analysis.

### Admin Console And Source Health

- [ ] **ADMIN-01**: Admin console exposes products, modules, connectors, ingestion runs, source health, module policies, gap review, truth conflicts, and audit logs.
- [ ] **ADMIN-02**: Source health dashboard shows freshness, configured/discovered counts, failures, duplicates, unmapped content, and weak mappings by product/branch/module.
- [ ] **ADMIN-03**: Admin can inspect failed pipeline stages and retry or requeue failed work.
- [ ] **ADMIN-04**: Admin can view all connector instances with status, last sync, next sync, success rate, credentials status, schedule, and manual trigger controls.
- [ ] **ADMIN-05**: Admin and user consoles are separated by RBAC boundaries.
- [ ] **ADMIN-06**: Audit logs record mutations across products, connectors, artifacts, chunks, evidence, truth records, and governance actions.

### Truth Governance And Observability

- [ ] **TRUTH-01**: System stores evidence records with source authority, freshness, module match, similarity, and conflict status.
- [ ] **TRUTH-02**: Admin can configure module policies that define valid evidence rules per product/module.
- [ ] **TRUTH-03**: System detects conflicts between contradictory chunks from different source types.
- [ ] **TRUTH-04**: Admin can resolve conflicts through an approval workflow with audit trail.
- [ ] **TRUTH-05**: System creates resolved truth records supported by one or more evidence records.
- [ ] **OBS-01**: System tracks freshness SLAs per connector type.
- [ ] **OBS-02**: System tracks pipeline SLAs, queue depth, error rates, retry rates, dead letters, and circuit breaker status.
- [ ] **OBS-03**: System emits structured logs with trace IDs across connector, processing, storage, intelligence, and governance layers.
- [ ] **OBS-04**: System supports alert escalation for source freshness, ingestion failure, and processing failure conditions.

## v2 Requirements

### Automation

- **AUTO-01**: System can recommend documentation updates from detected gaps.
- **AUTO-02**: System can draft documentation changes for human approval.
- **AUTO-03**: System can sync approved changes back to an authoring workflow.

### Stacked Gap Intelligence And Content Update App

- **GAP-01**: Stacked app can extract release change events and map them to products and modules.
- **GAP-02**: Stacked app can extract KB claims from help articles and comparable high-authority content.
- **GAP-03**: Stacked app can detect stale content when release changes contradict existing KB claims.
- **GAP-04**: Stacked app can detect missing content when release changes have no matching KB coverage.
- **GAP-05**: Stacked app can create gap insights from search.no_result, answer.low_confidence, and answer.negative_feedback signals.
- **GAP-06**: Stacked app can run drift detection for stale artifacts, stale chunks, freshness changes, and module policy mismatch.
- **GAP-07**: Stacked app can support gap review by product, module, gap type, priority, evidence, and suggested action.
- **GAP-08**: Stacked app has a dedicated workbench, dashboard, prioritization model, and review lifecycle for gaps.
- **GAP-09**: Stacked app classifies gap types including missing coverage, stale documentation, conflicting evidence, weak evidence, undocumented feature/task, API drift, release-note mismatch, broken relationship, UAT mismatch, and source-health gap.
- **GAP-10**: Stacked app scores gaps using product, module, feature/task importance, user role impact, source authority, evidence strength, freshness, confidence, customer/support signal volume, and release proximity.
- **GAP-11**: Stacked app links gap insights to supporting evidence, contradicted claims, affected articles/sections/chunks, related release notes, related API endpoints, UAT observations, suggested remediation, owner, status, and SLA.
- **GAP-12**: Stacked app consumes signals from release notes, help articles, API docs, training content, UAT/product observations, link verification, source health, search no-results, answer feedback, community discussions, and product ideas.
- **GAP-13**: Stacked app exposes gap count, age, severity, product/module distribution, source family, trend, release alignment, stale-doc rate, review backlog, and resolution throughput.
- **GAP-14**: Stacked app supports assigning, merging, dismissing, resolving, reopening, annotating, and auditing gaps, with resolved gaps linking to truth records or documentation remediation outcomes.
- **CUPD-01**: Stacked content update app can generate suggested documentation updates from approved gaps and evidence records.
- **CUPD-02**: Stacked content update app can route suggested updates through review, approval, and publishing workflows.

### Advanced Intelligence

- **INTEL-01**: System can reason across products when features or concepts overlap.
- **INTEL-02**: System can provide an AI support copilot powered by governed truth records.
- **INTEL-03**: System can score product launch readiness based on documentation coverage, release notes, UAT observations, and unresolved gaps.

### Integrations

- **INT-01**: System can ingest customer-specific private support data with permissions.
- **INT-02**: System can connect to internal product telemetry or support ticket systems.
- **INT-03**: System can expose product intelligence through external APIs for AI assistants and internal tools.

### Adjacent Synthetic UAT Automation App

- **UAT-01**: Future companion app can register product environments with login URL, auth type, credential reference, allowed domains, blocked domains, environment type, and product/module scope.
- **UAT-02**: Future companion app uses secure credential references and never stores plaintext passwords or tokens in scenario definitions, logs, screenshots, or exported configuration.
- **UAT-03**: Future companion app supports UAT journeys with role, start URL, ordered steps, expected outcomes, allowed actions, blocked actions, test data requirements, and evidence capture rules.
- **UAT-04**: Future browser automation runner can log in, navigate pages, click controls, fill safe forms, follow links, inspect menus, and capture downloads within configured allowlists and guardrails.
- **UAT-05**: Future UAT runs capture screenshots, visible text, DOM snapshots, URL history, network/API observations, console errors, download metadata, timestamps, and step-level pass/fail state.
- **UAT-06**: Future captured UAT observations map to product, branch, module, feature, task, role, UI path, build/environment, source tier, evidence record, and related documentation nodes in Maropost Neural Network.
- **UAT-07**: Future companion app can run UAT journeys manually or on schedule and expose run logs, replayable step timelines, failures, screenshots, downloads, and extracted observations.
- **UAT-08**: Future UAT automation enforces sandbox-first execution, rate limits, destructive-action blocking, production approval gates, data redaction, and retention rules.
- **UAT-09**: Future UAT observations integrate into Maropost Neural Network as product-observation evidence for gap, drift, and truth-conflict detection.
- **UAT-10**: Future UAT evidence access is controlled by RBAC and audit logs, with export/redaction rules for screenshots, downloads, credentials, and environment-specific data.

## Stacked Application Ecosystem

1. Gap Intelligence And Content Update App: advanced gap detection, conflict analysis, gap scoring, remediation suggestions, and documentation update workflows.
2. Synthetic UAT Automation App: controlled browser journeys that feed normalized UAT/product-observation evidence into Maropost Neural Network.
3. AI Support Copilot: governed assistant experience powered by cited chunks, evidence, truth records, and role-aware answers.
4. Product Launch Readiness App: release readiness scoring from documentation coverage, release notes, UAT evidence, unresolved gaps, and source health.
5. Product Insights And Demand App: product manager surface for community pain, product ideas, search demand, weak coverage, and feature/module trends.
6. Developer Intelligence App: API behavior search, endpoint drift, integration examples, and developer-focused evidence views.
7. Documentation Authoring Assistant: writer-facing drafting, rewrite, stale-content cleanup, and citation-backed update suggestions.

## Out of Scope

| Feature | Reason |
|---------|--------|
| Replacing Galaxy authoring | MVP consumes and governs source knowledge; it does not replace the canonical authoring system. |
| Autonomous publishing | Write-back automation should wait until ingestion, citations, gap review, and governance are proven. |
| Customer-specific private support data | Adds security and permissions complexity beyond the MVP foundation. |
| Treating this as a chatbot | The product is a documentation intelligence operating system; chat is only one consumer surface. |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| SHELL-01 | Phase 1 | Pending |
| SHELL-02 | Phase 1 | Pending |
| SHELL-03 | Phase 1 | Pending |
| SHELL-04 | Phase 1 | Pending |
| SHELL-05 | Phase 1 | Pending |
| SHELL-06 | Phase 1 | Pending |
| FTI-01 | Phase 1 | Pending |
| FTI-02 | Phase 1 | Pending |
| FTI-03 | Phase 1 | Pending |
| FTI-04 | Phase 1 | Pending |
| FTI-05 | Phase 2 | Pending |
| FTI-06 | Phase 4 | Pending |
| FTI-07 | Phase 3 | Pending |
| FTI-08 | Phase 5 | Pending |
| ROLE-01 | Phase 1 | Pending |
| ROLE-02 | Phase 3 | Pending |
| ROLE-03 | Phase 3 | Pending |
| ROLE-04 | Phase 3 | Pending |
| ROLE-05 | Phase 5 | Pending |
| ROLE-06 | Phase 4 | Pending |
| SRCSEM-01 | Phase 1 | Pending |
| SRCSEM-02 | Phase 1 | Pending |
| CONF-01 | Phase 6 | Partial |
| CONF-02 | Phase 6 | Pending |
| CONF-03 | Phase 6 | Pending |
| CONF-04 | Phase 6 | Verified (2026-05-07) |
| CONF-05 | Phase 6 | Verified (2026-05-07) |
| CONF-06 | Phase 6 | Verified (2026-05-07) |
| LINK-01 | Phase 1 | Pending |
| LINK-02 | Phase 1 | Pending |
| LINK-03 | Phase 1 | Pending |
| LINK-04 | Phase 1 | Pending |
| LINK-05 | Phase 1 | Pending |
| LINK-06 | Phase 2 | Pending |
| LINK-07 | Phase 2 | Pending |
| LINK-08 | Phase 2 | Pending |
| LINK-09 | Phase 2 | Pending |
| LINK-10 | Phase 5 | Pending |
| LINK-11 | Phase 3 | Pending |
| LINK-12 | Phase 4 | Pending |
| GAL-01 | Phase 1 | Pending |
| GAL-02 | Phase 1 | Pending |
| GAL-03 | Phase 1 | Pending |
| GAL-04 | Phase 1 | Pending |
| GAL-05 | Phase 2 | Pending |
| GAL-06 | Phase 2 | Pending |
| API-01 | Phase 1 | Pending |
| API-02 | Phase 1 | Pending |
| API-03 | Phase 2 | Pending |
| API-04 | Phase 2 | Pending |
| API-05 | Phase 2 | Pending |
| API-06 | Phase 2 | Pending |
| API-07 | Phase 4 | Pending |
| API-08 | Phase 2 | Pending |
| NLP-01 | Phase 3 | Pending |
| NLP-02 | Phase 3 | Pending |
| NLP-03 | Phase 2 | Pending |
| NLP-04 | Phase 2 | Pending |
| NLP-05 | Phase 2 | Pending |
| NLP-06 | Phase 2 | Pending |
| NLP-07 | Phase 2 | Pending |
| NLP-08 | Phase 3 | Pending |
| UATE-01 | Phase 2 | Pending |
| UATE-02 | Phase 2 | Pending |
| UATE-03 | Phase 2 | Pending |
| UATE-04 | Phase 2 | Pending |
| UATE-05 | Phase 2 | Pending |
| UATE-06 | Phase 6 | Pending |
| UATE-07 | Phase 6 | Pending |
| UATE-08 | Phase 3 | Pending |
| SYS-01 | Phase 1 | Pending |
| SYS-02 | Phase 4 | Pending |
| SYS-03 | Phase 4 | Pending |
| SYS-04 | Phase 4 | Pending |
| SYS-05 | Phase 4 | Pending |
| SYS-06 | Phase 1 | Pending |
| SYS-07 | Phase 6 | Pending |
| SYS-08 | Phase 4 | Pending |
| SYS-09 | Phase 4 | Pending |
| SYS-10 | Phase 6 | Pending |
| ING-01 | Phase 2 | Pending |
| ING-02 | Phase 2 | Pending |
| ING-03 | Phase 2 | Partial |
| ING-04 | Phase 2 | Pending |
| ING-05 | Phase 2 | Pending |
| ING-06 | Phase 2 | Pending |
| ING-07 | Phase 2 | Pending |
| PIPE-01 | Phase 2 | Pending |
| PIPE-02 | Phase 2 | Pending |
| PIPE-03 | Phase 2 | Pending |
| PIPE-04 | Phase 2 | Pending |
| PIPE-05 | Phase 2 | Pending |
| PIPE-06 | Phase 2 | Pending |
| PIPE-07 | Phase 2 | Pending |
| PIPE-08 | Phase 2 | Pending |
| SRCH-01 | Phase 3 | Pending |
| SRCH-02 | Phase 3 | Pending |
| SRCH-03 | Phase 3 | Pending |
| SRCH-04 | Phase 3 | Pending |
| SRCH-05 | Phase 3 | Pending |
| SRCH-06 | Phase 3 | Pending |
| SRCH-07 | Phase 6 | Verified (2026-05-07) |
| SRCH-08 | Phase 5 | Pending |
| ADMIN-01 | Phase 4 | Pending |
| ADMIN-02 | Phase 4 | Pending |
| ADMIN-03 | Phase 4 | Pending |
| ADMIN-04 | Phase 4 | Pending |
| ADMIN-05 | Phase 4 | Pending |
| ADMIN-06 | Phase 6 | Partial |
| TRUTH-01 | Phase 6 | Partial |
| TRUTH-02 | Phase 6 | Pending |
| TRUTH-03 | Phase 6 | Partial |
| TRUTH-04 | Phase 6 | Pending |
| TRUTH-05 | Phase 6 | Partial |
| OBS-01 | Phase 6 | Pending |
| OBS-02 | Phase 6 | Pending |
| OBS-03 | Phase 6 | Partial |
| OBS-04 | Phase 6 | Pending |

**Coverage:**
- v1 requirements: 118 total
- Mapped to phases: 118
- Unmapped: 0

---
*Requirements defined: 2026-04-28*
*Last updated: 2026-05-07 after release-gate verification pass (typecheck, build, smoke-test, and DB verification scripts)*
