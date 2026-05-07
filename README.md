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

### Database bootstrap and migrations

- **Runtime contract:** With `DATABASE_URL` set, the API loads the full SQL in [`db/schema.sql`](./db/schema.sql) on first use (via `KnowledgeRepository.initialize()`), then runs foundation seeding. New environments need no manual DDL before first request beyond Postgres being reachable.
- **Task migrations:** Files matching `db/migrate-*.sql` are **historical or task-local** DDL/backfills. Anything the app depends on at runtime belongs in **`db/schema.sql`** (merge migrations forward as needed). Do not assume the API executes `migrate-*.sql`.
- **Verification:** Scripts under `db/verify-*.sql` validate data integrity after changes; see [.planning/EXECUTION-HANDOFF.md](./.planning/EXECUTION-HANDOFF.md) for which ones to run.
- **Clean slate locally:** To re-test bootstrap from zero: `npm run db:down`, remove the Compose volume if you need an empty cluster (see `docker-compose.yml`), then `npm run db:up` and start the API again.
- **After wiping the database while an API process is already running:** stop and restart the API. The repository keeps an in-memory `initialized` flag; if Postgres was emptied underneath a live process, it will not automatically re-run `db/schema.sql` until a new process starts (first request then creates tables again).

### Product shell: branch-module links

`GET /api/products/:id/branch-modules` returns **product-scoped branch→module junction links** (logical branch and module keys) in a dedicated payload. It does **not** change `GET /api/bootstrap` or `GET /api/products` response shapes—those still expose sibling `branches[]` and `modules[]`.

### Module seeding verification

Canonical module definitions live in `packages/core/src/seed.ts` (`products[].modules`) and materialize into `product_modules` with **`module_key`** = logical slug (same value the API exposes as **`ProductModule.id`**) and surrogate primary key **`id` = `{product_id}-{module_key}`**. Modules are **product-scoped**; branch applicability uses **`product_branch_modules`** only (no **`branch_id`** on **`product_modules`**).

Integrity checks:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/verify-task-14-product-modules-seeding.sql
```

Inspect the result set: **`violation_count`** should be **`0`** for every **`check_name`**. Duplicate labels within one product (`check_name` **6**) may be acceptable if seeded intentionally—treat nonzero as a manual review trigger, not always a hard blocker.

_Junction linkage is also checked in **`db/verify-task-11-product-branch-modules.sql`**._

### Article → Module pre-mapping (Task 1.5)

Task 1.5 **does not assign** `articles.module_id` or change ingestion. The script below reports whether lineage and optional shell pointers are coherent **before** turning on Article → Module mapping behavior:

- Prefer **product-scoped** module references: `product_modules.id` (typically `{product_id}-{module_key}`), not ambiguous cross-product logical keys alone.
- **Branch** applicability for an article remains valid only when reconcilable with `product_branches` for that product; validating **branch ↔ module pairs** relies on **`product_branch_modules`** (not a branch column on `product_modules`).

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/verify-task-15-article-module-premap.sql
```

Treat rows with **`check_kind = violation`**: **`value` should be `0`**. Rows with **`check_kind = metric`** are informational (e.g. counts of rows with `module_id` NULL).

### Ingestion contract (Phase 2 baseline)

- **`GALAXY_BEARER_TOKEN`:** Live Galaxy/Vanilla HTTP calls require this env var. Without it, `GalaxyClient.discover` fails ingestion runs with an explicit error (runs are recorded as `failed`; nothing is silently skipped as success).
- **Raw payloads:** Connector output is stored in `source_artifacts.raw` as fetched JSON. Each upsert also appends an immutable row to `source_artifact_versions` keyed by `(artifact_id, content_hash)` so prior raw snapshots remain addressable when content changes.
- **Connector scope:** Planning and execution honor `connectorIds`, `sourceFamilies`, `productIds`, `enabled`, `draft` / `paused` (via `includeDraft` / `includePaused`), and `includeDisabled` flags on `POST /api/ingestion/plan` and `/api/ingestion/pipeline`. Default connector seeds scope to **active primary products** only.
- **Artifact types and lineage:** Supported shapes today are `article`, `discussion`, and `api-response`. **Article** artifacts map through **Article → Section → Chunk**. **Discussion** and **api-response** artifacts use **polymorphic chunk lineage** (no fake article/section rows). Add new `artifact_type` values only with an explicit lineage rule in this doc or `.planning/ARCHITECTURE.md`.

### Non-Article Chunk Lineage Policy

Task **1.7** showed that chunks missing **`article_id`** / **`section_id`** are overwhelmingly tied to **`discussion`** and **`api-response`** artifacts—not to broken article lineage. Article → Section is the correct spine **only** for article-shaped content. Everything else gets a parallel, valid path through the ontology.

#### A. Artifact type classification

