# Research: Features

## Table Stakes

### Product Taxonomy

- Product registry for Commerce Cloud, Marketing Cloud, Merchandising Cloud, Service Cloud, Neto by Maropost, and Retail Express by Maropost.
- Module mapping beneath each product.
- Source-to-product and source-to-module assignment.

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

### Truth Governance

- Source priority rules.
- Citation confidence.
- Conflict and stale-content flags.
- Gap analysis by product, module, and source family.

### Console Separation

- Admin console for source setup, ingestion runs, source health, mapping, and governance.
- User console for search, cited answers, and product/module navigation.

## Differentiators

- Documentation gap analysis that identifies missing modules, weak coverage, outdated pages, and conflicting source claims.
- Product hierarchy-aware intelligence instead of a flat document search index.
- Governance-first citations that explain source family and trust level.
- UAT/Product Observations as a feedback channel for real product/documentation gaps.

## Anti-Features

- Anonymous AI answers without citations.
- Undifferentiated ingestion where community posts carry the same authority as official documentation.
- A single mixed console where admin governance tasks interrupt user search workflows.
- Manual-only source mapping with no health visibility.

## Feature Dependencies

1. Product taxonomy must exist before useful ingestion mapping.
2. Source registry must exist before recursive ingestion can be governed.
3. Ingestion and chunking must exist before search and citations.
4. Source health must exist before gap analysis is trustworthy.
5. Admin/user console separation should be present before workflows become complex.
