# Research: Stack

## Recommendation

Use a TypeScript-first web platform with a relational metadata store, a vector index, and a background ingestion pipeline.

## Prescriptive Stack

| Layer | Recommendation | Rationale | Confidence |
|-------|----------------|-----------|------------|
| Web app | Next.js or a comparable React full-stack framework | Supports admin and user consoles, server-rendered pages, API routes, and fast iteration | Medium |
| API/runtime | Node.js with TypeScript | Keeps ingestion orchestration, product taxonomy, and UI/API types aligned | Medium |
| Metadata database | PostgreSQL | Product hierarchy, source records, chunks, crawl runs, citations, and governance state need relational integrity | High |
| Vector search | pgvector or a managed vector index | Semantic retrieval needs embeddings; pgvector is a simple MVP fit when metadata lives in Postgres | Medium |
| Queue/jobs | BullMQ, Temporal, or a managed job queue | Recursive ingestion needs retries, resumability, rate limits, and crawl-run status | Medium |
| Content parsing | HTML/Markdown parsers with source-specific adapters | Source families have different structures and reliability; adapters keep normalization explicit | High |
| Search | Hybrid keyword + vector retrieval | Product documentation search benefits from exact product/module/API names plus semantic matching | High |
| AI layer | Retrieval-augmented answer generation with citation constraints | Answers must be grounded in source chunks and expose evidence | High |

## What Not To Do

- Do not begin with a free-form chatbot over scraped text. It will hide source quality and taxonomy gaps.
- Do not store chunks without source, product, module, and crawl-run metadata. Gap analysis and governance depend on these fields.
- Do not treat every source as equally authoritative. Release notes, help articles, community discussions, and product ideas carry different truth weight.

## Version Notes

Specific package versions should be selected during implementation planning with current official docs. The roadmap should preserve the architecture decisions without locking package versions prematurely.
