# Execution Handoff Plan

**Project:** Maropost Neural Network  
**Created:** 2026-05-07  
**Purpose:** Give any future agent or developer enough task-level context to continue work safely even without this chat history.

## Current Baseline

The codebase has run ahead of older planning snapshots. `.planning/STATE.md` now records Phase 1 as **implemented** with **validation and reconciliation** still required. The repository already contains Phase 1 shell work plus early Phase 2–6 surfaces: ingestion, chunking, search, answer planning, link graph, gap signals, UAT evidence, managed configuration, and truth governance.

Do not redo the project. Stabilize and validate what exists, then continue phase-by-phase.

## Recent Fixes Applied

1. `apps/web/src/App.tsx`
   - Fixed review queue loading so the UI accepts both legacy array responses and current paginated `{ items, meta }` responses.
   - Prevents `reviewArtifacts.map(...)` from crashing when `/api/source-artifacts` returns paginated payloads.

2. `db/schema.sql`
   - Added `product_branch_modules` to runtime schema initialization.
   - Added indexes and same-product trigger guard so branch-module links cannot cross products.

3. `services/api/src/repository.ts`
   - Added runtime seeding for `product_branch_modules`.
   - Made branch-module seeding idempotent with `on conflict do nothing`.
   - Narrowed link graph rebuild cleanup to generated `connector` and `parser` relationships, preserving admin-curated relationships.
   - Fixed gap-analysis intent divergence query to unnest `chunk_semantics.intents` as `text[]` instead of treating it as JSONB.

## Verified After Fixes

Run from repo root:

```bash
npm run typecheck
npm run build
API_BASE_URL=http://127.0.0.1:4333 npm run smoke-test
```

All passed after starting a patched API on port `4333`.

Targeted runtime checks used:

```bash
PORT=4333 npm run dev:api
curl -sS http://127.0.0.1:4333/health
curl -sS 'http://127.0.0.1:4333/api/source-artifacts?mappingStatus=needs-review&limit=1'
curl -sS http://127.0.0.1:4333/api/products/commerce-cloud/branch-modules
```

Expected:

- `/health` returns `status: ok`.
- `/api/source-artifacts?...` returns `{ items, meta }`.
- `/api/products/commerce-cloud/branch-modules` returns non-empty `links` when Postgres data is present.

## Universal Execution Rules

Before editing:

```bash
git status --short
npm run typecheck
```

After any TypeScript or schema/API change:

```bash
npm run typecheck
npm run build
```

After any API route, repository, ingestion, search, graph, governance, or DB change:

```bash
PORT=4333 npm run dev:api
API_BASE_URL=http://127.0.0.1:4333 npm run smoke-test
```

