# Maropost Neural Network

## What This Is

Maropost Neural Network is an AI-powered Product Knowledge Operating System for Maropost. It converts fragmented product knowledge into a structured, searchable, evidence-backed product brain across Commerce Cloud, Marketing Cloud, Merchandising Cloud, Service Cloud, Neto by Maropost, and Retail Express by Maropost.

This is not a chatbot. This is not only documentation search. It understands what exists, where it exists, what changed, what is outdated, what is connected, and what evidence proves it.

## Core Value

Maropost Neural Network should become the internal product brain that knows every product, every module, every feature, every source, every change, and every gap - with evidence.

Ecosystem outcome: gap detection. The original business problem is finding and resolving gaps between product reality, release changes, help documentation, API contracts, training, community signals, and user needs. Maropost Neural Network should provide the deep knowledge and evidence substrate for that outcome; advanced gap analysis and content update workflows can be stacked on top later.

Depth requirement: this app must develop enhanced, layered, deep understanding of Maropost knowledge before adjacent products are stacked onto it. Integrations should depend on this knowledge core, not dilute it.

## Requirements

### Validated

(None yet - ship to validate)

### Active

- [ ] Implement the ontology spine: Maropost -> Product -> Branch -> Module -> Feature -> Task -> Folder -> Article -> Section -> Chunk -> Evidence -> Truth.
- [ ] Build the six-product hierarchy and universal branch template.
- [ ] Implement Feature and Task/User Journey layers so the system understands user goals, UI paths, steps, permissions, common errors, and expected results.
- [ ] Implement Role Awareness for merchants, store staff, admins, developers, support agents, technical writers, product managers, customer success, and future customers.
- [ ] Implement Source Purpose and Confidence Logic so each answer reflects source authority, source intent, freshness, agreement, conflict, and uncertainty.
- [ ] Implement a Link Intelligence Layer that stores hub links, canonical URLs, related links, module links, source links, cross-product dependencies, and suggested next steps as graph relationship records.
- [ ] Implement Vanilla API v2 source contract support with endpoint registry, Bearer auth metadata, hierarchy/article/community/media/governance endpoint groups, and product/module/feature/task mappings.
- [ ] Implement multimodal NLP intake for text, links, screenshots/images, videos/transcripts, API endpoint examples, and conversation context.
- [ ] Implement UAT/product-observation evidence records so screenshots, videos, notes, links, files, and structured observations become first-class evidence inside the app.
- [ ] Implement system-managed configuration and design governance so admin data, ingestion rules, navigation, dashboards, themes, design tokens, and UI visibility can be managed in-app rather than hardcoded.
- [ ] Implement recursive ingestion connectors and event-driven processing.
- [ ] Preserve immutable raw payloads, canonical artifacts, artifact versions, chunks, embeddings, and evidence records.
- [ ] Provide search, explorer, product-aware answers, and citation-backed retrieval.
- [ ] Provide admin console workflows for connectors, ingestion runs, source health, module policies, gap review, conflicts, and audit logs.
- [ ] Provide knowledge quality signals and integration-ready evidence outputs for future stacked gap intelligence and content update applications.
- [ ] Establish truth governance with evidence tiers, source priority, conflict resolution, and human approval where needed.

### Out of Scope

- Replacing Galaxy as the canonical documentation authoring system - Galaxy remains a source of truth for product documentation.
- Fully autonomous product documentation publishing - MVP focuses on intelligence, evidence, gaps, and review workflows before write-back automation.
- Complete coverage of every historical Maropost source on day one - MVP prioritizes clean recursive ingestion and source health for the named source families.
- Customer-specific private support data - MVP uses product knowledge sources, UAT/product observations, and public or authorized product documentation inputs.
- Treating AI assistants as the primary product surface - AI assistants are consumers of the intelligence layer, not the system definition.

## Context

The product exists to make Maropost product knowledge navigable and trustworthy across a broad product suite. Primary products are Commerce Cloud, Marketing Cloud, Merchandising Cloud, Service Cloud, Neto by Maropost, and Retail Express by Maropost.

Core sources include Galaxy Help Articles, Release Notes, API Documentation, Resources & Blogs, Community Discussions, Product Ideas, Training Videos, future internal structured notes, and UAT observations/screenshots. These sources differ in reliability, structure, freshness, and intent, so ingestion must preserve source identity and governance metadata rather than flattening everything into anonymous text.

Galaxy source root is `https://galaxy.maropost.com/`. Product hubs use `/categories/{product-slug}`. Verified primary product hubs are Commerce Cloud (`/categories/commerce-cloud`), Marketing Cloud (`/categories/marketing-cloud`), Merchandising Cloud (`/categories/merchandising-cloud`), Service Cloud (`/categories/service-cloud`), Neto by Maropost (`/categories/neto-by-maropost`), and Retail Express by Maropost (`/categories/retail-express`). `/categories/neto` is not valid, and `/categories/retail-cloud` is a separate legacy/coming-soon Retail Cloud category.

