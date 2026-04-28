# Research: Architecture

## System Shape

Maropost Neural Network should be built as a Product Knowledge Operating System with explicit layers: source hierarchy, feature/task intelligence, role/source semantics, link intelligence, Vanilla API source contract, system management/design governance, multimodal intake, connector, processing, storage, intelligence, truth/governance, application, and observability.

## Major Components

| Component | Responsibility | Talks To |
|-----------|----------------|----------|
| Product taxonomy | Stores products, modules, hierarchy, aliases, and source mapping rules | Admin console, ingestion, search |
| Feature and task intelligence | Stores features, user tasks, UI paths, permissions, common errors, article sections, and known gaps | Search, answers, knowledge quality signals, admin console |
| Role and source semantics | Stores role profiles, source purposes, and retrieval preferences for different user needs | Intent router, retrieval, answer layer |
| Link intelligence | Stores hub links, canonical URLs, related article links, module dependencies, cross-product dependencies, release note links, training links, API documentation links, and next-step links as graph relationships | Search, answers, governance, future stacked gap apps |
| Vanilla API source contract | Stores API base URL, endpoint registry, endpoint groups, Bearer auth metadata, permission notes, last verification, and mapping targets | Source registry, connectors, admin console, developer retrieval |
| System management and design governance | Stores admin-managed product/source/configuration, navigation, dashboard, theme, design-token, preview, versioning, and export/import settings | Admin console, application shell, audit, RBAC |
| Multimodal intake | Normalizes text, links, images/screenshots, videos/transcripts, conversations, and API examples into artifacts with modality metadata | Processing pipeline, evidence store, intent router |
| Source registry | Defines source families, roots, auth assumptions, priority, and crawl policy | Ingestion, governance |
| Connector layer | Manages 42 product/branch connector instances with product-isolated credentials | Source registry, queue, raw payload store |
| Recursive ingestion engine | Discovers source pages, captures raw content, records crawl runs and failures | Source registry, raw payload store, event bus |
| Processing pipeline | Runs normalize, enrich, chunk, embed, and module mapping stages | Raw store, artifact store, chunk store, vector index |
| Search/retrieval API | Runs keyword, filtered, and semantic retrieval over chunks | User console, AI answer layer |
| Citation answer layer | Produces grounded answers using retrieved chunks only | Search API, user console |
| Source health service | Computes coverage, freshness, failures, duplicate content, and unmapped content | Admin console |
| Knowledge quality signal service | Finds candidate missing, stale, conflicting, weakly sourced, or policy-drifted knowledge for evidence review and future stacked gap apps | Admin console, intelligence layer |
| Truth governance | Encodes evidence tiers, source priority, module policies, conflict handling, human approvals, and resolved truth records | Search, answer layer, future stacked gap apps |
| Observability | Tracks freshness SLAs, pipeline SLAs, queues, retries, dead letters, circuit breakers, logs, alerts, and audit events | Admin console, operations |
| Admin console | Manages sources, mappings, crawl runs, health, and governance | Platform APIs |
| User console | Provides product/module browsing, search, and cited answers | Search and answer APIs |

## Data Flow

1. Admin seeds Galaxy root and verified product hub links, then defines products, branches, modules, features, tasks, roles, source purposes, connector instances, source roots, navigation, dashboards, and design settings through managed configuration.
2. Vanilla API v2 is registered as `https://galaxy.maropost.com/api/v2` with Bearer auth metadata, endpoint groups, and permission notes.
3. Galaxy navigation, product hub widgets, Categories, Knowledge Bases, Knowledge Base Navigation, Articles, Article Revisions, Discussions, Comments, Media, Search, Tags, Audit Logs, and Webhooks are parsed where authorized to discover hierarchy and relationships.
4. Connectors fetch source content, store immutable raw payloads, and publish queue events.
5. Multimodal intake normalizes links, OCR outputs, screenshots, video transcripts, conversation turns, and API endpoint definitions into canonical artifacts with modality metadata.
6. Processing workers normalize payloads into canonical artifacts with version history and content hashes.
7. Enrichment extracts headings, sections, feature candidates, task candidates, UI paths, module candidates, API endpoints, media references, keywords, and KB claims.
8. Chunking creates branch-specific and modality-specific chunks with citations, evidence tiers, freshness, confidence, and module/feature/task metadata.
9. Embeddings are generated and stored for vector retrieval with product/branch/module/feature/task/modality filters.
10. User queries run through multimodal intent routing, role-aware retrieval, tier-aware retrieval, evidence ranking, and cited answer generation.
11. Configuration and design changes are versioned, validated, audited, previewed, published, rolled back, and exported/imported through admin workflows.
12. Gap, drift, and governance services inspect release changes, KB claims, feature/task coverage, API drift, multimodal observations, freshness, feedback, conflicts, and evidence quality.

## Suggested Build Order

1. Product Shell.
2. Recursive Hierarchy And Ingestion.
3. Search And Explorer.
4. Full Connector Suite And Admin Console.
5. Knowledge Quality Signals And Ecosystem Readiness.
6. Truth Governance And Observability.

## Boundary Notes

Keep raw source capture, normalized document records, and chunk records separate. Raw capture helps debugging, normalized documents preserve source-level meaning, and chunks support retrieval.

Preserve the ontology spine everywhere:

```text
Maropost -> Product -> Branch -> Module -> Feature -> Task -> Folder -> Article -> Section -> Chunk -> Evidence -> Truth
```
