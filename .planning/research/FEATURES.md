# Research: Features

## Table Stakes

### Product Taxonomy

- Product registry for Commerce Cloud, Marketing Cloud, Merchandising Cloud, Service Cloud, Neto by Maropost, and Retail Express by Maropost.
- Module mapping beneath each product.
- Source-to-product and source-to-module assignment.
- Verified Galaxy hub slugs for each primary product, including `neto-by-maropost` and `retail-express`.

### Galaxy Source Topology

- Galaxy root hub at `https://galaxy.maropost.com/`.
- Product hubs under `/categories/{product-slug}`.
- Help Article hubs under `/kb/{product-slug}`.
- Branch hubs under `/categories/{product-slug}-resources`, `/categories/{product-slug}-training`, `/categories/{product-slug}-discussions`, `/categories/{product-slug}-ideas`, plus product-specific API documentation and release-note links.
- Navigation payload and product hub widgets as seed sources for branch hub relationships.
- Legacy/invalid slug handling: `/categories/neto` is invalid; `/categories/retail-cloud` is separate legacy Retail Cloud.

### Feature And Task Intelligence

- Feature records beneath modules with links to user tasks, UI paths, help articles, release notes, API endpoints, training videos, and known gaps.
- Task records with goal, user role, starting point, UI navigation path, steps, expected result, permissions, common errors, related articles, and evidence.
- Section records beneath articles so chunks can trace to the exact section that supports an answer.
- Feature/task inference from headings, UI labels, category paths, release changes, API endpoints, and training content.

### Role And Source Semantics

- Role-aware retrieval and answer framing for merchant, store staff, admin, developer, support agent, technical writer, product manager, customer success, and future customer.
- Source purpose rules for how-to, change evidence, technical contract, guided learning, pain/confusion, demand signal, education, and product behavior proof.
- Confidence logic that distinguishes high, medium, low, conflict, and uncertain answers based on evidence composition.

### Link Intelligence

- Graph relationship records for product root hub links, branch hub links, canonical URLs, related article links, module-to-module links, cross-product links, release note links, training links, API documentation links, and suggested next-step links.
- Relationship metadata with `from_node`, `to_node`, `relationship_type`, `source`, `confidence`, `created_at`, and `last_verified_at`.
- Admin verification workflow for stale, broken, inferred, or low-confidence relationships.
- Link-aware retrieval that can expand from a chunk/article/module to related evidence and next-step content.

### Vanilla API v2 Source Contract

- API base URL at `https://galaxy.maropost.com/api/v2`.
- Bearer auth metadata with endpoint-level permission/authorization notes.
- Endpoint registry for method, path, group, purpose, authority, pagination behavior, connector ownership, and last verification.
- MVP endpoint groups for hierarchy, articles/revisions/related links, community/ideas/comments, media/scrape/resources, search/tags, and governance/ops signals.
- API endpoint definitions mapped to products, modules, features, tasks, link relationships, and developer-facing evidence.

### Multimodal NLP Processing

- Natural-language intake for text questions, pasted links, screenshots/images, videos/transcripts, API endpoint examples, and conversation context.
- Intent routing that extracts product, branch, module, feature, task, role, evidence need, source family, and modality.
- OCR and visual-context extraction for UAT screenshots and product-observation images.
- Video transcript ingestion and timeline-aware chunking for training content.
- Conversation-turn preservation for community/support/assistant contexts.
- Modality-aware chunks, embeddings, citations, evidence tiers, and confidence handling.

### UAT Evidence Records

- First-class UAT/product-observation evidence records in the core app.
- Structured fields for product, branch, module, feature, task, role, UI path, environment, build/version, observed behavior, expected behavior, result, timestamp, source identity, and review status.
- Attachments for screenshots, videos, transcripts, notes, links, downloaded files, and structured observations.
- Relationships to articles, sections, chunks, release notes, API endpoints, training assets, product ideas, community discussions, and truth records.
- Freshness, confidence, source tier, redaction, retention, RBAC, and export controls.

### System Management And Design Governance

