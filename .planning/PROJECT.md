# Maropost Neural Network

## What This Is

Maropost Neural Network is an AI-powered product documentation intelligence platform for Maropost products. It ingests Galaxy and related product knowledge sources recursively, preserves product hierarchy and module mapping, and gives users searchable, cited, governed answers across Commerce Cloud, Marketing Cloud, Merchandising Cloud, Service Cloud, Neto by Maropost, and Retail Express by Maropost.

The platform separates administrative source/governance workflows from end-user discovery workflows so the documentation foundation can be maintained, audited, and trusted as product knowledge changes.

## Core Value

Users can find trustworthy, cited Maropost product knowledge across products and modules while admins can prove where that knowledge came from and where it is missing.

## Requirements

### Validated

(None yet - ship to validate)

### Active

- [ ] Model the Maropost product hierarchy for all primary products.
- [ ] Recursively ingest Galaxy source branches and related documentation sources.
- [ ] Normalize source content into chunks with source metadata, product/module mapping, and citations.
- [ ] Track source health, ingestion coverage, freshness, and failures.
- [ ] Provide search and answer retrieval with visible citations.
- [ ] Provide gap analysis that identifies missing, stale, conflicting, or weakly sourced documentation.
- [ ] Separate admin console workflows from user-facing search and discovery workflows.
- [ ] Establish truth governance so source priority, citation confidence, and content conflicts are explicit.

### Out of Scope

- Replacing Galaxy as the canonical documentation authoring system - Galaxy remains a source of truth for product documentation.
- Fully autonomous product documentation publishing - MVP focuses on intelligence, evidence, and gaps before write-back automation.
- Complete coverage of every historical Maropost source on day one - MVP prioritizes clean recursive ingestion and source health for the named source families.
- Customer-specific private support data - MVP uses product knowledge sources, UAT/product observations, and public or authorized product documentation inputs.

## Context

The product exists to make Maropost product knowledge navigable and trustworthy across a broad product suite. Primary products are Commerce Cloud, Marketing Cloud, Merchandising Cloud, Service Cloud, Neto by Maropost, and Retail Express by Maropost.

Core sources include Galaxy Help Articles, Release Notes, API Documentation, Training/Videos, Resources & Blogs, Community Discussions, Product Ideas, and UAT/Product Observations. These sources differ in reliability, structure, freshness, and intent, so ingestion must preserve source identity and governance metadata rather than flattening everything into anonymous text.

The MVP is a clean foundation: product hierarchy, recursive ingestion, chunking, source health, search, and admin/user console separation. Later intelligence layers should build on this foundation instead of bypassing it.

## Constraints

- **Source fidelity**: Every searchable chunk and answer must retain source URL, source family, product, module, and citation metadata - trust depends on traceability.
- **Product hierarchy**: Content must map to products and modules, not just raw pages - cross-product search and gap analysis depend on structured taxonomy.
- **Governance**: Conflicting or weakly sourced information must be flagged, not silently blended - the platform is a truth-governed knowledge layer.
- **MVP scope**: Build ingestion, chunking, health, search, and console separation before advanced automation - a clean base prevents brittle AI behavior later.
- **Administrative separation**: Admin source management and user-facing discovery must be distinct surfaces - governance users and search users have different workflows.

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Use Galaxy and related source families as the initial knowledge corpus | The mission centers on product documentation intelligence from Galaxy sources and adjacent product knowledge channels | - Pending |
| Treat product hierarchy and module mapping as first-class data | Gap analysis, source governance, and product-scoped search require taxonomy-aware content | - Pending |
| Separate admin and user consoles in the MVP | Source health and governance workflows should not clutter the end-user discovery experience | - Pending |
| Build truth governance into the foundation | AI answers are only useful if citations, source priority, and conflicts are visible | - Pending |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `$gsd-transition`):
1. Requirements invalidated? Move to Out of Scope with reason
2. Requirements validated? Move to Validated with phase reference
3. New requirements emerged? Add to Active
4. Decisions to log? Add to Key Decisions
5. "What This Is" still accurate? Update if drifted

**After each milestone** (via `$gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check - still the right priority?
3. Audit Out of Scope - reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-04-28 after initialization*
