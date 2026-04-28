# Research Summary

## Stack

Build a TypeScript-first product intelligence operating system with React + Vite + TypeScript on the frontend, Node.js + TypeScript on the backend, Postgres for metadata, Redis for queues, normalized artifact/chunk stores, vector retrieval with metadata filters, and a citation-constrained answer layer.

## Table Stakes

- Product identity: a Product Knowledge Operating System, not a chatbot and not only documentation search.
- Ontology spine: Maropost -> Product -> Branch -> Module -> Feature -> Task -> Folder -> Article -> Section -> Chunk -> Evidence -> Truth.
- Core thinking model: Product -> Branch -> Module -> Feature -> Task -> Article -> Section -> Chunk -> Evidence -> Answer.
- Feature and Task/User Journey layers with goals, roles, UI paths, steps, permissions, common errors, related content, and evidence.
- Role awareness for merchant, store staff, admin, developer, support agent, technical writer, product manager, customer success, and future customer.
- Source purpose rules for Help Articles, Release Notes, API Docs, Training Videos, Community, Product Ideas, Resources/Blogs, and UAT/Screenshots.
- Confidence logic based on evidence composition, freshness, agreement, and conflict.
- Link Intelligence Layer: hub links, branch links, canonical URLs, related article links, module-to-module links, cross-product links, release note links, training links, API documentation links, and suggested next-step links must be typed graph relationships.
- Product hierarchy and module mapping for the six primary Maropost products.
- Universal seven-branch template per product, producing a 42-connector-instance model when fully configured.
- Galaxy source topology seeded from `https://galaxy.maropost.com/`, with verified product hubs under `/categories/{product-slug}` and Help Article hubs under `/kb/{product-slug}`.
- Product slug exceptions matter: Neto by Maropost uses `/categories/neto-by-maropost`; `/categories/neto` is invalid. `/categories/retail-cloud` is a separate legacy/coming-soon category and should not be treated as Retail Express.
- Vanilla API v2 source contract at `https://galaxy.maropost.com/api/v2` with Bearer auth metadata, endpoint registry, endpoint groups, permission notes, and product/module/feature/task mappings.
- API-backed ingestion priority for Categories, Knowledge Bases, Knowledge Base Navigation, Articles, Article Revisions, Related Articles, Discussions, Comments, Media, Media Scrape, Search, Tags, Audit Logs, Webhooks, Job Queue health, and governance/ops endpoints where authorized.
- Multimodal/NLP intake for text, links, screenshots/images, videos/transcripts, API endpoint examples, and conversation context.
- Modality-aware artifacts, chunks, embeddings, evidence records, citations, and confidence handling.
- Core UAT/product-observation evidence records for screenshots, videos, notes, links, files, structured observations, environment/build metadata, UI paths, review states, freshness, confidence, and citations.
- System-managed configuration for product data, source rules, connector policies, endpoint registry entries, navigation, dashboard panels, saved views, role visibility, themes, design tokens, status colors, density, chart palettes, icons, and product/branch visual identity.
- Versioned, audited, previewable, reversible, RBAC-controlled configuration with draft/publish and export/import support.
- Stacked application ecosystem direction: advanced gap intelligence, content update workflows, synthetic UAT automation, support copilot, launch readiness, product insights, developer intelligence, and documentation authoring can be built on top of the core knowledge substrate.
- Future synthetic UAT/browser automation as a companion app that can feed normalized product-observation evidence into the knowledge graph, evidence model, and truth governance.
- Source registry covering Galaxy Help Articles, Release Notes, API Documentation, Resources & Blogs, Community Discussions, Product Ideas, Training Videos, UAT observations/screenshots, and future internal structured notes.
- Event-driven recursive ingestion with immutable raw payloads, crawl-run observability, retries, dead letters, and circuit breakers.
- Artifact versioning, enrichment, branch-specific chunking, embeddings, evidence tiers, source metadata, and citations.
- Hybrid search with product, branch, module, evidence tier, and freshness filters.
- RBAC-separated admin and user consoles.
- Gap analysis, drift detection, truth governance, conflict resolution, audit logs, and observability.

## Watch Out For

The main risk is building a convincing AI search demo before the feature/task, role/source, API contract, UAT evidence, multimodal evidence, managed configuration, and relationship layers are reliable. The roadmap should force ontology, feature/task records, source purpose, role-aware retrieval, confidence logic, link relationships, endpoint registry, configuration versioning, connector boundaries, ingestion state, artifact/chunk lineage, modality metadata, citation metadata, evidence tiers, and source health to exist before answer generation, stacked gap analysis, and truth resolution are treated as complete.

## Roadmap Implications

1. Start with Product Shell: React/Vite app, Galaxy root, verified product hub seeds, products, branches, modules, features, tasks, roles, source purposes, Vanilla API v2 registry seed, managed configuration foundation, overview pages, and base link graph schema.
2. Build Recursive Hierarchy And Ingestion: Galaxy navigation/widget discovery, API hierarchy/content/media ingestion, connectors, raw payloads, artifacts, sections, modality-aware chunks, embeddings, module/feature/task mapping, link extraction, retries, and DLQs.
3. Add Search And Explorer: faceted feature/task search, multimodal intent routing, role-aware retrieval, link-aware explorer, citations, product-aware answer generation, suggested next steps, and feedback.
4. Build Full Connector Suite And Admin Console: all source branch types, API/governance signal intake, source health, feature/task correction, link verification, managed data/configuration, design governance, ingestion monitoring, RBAC.
5. Add Knowledge Quality Signals And Ecosystem Readiness: release notes, KB claims, feature/task stale/missing candidates, cross-product dependencies, feedback, no-result searches, product observations, API drift, release alignment, and freshness/link drift shaped for stacked apps.
6. Finish Truth Governance And Observability: confidence logic, evidence ranking, module policies, conflicts, resolved truth records, configuration export/import, SLAs, structured logs, alerting, and audit trails.

---
*Research synthesized: 2026-04-28*