- Admin-managed records for products, branches, modules, features, tasks, roles, source families, evidence tiers, relationship types, and confidence rules.
- Admin-managed connector definitions, endpoint registry entries, credential references, schedules, retry policies, freshness SLAs, crawl limits, and ingestion policies.
- Admin-managed navigation, product page sections, dashboard panels, saved views, default filters, and role-based visibility.
- Admin-managed design tokens for themes, light/dark mode, status colors, density, spacing scale, chart palettes, icon mappings, and product/branch visual identity.
- Versioned, audited, previewable, reversible configuration with draft/publish flow and export/import support.
- Guardrails that keep critical platform behavior in code while allowing operational settings to evolve inside the app.

### Recursive Ingestion

- Source families for Galaxy Help Articles, Release Notes, API Documentation, Training/Videos, Resources & Blogs, Community Discussions, Product Ideas, and UAT/Product Observations.
- Crawl runs with status, timestamps, discovered links, failures, and retry state.
- Recursive discovery from product roots into child pages and structured branches.

### Chunking And Retrieval

- Content normalization into chunks.
- Chunk metadata for source URL, source family, product, module, title, freshness, and citation fields.
- Hybrid search across product, module, keyword, and semantic meaning.
- Result snippets with citations.

### Source Health

- Source coverage, freshness, crawl failures, duplicate detection, and unmapped content.
- Admin visibility into ingestion health by product and source family.

### Knowledge Quality And Stacked Gap Readiness

- Core app should emit knowledge quality signals and evidence structures that a future stacked gap app can consume.
- Candidate signal types include missing coverage, stale evidence, weak evidence, unmapped content, source health issues, broken relationships, API drift hints, release-note mismatch hints, and product-observation mismatch hints.
- Advanced gap scoring, conflict analysis, remediation suggestions, and content update workflows should live in a stacked Gap Intelligence And Content Update app.
- Future browser/UAT automation should integrate as an adjacent evidence source, not replace the core knowledge platform.

### Truth Governance

- Source priority rules.
- Citation confidence.
- Conflict and stale-content flags.
- Gap analysis by product, module, and source family.

### Console Separation

- Admin console for source setup, ingestion runs, source health, mapping, and governance.
- User console for search, cited answers, and product/module navigation.

## Differentiators

- Ecosystem-ready knowledge quality signals that future stacked gap intelligence can use to identify missing modules, weak coverage, outdated pages, and conflicting source claims.
- Ecosystem-ready model where search, citations, source health, product observations, link intelligence, and truth governance feed future stacked gap intelligence.
- Feature/task-aware answers instead of article-name matching.
- Role-aware answers that adapt to developer, store staff, admin, support, writer, product, and customer-success needs.
- Product hierarchy-aware intelligence instead of a flat document search index.
- Link-aware product intelligence instead of URL-only navigation.
- Governance-first citations that explain source family and trust level.
- UAT/Product Observations as a feedback channel for real product/documentation gaps.
- In-app system management so admins can evolve data, ingestion behavior, navigation, dashboards, and approved design settings without developer-only releases.

## Anti-Features

- Anonymous AI answers without citations.
- Generic answers that ignore role, feature, task, UI path, permissions, or source purpose.
- Undifferentiated ingestion where community posts carry the same authority as official documentation.
- Storing important relationships only as plain URL strings.
- Hardcoding products, modules, connector rules, dashboards, themes, or design tokens that should be admin-managed.
- A single mixed console where admin governance tasks interrupt user search workflows.
- Manual-only source mapping with no health visibility.

## Feature Dependencies

1. Product taxonomy and verified Galaxy product hub seeds must exist before useful ingestion mapping.
2. Feature/task schema must exist before enrichment starts inferring user journeys from documentation.
3. Role and source-purpose metadata must exist before retrieval can provide role-appropriate answers.
4. Link graph schema must exist before ingestion starts emitting canonical, related, module, and cross-product relationships.
5. API source contract and endpoint registry must exist before API-backed ingestion can be governed.
6. Multimodal artifact metadata must exist before OCR, transcript, link scrape, or conversation evidence is indexed.
7. UAT evidence schema must exist before UAT screenshots, notes, videos, or future automation outputs become trusted evidence.
8. Managed configuration schema must exist before admin screens start editing products, source rules, connector behavior, navigation, dashboards, or design settings.
9. Source registry and branch hub discovery must exist before recursive ingestion can be governed.
10. Ingestion and chunking must exist before search and citations.
11. Source health, link verification, and evidence lineage must exist before stacked gap analysis is trustworthy.
12. Admin/user console separation should be present before workflows become complex.
