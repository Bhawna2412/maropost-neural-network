# Research: Pitfalls

## Common Failure Modes

| Pitfall | Warning Signs | Prevention Strategy | Phase |
|---------|---------------|---------------------|-------|
| Flat document index | Search works only by keyword and cannot answer product/module coverage questions | Make product hierarchy and module mapping first-class before ingestion scale-up | Phase 1 |
| Citation loss | Chunks cannot reliably link back to source pages or source families | Require citation metadata on every normalized document and chunk | Phase 2 |
| Over-trusting low-authority sources | Community or idea content appears as official truth | Add source priority and confidence fields before answer generation | Phase 5 |
| Brittle recursive crawling | Crawl runs fail silently or loop through irrelevant links | Store crawl run state, discovered URLs, retry status, depth rules, and source-family constraints | Phase 2 |
| Unobservable ingestion | Admins cannot tell what is fresh, stale, failed, or unmapped | Build source health before expanding advanced AI features | Phase 3 |
| Premature chatbot focus | UI demo looks impressive but cannot be audited | Require search results and generated answers to expose citations from the start | Phase 4 |
| Blended admin/user workflows | Governance controls confuse ordinary search users | Maintain separate admin and user navigation surfaces | Phase 4 |
| Gap analysis without taxonomy | Gaps are generic and not actionable by product/module owner | Tie gap detection to product, module, source family, and freshness metadata | Phase 5 |

## High-Risk Assumptions

- Galaxy source structure may differ across products and source families.
- Product/module hierarchy may need aliases and cross-product mappings.
- Some source families may require authorization, special parsing, or manual source seeds.
- UAT/Product Observations may be less structured than official documentation and need explicit confidence handling.
