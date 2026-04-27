# AGENTS.md

## Project

Maropost Neural Network is an AI-powered Product Knowledge Operating System for Maropost products. It is not a chatbot and not only documentation search. It uses Galaxy, Vanilla API v2, and related product knowledge sources to support recursive ingestion, product hierarchy, feature/task intelligence, role awareness, source purpose, link intelligence, multimodal/NLP processing, module mapping, search, citations, gap analysis, drift detection, evidence tiers, and truth governance.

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
11. Treat product hierarchy and module mapping as first-class data.
12. Use React + Vite + TypeScript for frontend and Node.js + TypeScript for backend unless a later decision explicitly changes this.
13. Use Postgres, Redis, and vector retrieval with metadata filters for the MVP foundation.
14. Keep admin governance workflows separate from user-facing search workflows.
15. Build ingestion observability before expanding advanced AI features.
16. Do not generate or display unsupported answers as truth; cite evidence or mark insufficiency.

## Current Phase

Phase 1: Product Shell.

Goal: Establish the React/Vite product shell, Galaxy root, verified product hubs, six products, universal branches, modules, features, tasks, role/source semantics, Vanilla API v2 registry seed, product overview pages, and base link graph schema.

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