Galaxy Vanilla API v2 lives at `https://galaxy.maropost.com/api/v2` with Bearer auth. The hub is public, but endpoint access still needs to be modeled by permission and authorization metadata. The MVP should prioritize hierarchy and content discovery through Categories, Knowledge Bases, Knowledge Base Navigation, Articles, Article Revisions, Related Articles, Discussions, Comments, Media, Search, Tags, Audit Logs, Webhooks, Job Queue health, and governance/ops endpoints where authorized.

The system must also process product intelligence inputs beyond text articles: pasted links, screenshots, UAT images, training videos, transcripts, API endpoint definitions/examples, and conversation threads. These inputs should become modality-aware artifacts, chunks, evidence records, and graph relationships with source tier and confidence intact.

The app should be manageable from within the system. Product data, source rules, connector behavior, endpoint registry entries, navigation, dashboards, saved views, role visibility, and approved design settings should be database-managed, versioned, audited, previewable configuration. Code should provide safe platform primitives and guardrails rather than hardcoding operational assumptions.

UAT evidence records belong in the core app. Screenshots, videos, notes, links, files, and structured product observations must be stored as first-class evidence with product, module, feature, task, role, UI path, environment, build/version, review state, freshness, confidence, and citation metadata.

Advanced gap analysis, conflicting-content analysis, and content update workflows should be stacked applications built after the knowledge core is reliable. Search, citations, hierarchy, source health, UAT evidence, link intelligence, and truth governance should still shape their data so those stacked apps can identify what is missing, stale, contradictory, weakly evidenced, mismapped, broken, undocumented, or out of sync with release/product behavior.

Synthetic UAT automation should be treated as a future companion app that stacks with Maropost Neural Network after the knowledge system is established. This app should be designed so a later browser/UAT automation product can feed product-observation evidence into the same ontology, evidence, gap, and truth-governance model without forcing automation into the MVP core.

The architecture follows the blueprint from `/Users/0441mpind/Desktop/maropost-knowledge-universe-blueprint.docx`, the referenced Vercel architecture page, and the shared loose system architecture image. The key structural idea is a layered system: source hierarchy, feature/task intelligence, role awareness, source purpose, link intelligence, Vanilla API source contract, system management/design governance, multimodal intake, connector, processing, storage, intelligence, truth/governance, application, and observability.

The MVP is a clean foundation for deep knowledge and future gap intelligence: product hierarchy engine, recursive ingestion connectors, artifact and chunk pipeline, UAT evidence records, search with citations, product-aware answer engine, admin console, source health dashboard, and knowledge quality signals. Later stacked applications should build on this foundation instead of bypassing it.

Target stack: React + Vite + TypeScript frontend, Node.js + TypeScript backend, Postgres metadata store, Redis queue, and vector retrieval with metadata filters.

## Constraints

