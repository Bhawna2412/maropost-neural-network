# Research: Architecture

## System Shape

Maropost Neural Network should be built as a Product Knowledge Operating System with explicit layers: source hierarchy, feature/task intelligence, role/source semantics, link intelligence, connector, processing, storage, intelligence, truth/governance, application, and observability.

## Major Components

| Component | Responsibility | Talks To |
|-----------|----------------|----------|
| Product taxonomy | Stores products, modules, hierarchy, aliases, and source mapping rules | Admin console, ingestion, search |
| Feature and task intelligence | Stores features, user tasks, UI paths, permissions, common errors, article sections, and known gaps | Search, answers, gap analysis, admin console |
| Role and source semantics | Stores role profiles, source purposes, and retrieval preferences for different user needs | Intent router, retrieval, answer layer |
| Link intelligence | Stores hub links, canonical URLs, related article links, module dependencies, cross-product dependencies, release note links, training links, API documentation links, and next-step links as graph relationships | Search, answers, gap analysis, governance |
| Source registry | Defines source families, roots, auth assumptions, priority, and crawl policy | Ingestion, governance |
| Connector layer | Manages 42 product/branch connector instances with product-isolated credentials | Source registry, queue, raw payload store |
| Recursive ingestion engine | Discovers source pages, captures raw content, records crawl runs and failures | Source registry, raw payload store, event bus |
| Processing pipeline | Runs normalize, enrich, chunk, embed, and module mapping stages | Raw store, artifact store, chunk store, vector index |
| Search/retrieval API | Runs keyword, filtered, and semantic retrieval over chunks | User console, AI answer layer |
| Citation answer layer | Produces grounded answers using retrieved chunks only | Search API, user console |
| Source health service | Computes coverage, freshness, failures, duplicate content, and unmapped content | Admin console |
| Gap and drift service | Finds missing, stale, conflicting, weakly sourced, or policy-drifted knowledge | Admin console, intelligence layer |
| Truth governance | Encodes evidence tiers, source priority, module policies, conflict handling, human approvals, and resolved truth records | Search, answer layer, gap analysis |
| Observability | Tracks freshness SLAs, pipeline SLAs, queues, retries, dead letters, circuit breakers, logs, alerts, and audit events | Admin console, operations |
| Admin console | Manages sources, mappings, crawl runs, health, and governance | Platform APIs |
| User console | Provides product/module browsing, search, and cited answers | Search and answer APIs |

## Data Flow

1. Admin seeds Galaxy root and verified product hub links, then defines products, branches, modules, features, tasks, roles, source purposes, connector instances, and source roots.
2. Galaxy navigation and product hub widgets are parsed to discover branch hubs and related source links.
3. Connectors fetch source content, store immutable raw payloads, and publish queue events.
4. Processing workers normalize payloads into canonical artifacts with version history and content hashes.
5. Enrichment extracts headings, sections, feature candidates, task candidates, UI paths, module candidates, references, keywords, and KB claims.
6. Chunking creates branch-specific chunks with citations, evidence tiers, freshness, confidence, and module/feature/task metadata.
7. Embeddings are generated and stored for vector retrieval with product/branch/module/feature/task filters.
8. User queries run through intent routing, role-aware retrieval, tier-aware retrieval, evidence ranking, and cited answer generation.
9. Gap, drift, and governance services inspect release changes, KB claims, feature/task coverage, freshness, feedback, conflicts, and evidence quality.

## Suggested Build Order

1. Product Shell.
2. Recursive Hierarchy And Ingestion.
3. Search And Explorer.
4. Full Connector Suite And Admin Console.
5. Gap Analyzer And Drift Detection.
6. Truth Governance And Observability.

## Boundary Notes

Keep raw source capture, normalized document records, and chunk records separate. Raw capture helps debugging, normalized documents preserve source-level meaning, and chunks support retrieval.

Preserve the ontology spine everywhere:

```text
Maropost -> Product -> Branch -> Module -> Feature -> Task -> Folder -> Article -> Section -> Chunk -> Evidence -> Truth
```