After any DB schema or seed change:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/verify-task-11-product-branch-modules.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/verify-task-14-product-modules-seeding.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/verify-task-15-article-module-premap.sql
```

Treat every `violation_count > 0` as a blocker unless the verification script explicitly marks it as review-only.

After any UI change:

```bash
npm run typecheck
npm run build
```

Then open the app and test the changed view against a running API. At minimum verify that the app does not fall back to seed data unexpectedly.

## Workstream 0: Stabilization And Planning Alignment

Goal: Make the current implemented baseline trustworthy before expanding features.

### Task 0.1: Update Planning State

Files:

- `.planning/STATE.md`
- `.planning/ROADMAP.md`
- `.planning/REQUIREMENTS.md`

Steps:

1. Mark Phase 1 as implemented-but-under-validation rather than pending.
2. Add a note that early Phase 2-6 primitives exist but need formal validation.
3. Do not mark requirements complete until verified against code and runtime behavior.
4. Add this handoff plan as the current continuation document.

Verification:

```bash
rg -n "Pending|Current focus|Active Phase|EXECUTION-HANDOFF" .planning
```

Exit criteria:

- A future developer can read `.planning/STATE.md` and understand what is built, what is verified, and what remains provisional.

### Task 0.2: Fresh Database Bootstrap Test

Files:

- `db/schema.sql`
- `services/api/src/repository.ts`
- `docker-compose.yml`

Steps:

1. Start Postgres.
2. Bootstrap a clean database from current `db/schema.sql` through API startup, not by manually running ad hoc migration files.
3. Confirm seed data is created for products, branches, modules, branch-module links, connector configs, managed configs, UAT evidence, and quality signals.

Verification:

```bash
npm run db:up
PORT=4333 npm run dev:api
curl -sS http://127.0.0.1:4333/health
curl -sS http://127.0.0.1:4333/api/products/commerce-cloud/branch-modules
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/verify-task-11-product-branch-modules.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/verify-task-14-product-modules-seeding.sql
```

Exit criteria:

- API starts on a clean DB without manual migration intervention.
- Branch-module endpoint works on the clean DB.

### Task 0.3: Migration Strategy Decision

Files:

- `db/schema.sql`
- `db/migrate-*.sql`
- `README.md`

Steps:

1. Decide whether `db/schema.sql` remains the full runtime bootstrap contract or whether the app should run ordered migrations.
2. If full bootstrap: fold required migration DDL into `schema.sql` and mark ad hoc migration files as historical/task-specific.
3. If ordered migrations: add a migration runner and a migrations table.
4. Document the decision in `README.md` and `.planning/ARCHITECTURE.md`.

**Recorded decision (2026-05-07):** `db/schema.sql` remains the **full runtime bootstrap contract** loaded by the API on init. Files under `db/migrate-*.sql` are **task/historical** and are **not** executed automatically; runtime-required DDL belongs in `schema.sql`. A versioned migration runner is **not** introduced in this iteration (revisit before multi-environment rollout if ordered migrations become mandatory).

Verification:

```bash
npm run typecheck
npm run build
API_BASE_URL=http://127.0.0.1:4333 npm run smoke-test
```

Exit criteria:

- No runtime route depends on a table that is only present in a manual migration file.

## Workstream 1: Phase 1 Closeout - Product Shell

Goal: Prove Phase 1 success criteria are actually satisfied.

### Task 1.1: Product And Galaxy Hub Validation

Files:

- `packages/core/src/seed.ts`
- `packages/core/src/types.ts`
- `services/api/src/repository.ts`
- `apps/web/src/views/OverviewView.tsx`

Steps:

1. Verify the six primary products are active.
2. Verify extra shells such as `retail-cloud`, `category-x`, `da-vinci-ai`, `inboxaware`, and `jetsend` are hidden/admin-only and cannot pollute user-facing answers by default.
3. Confirm Neto uses `/categories/neto-by-maropost`, never `/categories/neto`.
4. Confirm Retail Cloud is separate from Retail Express.

Verification:

```bash
curl -sS http://127.0.0.1:4333/api/products
rg -n "categories/neto\\b|retail-cloud|retail-express|neto-by-maropost" packages services apps db .planning
npm run typecheck
```

Exit criteria:

- User-facing product list shows six active primary products.
- Hidden shells remain available only for admin/governance context.

### Task 1.2: Link Graph Shell Relationships

Files:

- `services/api/src/repository.ts`
- `db/schema.sql`
- `packages/core/src/types.ts`

Steps:

1. Rebuild link graph.
2. Confirm `product_root_hub` and `branch_hub` relationships exist.
3. Confirm admin relationships survive rebuilds.
4. Add a smoke assertion if missing.

Verification:

```bash
curl -sS -X POST http://127.0.0.1:4333/api/link-relationships/build
curl -sS 'http://127.0.0.1:4333/api/link-relationships?limit=20'
npm run smoke-test
```

Exit criteria:

- Relationship graph preserves first-class hub/link relationships without deleting curated admin records.

### Task 1.3: Managed Configuration Foundation

Files:

- `apps/web/src/views/ManagedConfigView.tsx`
- `apps/web/src/components/ConfigEditor.tsx`
- `apps/web/src/hooks/useManagedConfigs.ts`
- `services/api/src/server.ts`
- `services/api/src/repository.ts`

Steps:

1. Verify config records can be saved as draft.
2. Verify publish requires simulated role until real RBAC exists.
3. Verify audit events are created for config changes.
4. Separate current placeholder RBAC from real auth tasks.

Verification:

```bash
npm run typecheck
npm run build
curl -sS http://127.0.0.1:4333/api/managed-configs
curl -sS http://127.0.0.1:4333/api/governance/audit-events
```

Exit criteria:

- Managed configuration is usable enough for admin-managed data/design settings, with placeholder auth clearly labeled.

## Workstream 2: Phase 2 - Recursive Hierarchy And Ingestion

Goal: Make ingestion reliable, observable, and lineage-safe.

### Task 2.1: Connector Run Contract

Files:

- `services/api/src/galaxyClient.ts`
- `services/api/src/server.ts`
- `services/api/src/repository.ts`
- `services/api/src/queue/ingestionQueue.ts`

Steps:

1. Confirm each connector writes immutable raw payloads before mapping/chunking.
2. Confirm connector scope honors product IDs, source families, enabled/paused/draft state, and include flags.
3. Confirm no connector silently runs without `GALAXY_BEARER_TOKEN`.
4. Add or update smoke coverage for connector planning and run status.

Verification:

```bash
curl -sS -X POST http://127.0.0.1:4333/api/ingestion/plan -H 'content-type: application/json' -d '{"sourceFamilies":["galaxy-help"]}'
curl -sS http://127.0.0.1:4333/api/operations/snapshot
API_BASE_URL=http://127.0.0.1:4333 npm run smoke-test
```

Exit criteria:

- Connector planning and execution preserve requested scope and produce auditable run records.

### Task 2.2: Artifact Versioning And Lineage

Files:

- `services/api/src/repository.ts`
- `services/api/src/chunker.ts`
- `db/verify-articles-lineage.sql`
- `db/verify-polymorphic-chunk-lineage.sql`
- `README.md`

Steps:

1. Validate article artifacts use Article -> Section -> Chunk.
2. Validate discussion and API-response artifacts do not require fake article/section rows.
3. Confirm chunks retain product, branch, module, source URL, evidence ID, ontology spine, and citation fields.
4. Document any new artifact type before ingestion.

Verification:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/verify-articles-lineage.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/verify-polymorphic-chunk-lineage.sql
curl -sS 'http://127.0.0.1:4333/api/chunks?limit=3'
npm run typecheck
```