| Type | Lineage expectation |
| --- | --- |
| **`article`** | **Must** use **Article → Section → Chunk**. Chunks inherit **`articles`** / **`article_sections`** keys and must satisfy trigger-level polymorphic checks (see `db/migrate-task-06b-3-polymorphic-lineage-triggers.sql`). |
| **`discussion`** | **Does not** require **`article_id`** or **`section_id`**. Operational lineage uses **`discussion_thread_id`** (and related satellite tables where present). Missing article keys is normal. |
| **`api-response`** | **Does not** require **`article_id`** or **`section_id`**. Operational lineage uses **`api_response_artifact_id`** where present. Missing article keys is normal. |
| **Future artifact types** | Each new type **must document** whether it behaves like **`article`** (full article/section lineage) or like **non-article** lineage, and **must not** implicitly inherit Article → Section without that explicit declaration. Prefer a short row in `.planning/ARCHITECTURE.md` or a domain note beside the ingestion contract. |

Assume **`artifact_type`** values align with ingestion (typically lowercase slugs such as **`article`**, **`discussion`**, **`api-response`**).

#### B. Allowed lineage paths

**Article artifacts**

`Product → Branch → Module → Article → Section → Chunk`

**Non-article artifacts**

`Product → Branch → Module → Artifact (source artifact) → Chunk`

Here **`artifact_id`** on **`artifact_chunks`** resolves to **`source_artifacts`**; **`product_id`**, **`branch_id`**, and **`module_id`** on the chunk (and/or artifact) carry product shell context independent of **`articles`**.

**Optional future** (when Feature spine is formally wired—**not required by this policy**):

`Product → Branch → Module → Feature → Artifact → Chunk`

Treat that as additive; do not coerce existing non-article chunks into articles ahead of Feature modeling.

#### C. Validation rules

**Chunks under `artifact_type = 'article'`**

- **Must** have **`article_id`** and **`section_id`** when lineage is considered complete at rest.
- **Must** satisfy **`article_sections.article_id`** for the **`section_id`** (DB triggers enforce the polymorphic separation of article vs non-article fields).

**Chunks under non-article artifact types**

- **Must not** be required to populate **`article_id`** / **`section_id`** purely to satisfy KPIs or “100% lineage” dashboards.
- **Must** retain **`artifact_id`** and product shell references (**`product_id`**, **`branch_id`**, **`module_id`**) wherever those are known.
- **May** gain optional weak relationships later (cross-links from a discussion chunk to related articles, API endpoint registry rows, Evidence records). Those are **not** enforced yet and **must not** be implemented as synthetic article sections.

#### D. Forbidden actions

- Do **not** backfill **`article_id`** onto discussion chunks to “clear” lineage gaps.
- Do **not** create placeholder **`article_sections`** (or phantom articles) to absorb non-article text.
- Do **not** merge discussion or API-response corpus into article lineage rows for optics.
- Do **not** assume every chunk must terminate on **`articles`**; non-article knowledge is first-class substrate.

#### E. Future extension hooks

- **Discussion** artifacts may later link to **Feature / Task / User journey** modeling and Evidence layers without becoming articles.
- **API-response** artifacts may map cleanly to **API endpoint / contract registry** entities and Evidence.
- **Both** paths should prefer **explicit graph or evidence records** rather than silent promotion into article lineage.

**Related**

- Gap analysis script (read-only): `db/audit-task-17-chunk-article-section-lineage-gaps.sql`
- Optional reporting view DDL (creates **`chunk_lineage_classification`** when applied—run manually): `db/view-chunk-lineage-classification.sql`

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/view-chunk-lineage-classification.sql
psql "$DATABASE_URL" -c "SELECT lineage_type, COUNT(*) FROM chunk_lineage_classification GROUP BY 1 ORDER BY 2 DESC;"
```

## Important Files

- `apps/web/src/App.tsx`: first product shell.
- `apps/web/src/data/knowledgeSeed.ts`: seeded product knowledge data.
- `packages/core/src/types.ts`: shared ontology and evidence types.
- `db/schema.sql`: first storage contract.
- `docker-compose.yml`: local Postgres service.
- `db/verify-task-14-product-modules-seeding.sql`: validates `product_modules` seed conventions and junction alignment.
- `db/verify-task-15-article-module-premap.sql`: read-only checks for article/section/chunk lineage vs module and branch shell (pre-mapping).
- `db/view-chunk-lineage-classification.sql`: optional Postgres view DDL for ontology-aligned chunk lineage labeling (`chunk_lineage_classification`).
- `.env.example`: local environment template.
- `.planning/`: project planning artifacts.

## Core vs stacked boundaries

- Core app scope: product knowledge substrate, source ingestion, evidence/chunk lineage, retrieval, governance, and lightweight quality/gap signals.
- Stacked app scope: advanced gap scoring, conflict analysis workbench, remediation workflows, and automation-heavy orchestration.
- Integration path: consume core APIs/signals (`/api/quality-signals`, `/api/gap-analysis/signals`, `/api/knowledge-quality/signals`, source-health and truth endpoints) without re-ingesting base evidence.
