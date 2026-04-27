# Research: Pitfalls

## Common Failure Modes

| Pitfall | Warning Signs | Prevention Strategy | Phase |
|---------|---------------|---------------------|-------|
| Flat document index | Search works only by keyword and cannot answer product/module coverage questions | Make product hierarchy and module mapping first-class before ingestion scale-up | Phase 1 |
| URL-only links | Related articles, hub links, cross-product dependencies, and next steps cannot be queried, verified, scored, or used for reasoning | Store links as graph relationship records with source, confidence, and last verification metadata | Phase 1 |
| Citation loss | Chunks cannot reliably link back to source pages or source families | Require citation metadata on every normalized document and chunk | Phase 2 |
| API as pasted notes | Endpoint lists become stale text and cannot drive ingestion, developer answers, or source health | Store Vanilla API v2 as an endpoint registry with auth, permission, ownership, verification, and mapping metadata | Phase 1 |
| Multimodal evidence flattening | OCR, transcripts, links, and conversations appear as anonymous text with no extraction context or authority | Preserve modality, original asset, extraction metadata, timestamps, source tier, and confidence lineage | Phase 2 |
| Hardcoded operating model | Product/module/source/design changes require code edits, redeploys, or scattered constants | Store operational data, policies, navigation, dashboard panels, and design tokens as validated admin-managed configuration | Phase 1 |
| Uncontrolled design configuration | Admin theme or layout changes can break usability, accessibility, or core workflows | Use guardrails, previews, schema validation, RBAC, rollback, and constrained design-token ranges | Phase 4 |
| Over-trusting low-authority sources | Community or idea content appears as official truth | Add source priority and confidence fields before answer generation | Phase 5 |
| Brittle recursive crawling | Crawl runs fail silently or loop through irrelevant links | Store crawl run state, discovered URLs, retry status, depth rules, and source-family constraints | Phase 2 |
| Unobservable ingestion | Admins cannot tell what is fresh, stale, failed, or unmapped | Build source health before expanding advanced AI features | Phase 3 |
| Premature chatbot focus | UI demo looks impressive but cannot be audited | Require search results and generated answers to expose citations from the start | Phase 4 |
| Blended admin/user workflows | Governance controls confuse ordinary search users | Maintain separate admin and user navigation surfaces | Phase 4 |
| Gap analysis without taxonomy | Gaps are generic and not actionable by product/module owner | Tie gap detection to product, module, source family, and freshness metadata | Phase 5 |
| Gap analysis without relationships | Cross-product dependencies and related documentation gaps are invisible | Feed relationship records into gap and drift analysis | Phase 5 |

## High-Risk Assumptions

- Galaxy source structure may differ across products and source families.
- Product/module hierarchy may need aliases and cross-product mappings.
- Relationship inference may create false module or cross-product dependencies unless confidence and verification state are explicit.
- Some source families may require authorization, special parsing, or manual source seeds.
- UAT/Product Observations may be less structured than official documentation and need explicit confidence handling.
- Vanilla API v2 may expose public navigation while some endpoints require Bearer token permissions, pagination, or role-specific access.
- Videos may not always provide transcripts; screenshots may need OCR quality handling and original-image retention for review.
- Conversation records may contain user-specific context that needs permission and retention rules before production ingestion.
- Admin-managed design settings can drift into inconsistent UI unless the design system exposes constrained tokens and reusable components rather than arbitrary CSS editing.
- Configuration migration between environments can become fragile unless export/import and version history are planned early.
