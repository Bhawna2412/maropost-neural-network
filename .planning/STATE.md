# State: Maropost Neural Network

## Project Reference

See: .planning/PROJECT.md (updated 2026-04-28)

**Core value:** Maropost Neural Network should become the internal product brain that knows every product, every module, every feature, every source, every change, and every gap - with evidence.
**Current focus:** Phase 1 - Product Shell

## Current Status

Project initialized and architecture-refined from the user brief, DOCX blueprint, referenced Vercel architecture page, Galaxy hub topology, Vanilla API v2 endpoint surface, shared system architecture image, system-managed configuration/design-governance requirement, UAT evidence core requirement, and stacked application ecosystem direction.

Implementation has moved ahead of this state file: the repository now contains the Phase 1 product shell plus early ingestion, search, answer, source-health, UAT evidence, managed-configuration, gap, link-graph, and truth-governance primitives. Treat the current codebase as implemented-but-needing formal phase validation rather than pending from scratch. Continue from `.planning/EXECUTION-HANDOFF.md`.

## Active Phase

| Field | Value |
|-------|-------|
| Phase | 1 |
| Name | Product Shell |
| Status | Implemented; validation and planning-state reconciliation required |
| Goal | Establish the React/Vite product shell, Galaxy root, verified product hubs, six products, universal branches, modules, features, tasks, role/source semantics, Vanilla API v2 registry seed, managed configuration foundation, product overview pages, and base link graph schema. |

## Memory

- This is a Product Knowledge Operating System, not a chatbot and not only documentation search.
- The ontology spine is Maropost -> Product -> Branch -> Module -> Feature -> Task -> Folder -> Article -> Section -> Chunk -> Evidence -> Truth.
- The core thinking model is Product -> Branch -> Module -> Feature -> Task -> Article -> Section -> Chunk -> Evidence -> Answer.
- Feature and Task/User Journey layers are first-class. Tasks include goal, role, starting point, UI path, steps, expected result, permissions, common errors, related articles, and evidence.
- Role awareness is required: merchant, store staff, admin, developer, support agent, technical writer, product manager, customer success, and future customer.
- Source purpose is required: Help Articles explain how, Release Notes explain what changed, API Docs define technical contracts, Training teaches workflows, Community shows confusion, Product Ideas show demand, Resources/Blogs educate, and UAT/Screenshots prove behavior.
- Confidence logic is evidence composition: high when Help + Release Note + UAT agree, medium for current Help-only, low for community/idea/stale-only, conflict when release notes changed but KB is old.
- Link intelligence is a first-class graph layer. Do not store hub links, branch links, canonical URLs, related article links, module links, cross-product dependencies, release note links, training links, API doc links, or suggested next steps only as plain URLs.
- Link relationship records require `from_node`, `to_node`, `relationship_type`, `source`, `confidence`, `created_at`, and `last_verified_at`.
- MVP foundation emphasizes product hierarchy engine, recursive ingestion connectors, artifact/chunk pipeline, UAT evidence records, search with citations, product-aware answer engine, admin console, source health dashboard, and knowledge quality signals for stacked gap intelligence.
- Truth governance is a core platform concern, not a later cosmetic layer.
- Galaxy source families and adjacent product knowledge sources have different authority levels and must retain source-family metadata.
- Target stack is React + Vite + TypeScript, Node.js + TypeScript, Postgres, Redis, and vector retrieval with metadata filters.
- Live Galaxy root is `https://galaxy.maropost.com/`. Valid product hub seeds include `/categories/commerce-cloud`, `/categories/marketing-cloud`, `/categories/merchandising-cloud`, `/categories/service-cloud`, `/categories/neto-by-maropost`, and `/categories/retail-express`.
- `/categories/neto` is invalid. `/categories/retail-cloud` exists as a separate legacy/coming-soon category and must not be treated as Retail Express.
- Vanilla API v2 base URL is `https://galaxy.maropost.com/api/v2` with Bearer auth. Model endpoint access with auth/permission metadata even though the Galaxy Hub is public.
- MVP API groups include hierarchy (`/categories`, `/knowledge-bases`, `/knowledge-bases/{id}/navigation-tree`), articles/revisions/related links, discussions/comments/ideas, media/scrape/resources, search/tags, and governance/ops signals such as audit logs, webhooks, job queue health, analytics, reports, roles, and users where authorized.
- Multimodal/NLP intake is required for text, links, screenshots/images, videos/transcripts, API examples, and conversation context. Preserve modality, source tier, extraction metadata, and evidence lineage.
- Shared architecture image aligns with the plan: product shell branches, connector layer, processing layer, product intelligence layer, evidence tiers, admin/user consoles, intelligence outputs, and User Question -> Intent Router -> Tier-aware Retrieval -> Evidence Ranking -> Answer Generator flow.
- The app must be manageable from within the system. Product data, source rules, connector policies, endpoint registry entries, navigation, dashboard panels, saved views, design tokens, themes, status colors, density, chart palettes, icons, and UI visibility rules should be admin-managed configuration, not hardcoded constants.
- Configuration changes must be versioned, audited, previewable, reversible, RBAC-controlled, and exportable/importable for environment promotion.
- UAT/product-observation evidence records must exist in the core app. Screenshots, videos, notes, links, files, and structured observations are first-class evidence, not only future automation outputs.
- Advanced gap analysis, conflicting-content analysis, and content update workflows can be stacked apps built after the core knowledge system is reliable.
- Browser-based UAT automation should be a future companion app stacked with Maropost Neural Network. The current app should be ready to store normalized product-observation evidence from manual UAT or future automation without becoming primarily an automation runner.
- Maintain a stacked application ecosystem list: Gap Intelligence And Content Update, Synthetic UAT Automation, AI Support Copilot, Product Launch Readiness, Product Insights And Demand, Developer Intelligence, and Documentation Authoring Assistant.

## Next Command

Workstreams 0-6 in `.planning/EXECUTION-HANDOFF.md` are now executed and re-verified (typecheck, build, smoke-test). Next step is release-gate closeout: reconcile requirement verification statuses in `REQUIREMENTS.md`, run any remaining DB verification scripts on a clean Postgres bootstrap, and prepare a clean PR-focused branch split if needed.

---
*State updated: 2026-05-07 — Workstreams 0-6 executed with passing runtime verification; release-gate reconciliation remains.*
