# Maropost Neural Network

Maropost Neural Network is the core Product Knowledge Operating System for Maropost products. It is designed as the deep knowledge substrate for product hierarchy, source intelligence, UAT evidence, citations, link relationships, managed configuration, and future stacked applications.

## Current Build

This implementation adds:

- React + Vite + TypeScript product shell.
- Seeded six-product Maropost hierarchy.
- Universal seven-branch source template.
- Shared TypeScript domain model.
- UAT/product-observation evidence records.
- Vanilla API v2 registry seed.
- Admin-managed configuration seed.
- Knowledge quality signal seed.
- API-backed bootstrap endpoint for the web app.
- Optional Postgres persistence with schema initialization from `db/schema.sql`.
- Galaxy connector foundation for categories, knowledge bases, and articles.
- Source-specific Galaxy connectors for Help, Release Notes, Community, Product Ideas, Resources, Training, and API documentation.
- Managed ingestion orchestration for selected or enabled connectors, followed by mapping, chunking, semantics, embeddings, link graph, gap analysis, and truth governance.
- Operations snapshot API for admin readiness, review backlog, source coverage blockers, and recommended next actions.
- Coverage blocker and truth conflict status APIs for admin remediation workflows.
- Product-scoped API documentation evidence so global API contracts can satisfy product API branch coverage with lineage preserved.
- Ingestion pipeline planning API for dry-run connector selection and downstream processing preview.
- Product-scoped connector selection for targeted ingestion planning and execution.
- Scope-aware ingestion execution responses that preserve requested connector, source-family, and product boundaries.
- Filterable source artifact API by connector, source family, product, branch, module, mapping scope, and mapping status.
- Source artifact facet counts for admin filtering across type, status, scope, source family, product, branch, and connector.
- Source artifact text search and offset pagination for admin review tables.
- Source artifact sorting by fetched date, discovered date, title, mapping status, confidence, version, and source family.
- Source artifact review queue API with default needs-review/unmapped prioritization and aligned facets.
- Source artifact mapping review audit trail for admin remediation governance.
- Docker Compose Postgres for local development.

## Run Locally

```bash
npm install
cp .env.example .env
npm run db:up
npm run dev:api
```

In another terminal:

```bash
npm run dev
```

Then open the printed localhost URL. By default the API runs at `http://127.0.0.1:4311` when `PORT=4311` is set in `.env`.

## Local Environment

Add your private Galaxy token to `.env`:

```bash
GALAXY_BEARER_TOKEN=your_token_here
```

The default local Postgres URL is:

```bash
DATABASE_URL=postgres://maropost:maropost_local_password@127.0.0.1:5433/maropost_neural_network
```

Useful commands:

- `npm run db:up`: start local Postgres.
- `npm run db:down`: stop and remove the local Postgres container.
- `npm run db:logs`: follow Postgres logs.
- `npm run dev:api`: start the API and initialize schema when `DATABASE_URL` is present.

## Important Files

- `apps/web/src/App.tsx`: first product shell.
- `apps/web/src/data/knowledgeSeed.ts`: seeded product knowledge data.
- `packages/core/src/types.ts`: shared ontology and evidence types.
- `db/schema.sql`: first storage contract.
- `docker-compose.yml`: local Postgres service.
- `.env.example`: local environment template.
- `.planning/`: project planning artifacts.
