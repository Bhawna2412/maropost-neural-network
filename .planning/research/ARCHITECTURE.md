# Research: Architecture

## System Shape

Maropost Neural Network should be built as a governed ingestion and retrieval platform.

## Major Components

| Component | Responsibility | Talks To |
|-----------|----------------|----------|
| Product taxonomy | Stores products, modules, hierarchy, aliases, and source mapping rules | Admin console, ingestion, search |
| Source registry | Defines source families, roots, auth assumptions, priority, and crawl policy | Ingestion, governance |
| Recursive ingestion engine | Discovers source pages, captures raw content, records crawl runs and failures | Source registry, raw store, parser |
| Normalization and chunking | Converts source content into structured chunks with metadata and citations | Raw store, metadata DB, vector index |
| Search/retrieval API | Runs keyword, filtered, and semantic retrieval over chunks | User console, AI answer layer |
| Citation answer layer | Produces grounded answers using retrieved chunks only | Search API, user console |
| Source health service | Computes coverage, freshness, failures, duplicate content, and unmapped content | Admin console |
| Gap analysis service | Finds missing, stale, conflicting, or weakly sourced knowledge by product/module/source | Admin console |
| Governance rules | Encodes source priority, confidence, conflict handling, and visibility rules | Search, answer layer, gap analysis |
| Admin console | Manages sources, mappings, crawl runs, health, and governance | Platform APIs |
| User console | Provides product/module browsing, search, and cited answers | Search and answer APIs |

## Data Flow

1. Admin defines products, modules, source families, and source roots.
2. Ingestion runs recursively discover source pages and record crawl metadata.
3. Parsers normalize source pages into canonical documents.
4. Chunking splits canonical documents into retrieval units with citations and taxonomy metadata.
5. Search indexes chunks for filtered keyword and semantic retrieval.
6. User queries retrieve cited chunks and optionally generate grounded answers.
7. Health and gap analysis inspect ingestion output, mapping coverage, freshness, and conflicts.

## Suggested Build Order

1. Product taxonomy and source registry.
2. Recursive ingestion run model and source adapters.
3. Normalization, chunking, and citation metadata.
4. Source health dashboard.
5. User search with citations.
6. Admin/user console separation.
7. Gap analysis and truth governance refinement.

## Boundary Notes

Keep raw source capture, normalized document records, and chunk records separate. Raw capture helps debugging, normalized documents preserve source-level meaning, and chunks support retrieval.
