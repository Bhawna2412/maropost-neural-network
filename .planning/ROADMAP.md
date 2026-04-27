# Roadmap: Maropost Neural Network

**Created:** 2026-04-28
**Granularity:** Coarse
**Requirements covered:** 30/30

## Phase Overview

| Phase | Name | Goal | Requirements | UI hint |
|-------|------|------|--------------|---------|
| 1 | Product Taxonomy And Source Registry | Establish the product/module hierarchy and governed source configuration foundation. | TAX-01, TAX-02, TAX-03, SRC-01, SRC-02, SRC-03 | yes |
| 2 | Recursive Ingestion And Chunking | Ingest source roots recursively, normalize content, and create citation-ready chunks. | ING-01, ING-02, ING-03, ING-04, CHK-01, CHK-02, CHK-03, CHK-04 | yes |
| 3 | Admin Source Health Console | Give admins visibility into ingestion health, mapping quality, failures, and source coverage. | HLT-01, HLT-02, HLT-03, UI-01 | yes |
| 4 | User Search And Cited Answers | Provide product/module discovery, search, cited results, and grounded answer retrieval. | TAX-04, SRCH-01, SRCH-02, SRCH-03, SRCH-04, UI-02, UI-03 | yes |
| 5 | Gap Analysis And Truth Governance | Add confidence rules, weak coverage detection, conflict flags, and evidence-backed gap analysis. | SRCH-05, GOV-01, GOV-02, GOV-03, GOV-04 | yes |

## Phase Details

### Phase 1: Product Taxonomy And Source Registry

**Goal:** Establish the product/module hierarchy and governed source configuration foundation.

**Requirements:** TAX-01, TAX-02, TAX-03, SRC-01, SRC-02, SRC-03

**Success Criteria:**
1. Admin can view and manage all six primary Maropost products.
2. Admin can define modules beneath products and map sources to product/module targets.
3. Source families and roots can be configured with source priority and governance metadata.
4. Product/source configuration is stored in a shape that ingestion, health, search, and governance can reuse.

**Dependencies:** None.

### Phase 2: Recursive Ingestion And Chunking

**Goal:** Ingest source roots recursively, normalize content, and create citation-ready chunks.

**Requirements:** ING-01, ING-02, ING-03, ING-04, CHK-01, CHK-02, CHK-03, CHK-04

**Success Criteria:**
1. Admin can start ingestion for a product, source family, or source root.
2. Recursive discovery records discovered, completed, failed, and retried URLs.
3. Raw captured source content is preserved separately from normalized documents.
4. Normalized documents become chunks with product, module, source family, URL, title, freshness, and citation metadata.
5. Chunks without citation metadata cannot enter the searchable index.

**Dependencies:** Phase 1.

### Phase 3: Admin Source Health Console

**Goal:** Give admins visibility into ingestion health, mapping quality, failures, and source coverage.

**Requirements:** HLT-01, HLT-02, HLT-03, UI-01

**Success Criteria:**
1. Admin can inspect source health by product, module, source family, and source root.
2. Admin can identify stale, failed, duplicate, unmapped, and weakly mapped source content.
3. Crawl failures include actionable details for retry or configuration repair.
4. Admin console navigation separates taxonomy, source registry, ingestion runs, health, mapping, and governance areas.

**Dependencies:** Phase 2.

### Phase 4: User Search And Cited Answers

**Goal:** Provide product/module discovery, search, cited results, and grounded answer retrieval.

**Requirements:** TAX-04, SRCH-01, SRCH-02, SRCH-03, SRCH-04, UI-02, UI-03

**Success Criteria:**
1. User can browse or filter by product and module.
2. User can search indexed documentation with product, module, and source-family constraints.
3. Search results include snippets and citations.
4. User can ask a product knowledge question and receive an answer grounded in cited chunks.
5. User console does not expose admin-only governance controls.

**Dependencies:** Phase 2; benefits from Phase 3 health visibility.

### Phase 5: Gap Analysis And Truth Governance

**Goal:** Add confidence rules, weak coverage detection, conflict flags, and evidence-backed gap analysis.

**Requirements:** SRCH-05, GOV-01, GOV-02, GOV-03, GOV-04

**Success Criteria:**
1. Admin can inspect source priority and confidence rules.
2. System detects missing or weak coverage by product, module, and source family.
3. System flags stale or conflicting source claims for admin review.
4. Gap findings cite the evidence or missing evidence that produced them.
5. User answers refuse or clearly mark insufficiently supported claims.

**Dependencies:** Phases 1-4.

## Coverage Validation

All 30 v1 requirements are mapped to exactly one phase.

---
*Roadmap created: 2026-04-28*
