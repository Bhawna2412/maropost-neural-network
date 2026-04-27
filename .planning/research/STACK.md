# Research: Stack

## Recommendation

Use a TypeScript-first enterprise web platform with React + Vite on the frontend, Node.js on the backend, Postgres for metadata, Redis for queues, and vector retrieval with metadata filters.

## Prescriptive Stack

| Layer | Recommendation | Rationale | Confidence |
|-------|----------------|-----------|------------|
| Web app | React + Vite + TypeScript | User-specified frontend stack; good fit for a fast internal dashboard with modular panels and graph-friendly screens | High |
| API/runtime | Node.js with TypeScript | User-specified backend; keeps ingestion orchestration, product taxonomy, and UI/API types aligned | High |
| Metadata database | PostgreSQL | Product hierarchy, source records, chunks, crawl runs, citations, and governance state need relational integrity | High |
| Vector search | pgvector or a dedicated vector index with metadata filters | Semantic retrieval needs embeddings plus filters for product, branch, module, evidence tier, and freshness | High |
| Queue/jobs | Redis-backed queue such as BullMQ | User specified Redis; recursive ingestion needs retries, resumability, rate limits, and crawl-run status | High |
| Event bus | Redis streams initially, or RabbitMQ/NATS if connector volume requires stronger broker semantics | Connectors should publish events instead of calling processing stages directly | Medium |
| Content parsing | HTML/Markdown parsers with source-specific adapters | Source families have different structures and reliability; adapters keep normalization explicit | High |
| Search | Hybrid keyword + vector retrieval | Product documentation search benefits from exact product/module/API names plus semantic matching | High |
| AI layer | Retrieval-augmented answer generation with citation constraints | Answers must be grounded in source chunks and expose evidence | High |

## What Not To Do

- Do not begin with a free-form chatbot over scraped text. It will hide source quality and taxonomy gaps.
- Do not store chunks without source, product, module, and crawl-run metadata. Gap analysis and governance depend on these fields.
- Do not treat every source as equally authoritative. Release notes, help articles, community discussions, and product ideas carry different truth weight.

## Version Notes

Specific package versions should be selected during implementation planning with current official docs. The stack direction is fixed by project context: React + Vite + TypeScript, Node.js + TypeScript, Postgres, Redis, and vector retrieval with metadata filters.
