# Research Summary

## Stack

Build a TypeScript-first web platform with a relational metadata database, recursive ingestion jobs, normalized document and chunk stores, hybrid retrieval, and a citation-constrained AI layer. PostgreSQL plus pgvector is a strong MVP direction because taxonomy, source health, chunks, and governance metadata all need to stay queryable together.

## Table Stakes

- Product hierarchy and module mapping for the six primary Maropost products.
- Source registry covering Galaxy Help Articles, Release Notes, API Documentation, Training/Videos, Resources & Blogs, Community Discussions, Product Ideas, and UAT/Product Observations.
- Recursive ingestion with crawl-run observability.
- Chunking with source metadata and citations.
- Hybrid search with product/module filters.
- Admin source health and user-facing search separation.
- Truth governance for source priority, confidence, conflicts, and gaps.

## Watch Out For

The main risk is building a convincing AI search demo before the evidence layer is reliable. The roadmap should force taxonomy, ingestion state, citation metadata, and source health to exist before answer generation and gap analysis are treated as complete.

## Roadmap Implications

1. Start with product taxonomy and source registry.
2. Build recursive ingestion and chunk metadata before user search.
3. Add source health before advanced gap analysis.
4. Keep admin and user consoles separate in the MVP.
5. Treat truth governance as a platform layer that search, answers, and gap analysis all use.

---
*Research synthesized: 2026-04-28*