Exit criteria:

- No article lineage gaps.
- Non-article lineage is explicit and not forced into article tables.

### Task 2.3: Embeddings

Files:

- `services/api/src/embeddingProcessor.ts`
- `services/api/src/gemini.ts`
- `services/api/src/repository.ts`

Steps:

1. Decide local embedding fallback versus configured external embedding provider.
2. Ensure embeddings include provider, model, dimensions, content hash, product, branch, module, and ontology spine.
3. Ensure search gracefully degrades when no embeddings are present.
4. Add smoke or targeted test for embedding counts.

Verification:

```bash
curl -sS http://127.0.0.1:4333/api/embeddings/counts
curl -sS 'http://127.0.0.1:4333/api/search?q=refund&limit=5'
curl -sS 'http://127.0.0.1:4333/api/answer?q=how%20to%20process%20refund&productId=commerce-cloud'
```

Exit criteria:

- Search/answer works with zero embeddings and improves when embeddings exist.

## Workstream 3: Phase 3 - Search, Explorer, And Answers

Goal: Make user-facing retrieval trustworthy and cited.

### Task 3.1: Retrieval Filters

Files:

- `services/api/src/repository.ts`
- `services/api/src/answerPlanner.ts`
- `apps/web/src/views/SearchView.tsx`

Steps:

1. Verify filters for product, branch, module, role, evidence tier, and freshness.
2. Add UI controls for filters that exist in the API but are not exposed.
3. Keep answer fallback honest: no unsupported claims as truth.

Verification:

```bash
curl -sS 'http://127.0.0.1:4333/api/search?q=orders&productId=commerce-cloud&moduleId=orders&limit=3'
curl -sS 'http://127.0.0.1:4333/api/answer-plan?q=api%20orders&role=developer'
curl -sS 'http://127.0.0.1:4333/api/answer?q=api%20orders&role=developer&productId=commerce-cloud'
npm run smoke-test
```

Exit criteria:

- Results show citations and respect metadata filters.
- Developer role prioritizes API evidence; merchant/store staff role prioritizes workflow evidence.

### Task 3.2: Evidence Explorer

Files:

