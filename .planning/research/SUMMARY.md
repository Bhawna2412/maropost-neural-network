# Research Summary

## Stack

Build a TypeScript-first product intelligence operating system with React + Vite + TypeScript on the frontend, Node.js + TypeScript on the backend, Postgres for metadata, Redis for queues, normalized artifact/chunk stores, vector retrieval with metadata filters, and a citation-constrained answer layer.

## Table Stakes

- Ontology spine: Maropost -> Product -> Branch -> Module -> Folder -> Article -> Chunk -> Evidence -> Truth.
- Product hierarchy and module mapping for the six primary Maropost products.
- Universal seven-branch template per product, producing a 42-connector-instance model when fully configured.
- Source registry covering Galaxy Help Articles, Release Notes, API Documentation, Resources & Blogs, Community Discussions, Product Ideas, Training Videos, UAT observations/screenshots, and future internal structured notes.
- Event-driven recursive ingestion with immutable raw payloads, crawl-run observability, retries, dead letters, and circuit breakers.
- Artifact versioning, enrichment, branch-specific chunking, embeddings, evidence tiers, source metadata, and citations.
- Hybrid search with product, branch, module, evidence tier, and freshness filters.
- RBAC-separated admin and user consoles.
- Gap analysis, drift detection, truth governance, conflict resolution, audit logs, and observability.

## Watch Out For

The main risk is building a convincing AI search demo before the evidence layer is reliable. The roadmap should force ontology, connector boundaries, ingestion state, artifact/chunk lineage, citation metadata, evidence tiers, and source health to exist before answer generation, gap analysis, and truth resolution are treated as complete.

## Roadmap Implications

1. Start with Product Shell: React/Vite app, Galaxy root, products, branches, modules, and overview pages.
2. Build Recursive Hierarchy And Ingestion: connectors, raw payloads, artifacts, chunks, embeddings, module mapping, retries, and DLQs.
3. Add Search And Explorer: faceted search, explorer, citations, product-aware answer generation, and feedback.
4. Build Full Connector Suite And Admin Console: all source branch types, source health, ingestion monitoring, RBAC.
5. Add Gap Analyzer And Drift Detection from release notes, KB claims, feedback, no-result searches, and freshness drift.
6. Finish Truth Governance And Observability: evidence ranking, module policies, conflicts, resolved truth records, SLAs, structured logs, alerting, and audit trails.

---
*Research synthesized: 2026-04-28*