- **Source fidelity**: Every searchable chunk and answer must retain source URL, source family, product, module, and citation metadata - trust depends on traceability.
- **Product identity**: This is a Product Knowledge Operating System, not a chatbot and not only documentation search.
- **Ontology spine**: Every component must trace lineage through Maropost -> Product -> Branch -> Module -> Feature -> Task -> Folder -> Article -> Section -> Chunk -> Evidence -> Truth.
- **Feature/task cognition**: Users ask about tasks and features, not article names; feature and task records must be first-class.
- **Role awareness**: Same feature, different answer; developer, store staff, support, writer, product, admin, and customer-success questions need different evidence emphasis.
- **Source purpose**: Help articles explain how, release notes explain what changed, API docs define technical behavior, training teaches workflows, community shows confusion, ideas show demand, resources educate, and UAT/screenshots prove behavior.
- **Confidence logic**: High confidence requires agreeing evidence across strong source types; stale or low-authority-only evidence must be marked as low confidence or conflict.
- **Link intelligence**: Links must be graph relationships with `from_node`, `to_node`, `relationship_type`, `source`, `confidence`, `created_at`, and `last_verified_at`; do not model important links as plain URL strings only.
- **Vanilla API source contract**: API endpoints must be modeled as registry records with method, path, resource group, auth/permission metadata, purpose, last verification, connector ownership, and product/module/feature/task mappings.
- **Multimodal NLP**: Text, links, images, screenshots, videos, transcripts, API examples, and conversations must preserve modality, source tier, extraction metadata, and evidence lineage.
- **Managed configuration**: Product data, source rules, ingestion policies, navigation, dashboards, design tokens, theme settings, and UI visibility rules must be admin-managed, versioned, audited, previewable, and guarded by RBAC.
- **UAT evidence in core**: UAT/product-observation records are part of the core app because they make the knowledge model comprehensive and grounded in product behavior.
- **Stacked gap/update apps**: Advanced gap analysis, conflicting-content detection, and content update workflows should be separate stacked applications that integrate with this knowledge substrate.
- **Future UAT integration**: Browser-based UAT automation should be a companion app/integration later; Maropost Neural Network should be ready to consume its observations as evidence without becoming primarily an automation runner.
- **Product hierarchy**: Content must map to products, branches, modules, folders, articles, chunks, and evidence records - cross-product search, knowledge quality signals, and future stacked gap analysis depend on structured taxonomy.
- **Governance**: Conflicting or weakly sourced information must be flagged, not silently blended - the platform is a truth-governed knowledge layer.
- **MVP scope**: Build hierarchy, ingestion, artifact/chunk pipeline, UAT evidence records, source health, search, answers, admin console, and knowledge quality signals before stacked gap/update automation - a clean base prevents brittle AI behavior later.
- **Administrative separation**: Admin source management and user-facing discovery must be distinct surfaces - governance users and search users have different workflows.
- **Enterprise UI**: The interface should be clean, modular, fast to navigate, dark/light capable, and graph/dashboard friendly.

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Use Galaxy and related source families as the initial knowledge corpus | The mission centers on product documentation intelligence from Galaxy sources and adjacent product knowledge channels | - Pending |
| Treat product hierarchy and module mapping as first-class data | Gap analysis, source governance, and product-scoped search require taxonomy-aware content | - Pending |
| Separate admin and user consoles in the MVP | Source health and governance workflows should not clutter the end-user discovery experience | - Pending |
| Build truth governance into the foundation | AI answers are only useful if citations, source priority, and conflicts are visible | - Pending |
| Use React + Vite + TypeScript for frontend | User specified the frontend stack and the UI should behave like an enterprise dashboard rather than a content site | - Pending |
| Use Node.js + TypeScript, Postgres, Redis, and vector retrieval | User specified the backend, database, queue, and search direction for the platform foundation | - Pending |
| Follow the layered architecture from the blueprint and Vercel reference | The platform needs explicit source hierarchy, link intelligence, connector, processing, storage, intelligence, governance, application, and observability boundaries | - Pending |
| Add Link Intelligence as a first-class graph layer | Hub links, branch links, canonical URLs, related links, module dependencies, cross-product dependencies, source references, and next-step suggestions must be queryable relationships, not plain URL fields | - Pending |
| Add Feature and Task/User Journey layers | Product answers need to resolve user goals, features, UI paths, steps, permissions, common errors, and evidence instead of only matching article names | - Pending |
| Add Role Awareness, Source Purpose, and Confidence Logic | Same feature needs different evidence and answer framing depending on role, source intent, freshness, agreement, and conflicts | - Pending |
| Treat Galaxy navigation as the source topology seed | Product and branch hub links should be discovered from `https://galaxy.maropost.com/` navigation/payload and stored as graph relationships | - Pending |
| Treat Vanilla API v2 as a source contract | Categories, KB navigation, articles, revisions, discussions, media, search, tags, audit, webhook, and governance endpoints provide structured ingestion and operational signals | - Pending |
| Add multimodal NLP intake to the foundation | Product intelligence must understand requests and evidence from links, screenshots, videos, transcripts, API examples, and conversations, not just text articles | - Pending |
| Make configuration and design system-managed | The platform must be operated and evolved through admin-managed data, policies, navigation, dashboards, and design tokens instead of hardcoded assumptions | - Pending |
| Keep advanced gap intelligence as a stacked app | The original business problem is gap detection, but the core app should first become the deep knowledge substrate that a dedicated gap intelligence app can consume | - Pending |
| Keep Synthetic UAT Automation as a future companion app | Controlled browser journeys can later validate real product behavior and feed observations into this knowledge system without distracting from the core deep-knowledge platform | - Pending |
| Store UAT evidence in the core app | Product observations, screenshots, videos, notes, files, and UAT records are necessary evidence for a comprehensive product knowledge system | - Pending |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `$gsd-transition`):
1. Requirements invalidated? Move to Out of Scope with reason
2. Requirements validated? Move to Validated with phase reference
3. New requirements emerged? Add to Active
4. Decisions to log? Add to Key Decisions
5. "What This Is" still accurate? Update if drifted

**After each milestone** (via `$gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check - still the right priority?
3. Audit Out of Scope - reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-04-28 after UAT evidence and stacked apps refinement*