- `apps/web/src/views/EvidenceExplorerView.tsx`
- `apps/web/src/components/EvidenceCard.tsx`
- `services/api/src/server.ts`
- `services/api/src/repository.ts`

Steps:

1. Verify UAT, help, release, API, community, training, and idea evidence can be inspected.
2. Verify source URL, source family, evidence tier, product, module, freshness, confidence, and citation metadata are visible.
3. Avoid exposing admin-only/hidden evidence in user contexts until RBAC exists.

Verification:

```bash
curl -sS http://127.0.0.1:4333/api/uat-evidence
curl -sS http://127.0.0.1:4333/api/evidence-records
npm run typecheck
npm run build
```

Compatibility note:
- `GET /api/uat/observations` is the primary paginated route used by the UI.
- `GET /api/uat-evidence` and `GET /api/evidence-records` are maintained as compatibility aliases.

Exit criteria:

- Evidence view supports trust inspection, not just a pretty list.

## Workstream 4: Phase 4 - Admin Console And Source Health

Goal: Give admins control over connectors, mappings, failures, and source health.

### Task 4.1: Review Queue And Mapping Workflow

Files:

- `apps/web/src/views/AdminConsoleView.tsx`
- `apps/web/src/views/OverviewView.tsx`
- `services/api/src/server.ts`
- `services/api/src/repository.ts`

Steps:

1. Use `/api/source-artifacts/review-queue` for review queue UI instead of generic `/api/source-artifacts` where possible.
2. Ensure all mapping changes create `source_artifact_review_events`.
3. Verify bulk mapping handles bad input with structured errors.

Verification:

```bash
curl -sS 'http://127.0.0.1:4333/api/source-artifacts/review-queue?limit=10'
curl -sS 'http://127.0.0.1:4333/api/source-artifacts/facets'
API_BASE_URL=http://127.0.0.1:4333 npm run smoke-test
```

Exit criteria:

- Admin can review, map, and audit artifact decisions without corrupting product/module lineage.

### Task 4.2: Source Health And Operations Snapshot

Files:

- `apps/web/src/views/ConnectorsView.tsx`
- `services/api/src/repository.ts`
- `services/api/src/server.ts`

Steps:

1. Confirm source health reports freshness, failed runs, unmapped content, weak mappings, and branch coverage.
2. Confirm operations snapshot reports recommended next actions.
3. Add UI affordances for retry/requeue only after run-stage safety is clear.

Verification:

```bash
curl -sS http://127.0.0.1:4333/api/source-health
curl -sS http://127.0.0.1:4333/api/source-coverage
curl -sS http://127.0.0.1:4333/api/source-coverage/blockers
curl -sS http://127.0.0.1:4333/api/operations/snapshot
```

Exit criteria:

- Admin source health explains what is stale, missing, failed, unmapped, or weakly mapped.

## Workstream 5: Phase 5 - Knowledge Quality And Ecosystem Readiness

Goal: Shape outputs for future stacked apps without moving stacked app logic into the core.

### Task 5.1: Gap Signals In Core

Files:

- `apps/web/src/views/GapAnalysisView.tsx`
- `services/api/src/repository.ts`
- `packages/core/src/types.ts`

Steps:

1. Keep core gap signals lightweight: stale evidence, missing coverage candidates, weak mappings, no-result signals, negative feedback.
2. Do not build the full stacked gap workbench inside the core app.
3. Ensure signals carry product, module, feature/task context where possible.

Verification:

```bash
curl -sS http://127.0.0.1:4333/api/gap-analysis/signals
curl -sS http://127.0.0.1:4333/api/knowledge-quality/signals
npm run smoke-test
```

Exit criteria:

- Core emits integration-ready signals for future stacked apps.

### Task 5.2: Stacked App Boundaries

Files:

- `.planning/ARCHITECTURE.md`
- `.planning/ROADMAP.md`
- `README.md`

Steps:

1. Document which gap/update/UAT automation features are core versus stacked.
2. Ensure UI labels do not imply complete stacked app functionality before it exists.
3. Add explicit extension points for future apps.

Verification:

```bash
rg -n "stacked|Gap Intelligence|Synthetic UAT|core app" .planning README.md apps/web/src
```

Exit criteria:

- The core app remains the knowledge substrate, not an overloaded all-in-one automation product.

