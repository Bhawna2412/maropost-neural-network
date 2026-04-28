# Maropost Neural Network

Maropost Neural Network is the core Product Knowledge Operating System for Maropost products. It is designed as the deep knowledge substrate for product hierarchy, source intelligence, UAT evidence, citations, link relationships, managed configuration, and future stacked applications.

## Current Build

This first implementation adds:

- React + Vite + TypeScript product shell.
- Seeded six-product Maropost hierarchy.
- Universal seven-branch source template.
- Shared TypeScript domain model.
- UAT/product-observation evidence records.
- Vanilla API v2 registry seed.
- Admin-managed configuration seed.
- Knowledge quality signal seed.
- Initial Postgres schema contract in `db/schema.sql`.

## Run Locally

```bash
npm install
npm run dev
```

Then open the printed localhost URL.

## Important Files

- `apps/web/src/App.tsx`: first product shell.
- `apps/web/src/data/knowledgeSeed.ts`: seeded product knowledge data.
- `packages/core/src/types.ts`: shared ontology and evidence types.
- `db/schema.sql`: first storage contract.
- `.planning/`: project planning artifacts.
