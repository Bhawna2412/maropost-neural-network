# State: Maropost Neural Network

## Project Reference

See: .planning/PROJECT.md (updated 2026-04-28)

**Core value:** Every Maropost product answer can be traced from product hierarchy through source evidence to governed truth, so users get fast answers and admins can prove what is current, stale, missing, or conflicting.
**Current focus:** Phase 1 - Product Shell

## Current Status

Project initialized and architecture-refined from the user brief, DOCX blueprint, and referenced Vercel architecture page. Planning artifacts are ready for Phase 1 discussion and planning.

## Active Phase

| Field | Value |
|-------|-------|
| Phase | 1 |
| Name | Product Shell |
| Status | Pending |
| Goal | Establish the React/Vite product shell, Galaxy root, six products, universal branches, modules, product overview pages, and base link graph schema. |

## Memory

- This is a product intelligence operating system, not a chatbot project.
- The ontology spine is Maropost -> Product -> Branch -> Module -> Folder -> Article -> Chunk -> Evidence -> Truth.
- Link intelligence is a first-class graph layer. Do not store hub links, branch links, canonical URLs, related article links, module links, cross-product dependencies, release note links, training links, API doc links, or suggested next steps only as plain URLs.
- Link relationship records require `from_node`, `to_node`, `relationship_type`, `source`, `confidence`, `created_at`, and `last_verified_at`.
- MVP foundation emphasizes product hierarchy engine, recursive ingestion connectors, artifact/chunk pipeline, search with citations, product-aware answer engine, admin console, source health dashboard, and stale-documentation gap analyzer.
- Truth governance is a core platform concern, not a later cosmetic layer.
- Galaxy source families and adjacent product knowledge sources have different authority levels and must retain source-family metadata.
- Target stack is React + Vite + TypeScript, Node.js + TypeScript, Postgres, Redis, and vector retrieval with metadata filters.

## Next Command

`$gsd-discuss-phase 1`

---
*State updated: 2026-04-28 after Link Intelligence refinement*