## Workstream 6: Phase 6 - Truth Governance And Observability

Goal: Prevent unsupported answers from becoming truth.

Status: Completed on 2026-05-07 (implementation + runtime validation).

### Task 6.1: Truth Assertions And Conflicts

Files:

- `apps/web/src/views/GovernanceView.tsx`
- `services/api/src/repository.ts`
- `services/api/src/answerEngine.ts`
- `packages/core/src/types.ts`

Steps:

1. Verify truth assertions carry supporting evidence counts, source families, branch IDs, ontology spine, confidence, and generated_by.
2. Verify conflicts are created for stale content, weak evidence, mapping review, and source disagreement.
3. Ensure answer generation refuses or marks insufficient evidence.

Verification:

```bash
curl -sS http://127.0.0.1:4333/api/truth/assertions
curl -sS http://127.0.0.1:4333/api/truth/conflicts
curl -sS 'http://127.0.0.1:4333/api/answer?q=definitely-unsupported-unknown-thing'
API_BASE_URL=http://127.0.0.1:4333 npm run smoke-test
```

Exit criteria:

- Unsupported or weakly evidenced claims are not presented as governed truth.
- Verified: smoke test now asserts unsupported answer requests return non-authoritative status (`no-evidence`, `low-confidence`, or `conflict`) and validates truth assertion/conflict payload shape.

### Task 6.2: Observability And Queue Behavior

Files:

- `services/api/src/queue/ingestionQueue.ts`
- `services/api/src/server.ts`
- `services/api/src/repository.ts`

Steps:

1. Confirm synchronous fallback is explicit when `REDIS_URL` is absent.
2. Confirm queued mode updates ingestion run statuses correctly.
3. Add structured log context for connector ID, run ID, product scope, and stage.
4. Add dead-letter/retry review APIs only after queue status is reliable.

Verification:

```bash
curl -sS http://127.0.0.1:4333/api/operations/snapshot
REDIS_URL=redis://127.0.0.1:6379 PORT=4334 npm run dev:api
```

Exit criteria:

- Operators can tell whether ingestion is sync or queued and where a failed run stopped.
- Verified: `operations/snapshot` now exposes `queueMode` (`synchronous-fallback` or `async-queue`), and ingestion logs include structured stage context (`connectorId`, `runId`, `productIds`, `stage`, `status`).

## Final Release Gate For Any Phase

Before marking any phase complete:

1. Update `.planning/STATE.md`.
2. Update `.planning/REQUIREMENTS.md` traceability statuses for only verified requirements.
3. Update `.planning/ROADMAP.md` notes if scope changed.
4. Run:

```bash
npm run typecheck
npm run build
API_BASE_URL=http://127.0.0.1:4333 npm run smoke-test
```

5. For schema/data phases, also run:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/verify-task-11-product-branch-modules.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/verify-task-14-product-modules-seeding.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/verify-task-15-article-module-premap.sql
```

6. Record any skipped verification with a reason and a follow-up task.

Release gate execution record (2026-05-07):

- `npm run typecheck` -> pass
- `npm run build` -> pass
- `API_BASE_URL=http://127.0.0.1:4311 npm run smoke-test` -> pass (133/133)
- `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/verify-task-11-product-branch-modules.sql` -> all `violation_count = 0`
- `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/verify-task-14-product-modules-seeding.sql` -> all `violation_count = 0`
- `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/verify-task-15-article-module-premap.sql` -> all `violation` checks returned `value = 0`

## Known Risks To Track

- Planning docs are stale versus implementation.
- Several later-phase features exist before their phase completion criteria were formally verified.
- Auth/RBAC is still mostly placeholder or single-token dev mode.
- Embedding count may be zero; search must continue to degrade honestly.
- API smoke tests are useful but do not prove fresh DB bootstrap unless run against a freshly initialized database.
- Manual migration files and `schema.sql` must not diverge silently.
- Link graph rebuild should continue preserving admin-curated relationships.
- Current Gemini defaults can return 404s in live environments and fall back to local/template behavior. Before relying on Gemini synthesis or embeddings, verify supported model names for the configured API version and update `GEMINI_MODEL` / `GEMINI_EMBEDDING_MODEL`.
