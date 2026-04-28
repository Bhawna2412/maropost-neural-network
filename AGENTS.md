# AGENTS.md

## Project

Maropost Neural Network is an AI-powered Product Knowledge Operating System for Maropost products. It is not a chatbot and not only documentation search. It uses Galaxy, Vanilla API v2, and related product knowledge sources to support recursive ingestion, product hierarchy, feature/task intelligence, role awareness, source purpose, link intelligence, multimodal/NLP processing, system-managed configuration/design governance, UAT evidence records, module mapping, search, citations, knowledge quality signals, evidence tiers, and truth governance.

## GSD Workflow

- Project context lives in `.planning/PROJECT.md`.
- Requirements live in `.planning/REQUIREMENTS.md`.
- The execution roadmap lives in `.planning/ROADMAP.md`.
- Current state lives in `.planning/STATE.md`.
- Principal architecture lives in `.planning/ARCHITECTURE.md`.
- Start execution with `$gsd-discuss-phase 1`, then `$gsd-plan-phase 1`.

## Engineering Priorities

1. Preserve the ontology spine: Maropost -> Product -> Branch -> Module -> Feature -> Task -> Folder -> Article -> Section -> Chunk -> Evidence -> Truth.
2. Think in user terms: Product -> Branch -> Module -> Feature -> Task -> Article -> Section -> Chunk -> Evidence -> Answer.
3. Preserve source fidelity: every indexed chunk needs source URL, source family, product, branch, module, feature/task context, freshness, evidence tier, and citation metadata.
4. Treat Feature and Task/User Journey layers as first-class. Users ask about tasks and features, not article names.
5. Treat role awareness as first-class: same feature, different answer for developer, store staff, admin, support agent, writer, product manager, customer success, merchant, and future customer.
6. Treat source purpose as first-class: Help Articles explain how, Release Notes explain what changed, API Docs define technical behavior, Training teaches workflows, Community shows pain, Product Ideas show demand, Resources/Blogs educate, UAT/Screenshots prove behavior.
7. Treat confidence as evidence composition, not just semantic score.
8. Treat Link Intelligence as a first-class graph layer. Important links must be relationship records with `from_node`, `to_node`, `relationship_type`, `source`, `confidence`, `created_at`, and `last_verified_at`, not plain URL-only fields.
9. Treat Vanilla API v2 as a source contract. Endpoint records need method, path, resource group, purpose, auth/permission metadata, last verified timestamp, connector ownership, and product/module/feature/task mappings.
10. Treat multimodal/NLP intake as foundational. Text, links, screenshots/images, videos/transcripts, API examples, and conversations must preserve modality, source tier, extraction metadata, and evidence lineage.
11. Treat system-managed configuration as foundational. Product data, source rules, connector policies, endpoint registry entries, navigation, dashboards, saved views, themes, design tokens, and UI visibility should be admin-managed, versioned, audited, previewable, and guarded by RBAC.
12. Treat product hierarchy and module mapping as first-class data.
13. Treat UAT/product-observation evidence as core. Screenshots, videos, notes, links, files, and structured observations must become first-class evidence records in the app.
14. Keep advanced gap analysis, conflicting-content analysis, content update workflows, and browser-based UAT automation as stacked apps/integrations. The core app remains the deep Maropost knowledge substrate.
15. Use React + Vite + TypeScript for frontend and Node.js + TypeScript for backend unless a later decision explicitly changes this.
16. Use Postgres, Redis, and vector retrieval with metadata filters for the MVP foundation.
17. Keep admin governance workflows separate from user-facing search workflows.
18. Build ingestion observability before expanding advanced AI features.
19. Do not generate or display unsupported answers as truth; cite evidence or mark insufficiency.

## Current Phase

Phase 1: Product Shell.

Goal: Establish the React/Vite product shell, Galaxy root, verified product hubs, six products, universal branches, modules, features, tasks, role/source semantics, Vanilla API v2 registry seed, managed configuration foundation, product overview pages, and base link graph schema.

## Galaxy Source Topology

- Root: `https://galaxy.maropost.com/`
- Product hubs:
  - Commerce Cloud: `/categories/commerce-cloud`
  - Marketing Cloud: `/categories/marketing-cloud`
  - Merchandising Cloud: `/categories/merchandising-cloud`
  - Service Cloud: `/categories/service-cloud`
  - Neto by Maropost: `/categories/neto-by-maropost`
  - Retail Express by Maropost: `/categories/retail-express`
- Do not use `/categories/neto`; it is invalid.
- Treat `/categories/retail-cloud` as separate legacy/coming-soon Retail Cloud, not Retail Express.

## Vanilla API v2

- Base URL: `https://galaxy.maropost.com/api/v2`
- Auth: Bearer.
- Hub visibility: public Galaxy Hub, with endpoint-level authorization/permission metadata still required.
- MVP discovery priority: Categories, Knowledge Bases, Knowledge Base Navigation, Knowledge Categories, Articles, Article Revisions, Related Articles, Discussions, Comments, Media, Media Scrape, Search, Tags, Audit Logs, Webhooks, Job Queue Health, Analytics, Reports/Escalations, Roles, and Users where authorized.

## Multimodal Input

- User and source inputs may include text, URLs, screenshots, UAT images, videos, transcripts, API endpoint examples, and conversation threads.
- Store multimodal outputs as canonical artifacts, chunks, evidence records, and graph relationships.
- OCR, transcripts, and conversation extraction inherit their source tier; do not silently promote weak evidence to truth.

## System Management And Design Governance

- Do not hardcode operational product assumptions when they should be admin-managed configuration.
- Store products, branches, modules, features, tasks, source families, evidence tiers, relationship types, connector policies, endpoint registry entries, navigation, dashboard panels, saved views, role visibility, design tokens, themes, status colors, chart palettes, and icon mappings as managed records where practical.
- Keep code responsible for platform guardrails: validation, auth/RBAC, audit, migrations, evidence safety, queue behavior, and rendering primitives.
- Configuration and design changes should support draft, preview, publish, rollback, audit history, and export/import.

## Ecosystem Outcome

- The broader ecosystem should solve gap detection, but the core app should first build deep Maropost knowledge, evidence, relationships, and truth governance.
- Store UAT/product-observation evidence in the core app.
- Advanced gap detection, conflict analysis, content update workflows, and future browser/UAT automation should be adjacent stacked apps.

## Stacked Apps

- Gap Intelligence And Content Update App.
- Synthetic UAT Automation App.
- AI Support Copilot.
- Product Launch Readiness App.
- Product Insights And Demand App.
- Developer Intelligence App.
- Documentation Authoring Assistant.
