# Requirements: Maropost Neural Network

**Defined:** 2026-04-28
**Core Value:** Users can find trustworthy, cited Maropost product knowledge across products and modules while admins can prove where that knowledge came from and where it is missing.

## v1 Requirements

### Product Taxonomy

- [ ] **TAX-01**: Admin can manage the primary product registry for Commerce Cloud, Marketing Cloud, Merchandising Cloud, Service Cloud, Neto by Maropost, and Retail Express by Maropost.
- [ ] **TAX-02**: Admin can define modules beneath each product.
- [ ] **TAX-03**: Admin can map source roots and discovered pages to products and modules.
- [ ] **TAX-04**: User can filter discovery by product and module.

### Source Registry

- [ ] **SRC-01**: Admin can register source families for Galaxy Help Articles, Release Notes, API Documentation, Training/Videos, Resources & Blogs, Community Discussions, Product Ideas, and UAT/Product Observations.
- [ ] **SRC-02**: Admin can configure source roots for each product and source family.
- [ ] **SRC-03**: System records source priority, source type, and governance metadata for each source family.

### Recursive Ingestion

- [ ] **ING-01**: Admin can start an ingestion run for a product, source family, or source root.
- [ ] **ING-02**: System recursively discovers child pages from configured source roots within source-specific boundaries.
- [ ] **ING-03**: System records ingestion run status, discovered URLs, completed URLs, failed URLs, timestamps, and retry state.
- [ ] **ING-04**: System stores raw captured source content separately from normalized documents.

### Chunking And Citations

- [ ] **CHK-01**: System normalizes captured source content into canonical document records.
- [ ] **CHK-02**: System chunks normalized documents into retrieval units.
- [ ] **CHK-03**: Every chunk stores source URL, title, source family, product, module, freshness metadata, and citation fields.
- [ ] **CHK-04**: System prevents uncited chunks from entering the searchable index.

### Source Health

- [ ] **HLT-01**: Admin can view ingestion health by product, module, source family, and source root.
- [ ] **HLT-02**: Admin can identify stale, failed, duplicate, unmapped, and weakly mapped source content.
- [ ] **HLT-03**: System surfaces crawl failures with enough detail to retry or correct source configuration.

### Search And Citations

- [ ] **SRCH-01**: User can search across indexed product documentation.
- [ ] **SRCH-02**: User can constrain search by product, module, and source family.
- [ ] **SRCH-03**: User can view search results with snippets and citations.
- [ ] **SRCH-04**: User can ask a product knowledge question and receive an answer grounded in cited chunks.
- [ ] **SRCH-05**: System refuses or clearly marks answers when cited evidence is insufficient.

### Console Separation

- [ ] **UI-01**: Admin console exposes product taxonomy, source registry, ingestion runs, source health, mapping, and governance workflows.
- [ ] **UI-02**: User console exposes product/module navigation, search, cited results, and grounded answers.
- [ ] **UI-03**: Admin-only governance controls are not visible in the user console.

### Gap Analysis And Truth Governance

- [ ] **GOV-01**: Admin can define or inspect source priority and confidence rules.
- [ ] **GOV-02**: System detects missing or weak documentation coverage by product, module, and source family.
- [ ] **GOV-03**: System flags stale or conflicting source claims for admin review.
- [ ] **GOV-04**: Gap analysis references the source evidence or absence that caused each finding.

## v2 Requirements

### Automation

- **AUTO-01**: System can recommend documentation updates from detected gaps.
- **AUTO-02**: System can draft documentation changes for human approval.
- **AUTO-03**: System can sync approved changes back to an authoring workflow.

### Integrations

- **INT-01**: System can ingest customer-specific private support data with permissions.
- **INT-02**: System can connect to internal product telemetry or support ticket systems.
- **INT-03**: System can expose documentation intelligence through an external API.

### Advanced Governance

- **AGOV-01**: System can maintain historical truth timelines for changing product behavior.
- **AGOV-02**: System can compare documentation claims against UAT/Product Observations automatically.

## Out of Scope

| Feature | Reason |
|---------|--------|
| Replacing Galaxy authoring | MVP consumes and governs source knowledge; it does not replace the canonical authoring system. |
| Autonomous publishing | Write-back automation should wait until ingestion, citations, and governance are proven. |
| Private customer data ingestion | Adds security and permissions complexity beyond the MVP foundation. |
| Full historical source coverage | MVP focuses on clean ingestion and health for core source families before expanding breadth. |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| TAX-01 | Phase 1 | Pending |
| TAX-02 | Phase 1 | Pending |
| TAX-03 | Phase 1 | Pending |
| TAX-04 | Phase 4 | Pending |
| SRC-01 | Phase 1 | Pending |
| SRC-02 | Phase 1 | Pending |
| SRC-03 | Phase 1 | Pending |
| ING-01 | Phase 2 | Pending |
| ING-02 | Phase 2 | Pending |
| ING-03 | Phase 2 | Pending |
| ING-04 | Phase 2 | Pending |
| CHK-01 | Phase 2 | Pending |
| CHK-02 | Phase 2 | Pending |
| CHK-03 | Phase 2 | Pending |
| CHK-04 | Phase 2 | Pending |
| HLT-01 | Phase 3 | Pending |
| HLT-02 | Phase 3 | Pending |
| HLT-03 | Phase 3 | Pending |
| SRCH-01 | Phase 4 | Pending |
| SRCH-02 | Phase 4 | Pending |
| SRCH-03 | Phase 4 | Pending |
| SRCH-04 | Phase 4 | Pending |
| SRCH-05 | Phase 5 | Pending |
| UI-01 | Phase 3 | Pending |
| UI-02 | Phase 4 | Pending |
| UI-03 | Phase 4 | Pending |
| GOV-01 | Phase 5 | Pending |
| GOV-02 | Phase 5 | Pending |
| GOV-03 | Phase 5 | Pending |
| GOV-04 | Phase 5 | Pending |

**Coverage:**
- v1 requirements: 30 total
- Mapped to phases: 30
- Unmapped: 0

---
*Requirements defined: 2026-04-28*
*Last updated: 2026-04-28 after roadmap creation*
