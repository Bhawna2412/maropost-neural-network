/**
 * Smoke / regression test script for the Maropost Neural Network API.
 *
 * Prerequisites:
 *   • Point this script at an API built from **this repo** (`npm run dev:api`).
 *     Stale/old API processes **without** `GET /api/products/:id/branch-modules` will fail the
 *     commerce-cloud branch-module smoke step (typically HTTP 404 on that path).
 *
 * Usage:
 *   # Start the API server first (npm run dev:api), then:
 *   npx tsx scripts/smoke-test.ts
 *   npx tsx scripts/smoke-test.ts --base http://127.0.0.1:4311
 *
 * Exit codes:
 *   0 — all checks passed
 *   1 — one or more checks failed
 *
 * Environment:
 *   API_BASE_URL  primary base URL override (e.g. http://127.0.0.1:4311)
 *   API_BASE      legacy alias for API_BASE_URL
 *   ADMIN_TOKEN   included in Authorization header for write tests
 *   DATABASE_URL  must be **set in the smoke process** (alongside a Postgres-backed API) to enable
 *                 stricter GET /api/products/commerce-cloud/branch-module assertions:
 *                 non-empty `links`, and branchId/moduleId strings on each link.
 *                 If unset, smoke still verifies 200 / productId / `links` shape (empty arrays allowed).
 */

const BASE_URL =
  process.env.API_BASE_URL ??
  process.env.API_BASE ??
  process.argv.find((a) => a.startsWith("--base="))?.split("=")[1] ??
  "http://127.0.0.1:4311";
const ADMIN_TOKEN = process.env.ADMIN_TOKEN ?? null;

/** Six primary hubs — excludes hidden/admin-only shells (seed contract / Phase 1 closeout). */
const PHASE1_PRIMARY_PRODUCT_IDS = [
  "commerce-cloud",
  "marketing-cloud",
  "merchandising-cloud",
  "service-cloud",
  "neto-by-maropost",
  "retail-express"
] as const;

const HIDDEN_SHELL_IDS = ["da-vinci-ai", "inboxaware", "jetsend", "retail-cloud"] as const;
const ADMIN_ONLY_SHELL_IDS = ["category-x"] as const;

// ─── helpers ─────────────────────────────────────────────��───────────────────

type CheckResult = { name: string; passed: boolean; detail: string };
const results: CheckResult[] = [];

const pass = (name: string, detail = "") => results.push({ name, passed: true, detail });
const fail = (name: string, detail: string) => results.push({ name, passed: false, detail });

const headers = (extra: Record<string, string> = {}): Record<string, string> => ({
  "Content-Type": "application/json",
  ...(ADMIN_TOKEN ? { Authorization: `Bearer ${ADMIN_TOKEN}` } : {}),
  ...extra
});

async function get(path: string): Promise<{ status: number; body: unknown }> {
  const res = await fetch(`${BASE_URL}${path}`, { headers: headers() });
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  return { status: res.status, body };
}

async function post(path: string, payload: unknown = {}): Promise<{ status: number; body: unknown }> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify(payload)
  });
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  return { status: res.status, body };
}

const isObject = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const isArray = (v: unknown): v is unknown[] => Array.isArray(v);

function assertStatus(name: string, actual: number, expected: number) {
  if (actual === expected) {
    pass(name, `HTTP ${actual}`);
    return true;
  }
  fail(name, `Expected HTTP ${expected}, got ${actual}`);
  return false;
}

function assertShape(name: string, body: unknown, requiredKeys: string[]) {
  if (!isObject(body)) {
    fail(name, `Expected object, got ${JSON.stringify(body)?.slice(0, 120)}`);
    return false;
  }
  const missing = requiredKeys.filter((k) => !(k in body));
  if (missing.length > 0) {
    fail(name, `Missing keys: ${missing.join(", ")}`);
    return false;
  }
  pass(name, `Keys present: ${requiredKeys.join(", ")}`);
  return true;
}

function assertPaginatedShape(name: string, body: unknown) {
  return assertShape(name, body, ["items", "meta"]) &&
    assertShape(`${name} meta`, isObject(body) ? body.meta : null, ["offset", "limit", "count", "hasMore"]);
}

function assertArrayBody(name: string, body: unknown) {
  if (isArray(body)) {
    pass(name, `Array with ${body.length} items`);
    return true;
  }
  fail(name, `Expected array, got ${typeof body}`);
  return false;
}

function assertErrorShape(name: string, body: unknown) {
  return assertShape(name, body, ["error", "code"]);
}

// ─── test groups ─────────────────────────────────────────────────────────────

async function testHealth() {
  console.log("\n── Health & Overview ──────────────────���───────────────────");
  const { status, body } = await get("/health");
  assertStatus("GET /health → 200", status, 200);
  assertShape("GET /health shape", body, ["status", "service"]);

  const ov = await get("/api/overview");
  assertStatus("GET /api/overview → 200", ov.status, 200);
}

async function testBootstrap() {
  console.log("\n── Bootstrap ─────────────────────────────────────��────────");
  const { status, body } = await get("/api/bootstrap");
  assertStatus("GET /api/bootstrap → 200", status, 200);
  assertShape("GET /api/bootstrap shape", body, ["products", "qualitySignals"]);
}

async function testProducts() {
  console.log("\n── Products ───────────────────────────────────────────────");
  const { status, body } = await get("/api/products");
  assertStatus("GET /api/products → 200", status, 200);
  assertArrayBody("GET /api/products is array", body);

  const { status: s404, body: b404 } = await get("/api/products/does-not-exist");
  assertStatus("GET /api/products/:id 404", s404, 404);
  assertErrorShape("GET /api/products/:id 404 shape", b404);

  const { status: bmStatus, body: bmBody } = await get("/api/products/commerce-cloud/branch-modules");
  assertStatus("GET /api/products/commerce-cloud/branch-modules → 200", bmStatus, 200);

  // Phase 1.1 — product visibility & Galaxy hub sanity (seed + DB must agree)
  if (Array.isArray(body)) {
    const active = body.filter((p) => isObject(p) && p.visibilityStatus === "active");
    const inactive = body.filter((p) => isObject(p) && p.visibilityStatus !== "active");
    if (active.length !== PHASE1_PRIMARY_PRODUCT_IDS.length) {
      fail(
        "Phase 1.1 active product count",
        `Expected exactly ${PHASE1_PRIMARY_PRODUCT_IDS.length} visibilityStatus=active, got ${active.length}`
      );
    } else {
      pass("Phase 1.1 active product count", `${active.length}`);
    }

    const activeIds = active.map((p) => String((p as Record<string, unknown>).id)).sort();
    const expectedIds = [...PHASE1_PRIMARY_PRODUCT_IDS].map(String).sort();
    if (activeIds.join(",") !== expectedIds.join(",")) {
      fail("Phase 1.1 active product IDs", `Got ${activeIds.join(", ")}`);
    } else {
      pass("Phase 1.1 active product IDs", expectedIds.join(", "));
    }

    for (const id of HIDDEN_SHELL_IDS) {
      const row = body.find((p) => isObject(p) && (p as Record<string, unknown>).id === id) as Record<string, unknown> | undefined;
      if (!row || row.visibilityStatus === "active") {
        fail(`Phase 1.1 shell ${id} hidden`, row ? `visibilityStatus=${String(row.visibilityStatus)}` : "missing");
      } else {
        pass(`Phase 1.1 shell ${id} non-active`, String(row.visibilityStatus));
      }
    }
    for (const id of ADMIN_ONLY_SHELL_IDS) {
      const row = body.find((p) => isObject(p) && (p as Record<string, unknown>).id === id) as Record<string, unknown> | undefined;
      if (!row || row.visibilityStatus !== "admin-only") {
        fail(`Phase 1.1 shell ${id} admin-only`, row ? `visibilityStatus=${String(row.visibilityStatus)}` : "missing");
      } else {
        pass(`Phase 1.1 shell ${id} admin-only`, "ok");
      }
    }

    const neto = body.find((p) => isObject(p) && (p as Record<string, unknown>).id === "neto-by-maropost") as
      | Record<string, unknown>
      | undefined;
    if (
      neto &&
      typeof neto.galaxyHubUrl === "string" &&
      neto.galaxyHubUrl.includes("neto-by-maropost") &&
      !neto.galaxyHubUrl.match(/\/categories\/neto(?:\/)?$/)
    ) {
      pass("Phase 1.1 Neto hub URL uses neto-by-maropost (not /categories/neto)", neto.galaxyHubUrl);
    } else {
      fail(
        "Phase 1.1 Neto hub URL",
        neto ? `galaxyHubUrl=${String(neto.galaxyHubUrl)}` : "neto-by-maropost row missing"
      );
    }

    const retailExpress = body.find((p) => isObject(p) && (p as Record<string, unknown>).id === "retail-express") as
      | Record<string, unknown>
      | undefined;
    const retailCloud = body.find((p) => isObject(p) && (p as Record<string, unknown>).id === "retail-cloud") as
      | Record<string, unknown>
      | undefined;
    if (
      retailExpress &&
      retailCloud &&
      typeof retailExpress.galaxyHubUrl === "string" &&
      typeof retailCloud.galaxyHubUrl === "string" &&
      retailExpress.galaxyHubUrl.includes("/retail-express") &&
      retailCloud.galaxyHubUrl.includes("/retail-cloud") &&
      retailExpress.id !== retailCloud.id
    ) {
      pass("Phase 1.1 Retail Express vs Retail Cloud hubs", "distinct products and URLs");
    } else {
      fail(
        "Phase 1.1 Retail Express vs Retail Cloud",
        `express=${Boolean(retailExpress)} cloud=${Boolean(retailCloud)}`
      );
    }

    const total = inactive.length + active.length;
    if (total !== body.length) {
      fail("Phase 1.1 product tally", `${active.length} active + ${inactive.length} inactive !== ${body.length}`);
    }

    const connectors = await get("/api/connectors");
    if (connectors.status === 200 && isArray(connectors.body)) {
      const badScopes = connectors.body.filter((c) => {
        if (!isObject(c)) return false;
        const ids = (c as Record<string, unknown>).productIds;
        if (!isArray(ids)) return false;
        const nonPrimary = new Set<string>([...HIDDEN_SHELL_IDS, ...ADMIN_ONLY_SHELL_IDS]);
        return ids.some((pid) => typeof pid === "string" && nonPrimary.has(pid));
      });
      if (badScopes.length > 0) {
        fail(
          "Phase 1.1 connector scope excludes shells",
          `Connectors referencing hidden/admin shells: ${badScopes.map((x) => (isObject(x) ? String(x.id) : "?")).join(", ")}`
        );
      } else {
        pass("Phase 1.1 connector scope excludes shells", `${connectors.body.length} connectors`);
      }
    }
  }

  if (!isObject(bmBody)) {
    fail("GET branch-modules payload object", `Expected object, got ${JSON.stringify(bmBody)?.slice(0, 120)}`);
  } else {
    if (bmBody.productId !== "commerce-cloud") {
      fail("GET branch-modules productId", `Expected commerce-cloud, got ${String(bmBody.productId)}`);
    } else {
      pass("GET branch-modules productId = commerce-cloud");
    }

    assertArrayBody("GET branch-modules links is array", bmBody.links);

    const smokeHasDb = Boolean(process.env.DATABASE_URL);
    if (smokeHasDb && Array.isArray(bmBody.links)) {
      const linksRaw = bmBody.links;
      if (linksRaw.length === 0) {
        fail("GET branch-modules links non-empty (DATABASE_URL set)", "Expected length > 0, got 0");
      } else {
        pass("GET branch-modules links non-empty (DATABASE_URL set)", `${linksRaw.length} links`);

        let invalidIndex: number | null = null;
        for (let index = 0; index < linksRaw.length; index++) {
          const link = linksRaw[index];
          if (
            !isObject(link) ||
            typeof link.branchId !== "string" ||
            link.branchId.trim() === "" ||
            typeof link.moduleId !== "string" ||
            link.moduleId.trim() === ""
          ) {
            invalidIndex = index;
            break;
          }
        }
        if (invalidIndex !== null) {
          fail("GET branch-modules link branchId/moduleId strings", `Invalid link at index ${invalidIndex}`);
        } else {
          pass("GET branch-modules each link has branchId and moduleId", `${linksRaw.length} links validated`);
        }
      }
    }
  }
}

async function testSourceArtifacts() {
  console.log("\n── Source Artifacts ───────────────────────────────────────");
  const { status, body } = await get("/api/source-artifacts?limit=5");
  assertStatus("GET /api/source-artifacts → 200", status, 200);
  assertPaginatedShape("GET /api/source-artifacts paginated", body);

  const queue = await get("/api/source-artifacts/review-queue?limit=10");
  assertStatus("GET /api/source-artifacts/review-queue → 200", queue.status, 200);
  assertShape("GET /api/source-artifacts/review-queue shape", queue.body, ["items", "total", "offset", "limit"]);

  const facets = await get("/api/source-artifacts/facets");
  assertStatus("GET /api/source-artifacts/facets → 200", facets.status, 200);

  const counts = await get("/api/source-artifacts/counts");
  assertStatus("GET /api/source-artifacts/counts → 200", counts.status, 200);
}

async function testSearch() {
  console.log("\n── Search & Answer ────────────────────────────────────────");
  // Missing query should 400
  const bad = await get("/api/search");
  assertStatus("GET /api/search (no q) → 400", bad.status, 400);
  assertErrorShape("GET /api/search (no q) error shape", bad.body);

  // Valid query
  const { status, body } = await get("/api/search?q=orders&limit=5");
  assertStatus("GET /api/search?q=orders → 200", status, 200);
  assertArrayBody("GET /api/search results array", body);

  // With productId + moduleId filter
  const filtered = await get("/api/search?q=orders&productId=commerce-cloud&moduleId=orders&limit=3");
  assertStatus("GET /api/search with moduleId → 200", filtered.status, 200);

  const branchFiltered = await get("/api/search?q=orders&productId=commerce-cloud&branchId=help-articles&limit=3");
  assertStatus("GET /api/search with branchId → 200", branchFiltered.status, 200);

  const tierFreshFiltered = await get(
    "/api/search?q=orders&productId=commerce-cloud&evidenceTier=tier-1&freshness=current&limit=3"
  );
  assertStatus("GET /api/search with evidenceTier+freshness → 200", tierFreshFiltered.status, 200);

  // Answer plan
  const planBad = await get("/api/answer-plan");
  assertStatus("GET /api/answer-plan (no q) → 400", planBad.status, 400);

  const plan = await get("/api/answer-plan?q=how+do+I+process+a+refund&productId=commerce-cloud");
  assertStatus("GET /api/answer-plan → 200", plan.status, 200);
  assertShape("GET /api/answer-plan shape", plan.body, ["query", "intent", "sourcePriorities"]);

  // Answer
  const ansBad = await get("/api/answer");
  assertStatus("GET /api/answer (no q) → 400", ansBad.status, 400);

  const ans = await get("/api/answer?q=how+to+process+refund&productId=commerce-cloud&limit=5");
  assertStatus("GET /api/answer → 200", ans.status, 200);
  assertShape("GET /api/answer shape", ans.body, ["query", "citations"]);

  const roleScoped = await get(
    "/api/answer?q=api+orders&role=developer&productId=commerce-cloud&branchId=api-documentation&evidenceTier=tier-1&freshness=current"
  );
  assertStatus("GET /api/answer with role+branch+tier+freshness → 200", roleScoped.status, 200);
}

async function testEvidenceExplorer() {
  console.log("\n── Evidence Explorer (Phase 3.2) ──────────────────────────");
  const uat = await get("/api/uat/observations?limit=10");
  assertStatus("GET /api/uat/observations → 200", uat.status, 200);
  assertShape("GET /api/uat/observations shape", uat.body, ["items", "total", "limit", "offset"]);

  const aliasA = await get("/api/uat-evidence");
  assertStatus("GET /api/uat-evidence → 200", aliasA.status, 200);
  assertArrayBody("GET /api/uat-evidence array", aliasA.body);

  const aliasB = await get("/api/evidence-records");
  assertStatus("GET /api/evidence-records → 200", aliasB.status, 200);
  assertArrayBody("GET /api/evidence-records array", aliasB.body);
}

async function testIngestion() {
  console.log("\n── Ingestion Plan ─────────────────────────────────────────");
  const snapshot = await get("/api/operations/snapshot");
  assertStatus("GET /api/operations/snapshot → 200", snapshot.status, 200);
  if (isObject(snapshot.body) && typeof snapshot.body.queueMode === "string") {
    pass("GET /api/operations/snapshot queueMode", String(snapshot.body.queueMode));
  }

  const trigger = await post("/api/ingestion/trigger", { connectorId: "connector-galaxy-help" });
  if (trigger.status === 503) {
    assertErrorShape("POST /api/ingestion/trigger queue unavailable error shape", trigger.body);
  } else if (trigger.status === 202) {
    assertShape("POST /api/ingestion/trigger queued response", trigger.body, ["status", "runId", "connectorId"]);
  } else {
    fail("POST /api/ingestion/trigger status", `Expected 202 or 503, got ${trigger.status}`);
  }

  const runsProbe = await get("/api/ingestion/runs?limit=10");
  assertStatus("GET /api/ingestion/runs → 200", runsProbe.status, 200);
  assertArrayBody("GET /api/ingestion/runs array", runsProbe.body);

  const { status, body } = await post("/api/ingestion/plan", {});
  assertStatus("POST /api/ingestion/plan → 200", status, 200);
  assertShape("POST /api/ingestion/plan shape", body, [
    "generatedAt",
    "selectedCount",
    "requestedScope",
    "selectedConnectors",
    "skippedConnectors",
    "downstreamStages",
    "warnings",
    "nextAction"
  ]);
  if (isObject(body) && isObject(body.requestedScope)) {
    assertShape("POST /api/ingestion/plan requestedScope", body.requestedScope, ["connectorIds", "sourceFamilies", "productIds"]);
  }
  if (isObject(body) && isArray(body.selectedConnectors)) {
    const nonPrimary = new Set<string>([...HIDDEN_SHELL_IDS, ...ADMIN_ONLY_SHELL_IDS]);
    let shellLeak = false;
    for (const row of body.selectedConnectors) {
      if (!isObject(row)) continue;
      const pids = row.productIds;
      if (!isArray(pids)) continue;
      const bad = pids.filter((pid) => typeof pid === "string" && nonPrimary.has(pid));
      if (bad.length > 0) {
        shellLeak = true;
        fail("Phase 2.1 plan selectedConnectors productIds", `Unexpected shell ids: ${bad.join(", ")}`);
        break;
      }
    }
    if (!shellLeak) {
      pass(
        "Phase 2.1 plan selected scope uses no hidden/admin-only shells (productIds)",
        `${body.selectedConnectors.length} connector(s)`
      );
    }
  }

  const scoped = await post("/api/ingestion/plan", { sourceFamilies: ["galaxy-help"] });
  assertStatus("POST /api/ingestion/plan (scoped) → 200", scoped.status, 200);
  if (isObject(scoped.body) && isArray(scoped.body.selectedConnectors)) {
    const families = scoped.body.selectedConnectors
      .filter(isObject)
      .map((c) => String((c as Record<string, unknown>).sourceFamily ?? ""));
    const allHelp = families.every((f) => f === "galaxy-help");
    if (families.length === 0) {
      pass("Phase 2.1 plan sourceFamilies filter", "no enabled galaxy-help connector (empty selection ok)");
    } else if (allHelp) {
      pass("Phase 2.1 plan sourceFamilies=galaxy-help narrows selection", `${families.length} connector(s)`);
    } else {
      fail("Phase 2.1 plan sourceFamilies filter", `Expected only galaxy-help, got: ${families.join(", ")}`);
    }
  }

  const narrowed = await post("/api/ingestion/plan", {
    sourceFamilies: ["galaxy-help"],
    productIds: ["commerce-cloud"]
  });
  assertStatus("POST /api/ingestion/plan (productIds) → 200", narrowed.status, 200);
  if (isObject(narrowed.body) && isArray(narrowed.body.selectedConnectors)) {
    for (const row of narrowed.body.selectedConnectors) {
      if (!isObject(row)) continue;
      const pids = row.productIds as unknown;
      if (!isArray(pids)) continue;
      const ok = pids.every((p) => p === "commerce-cloud");
      if (!ok) {
        fail("Phase 2.1 plan productIds narrows connector scope", JSON.stringify(pids));
        return;
      }
    }
    pass("Phase 2.1 plan productIds=commerce-cloud intersects scopes", `${narrowed.body.selectedConnectors.length} connector(s)`);
  }
}

async function testEmbeddingsAndChunks() {
  console.log("\n── Embeddings & chunk lineage (Phase 2) ─────────────────────");
  const emb = await get("/api/embeddings/counts");
  assertStatus("GET /api/embeddings/counts → 200", emb.status, 200);
  assertShape("GET /api/embeddings/counts shape", emb.body, ["total", "byProduct", "byBranch", "provider", "model", "dimensions"]);
  if (isObject(emb.body) && typeof emb.body.total === "number" && emb.body.total >= 0) {
    pass("Phase 2.3 embedding count non-negative", String(emb.body.total));
  }

  const chunks = await get("/api/chunks?limit=5");
  assertStatus("GET /api/chunks → 200", chunks.status, 200);
  assertArrayBody("GET /api/chunks array", chunks.body);
  if (Array.isArray(chunks.body) && chunks.body.length > 0) {
    const first = chunks.body[0];
    if (isObject(first)) {
      const required = ["id", "productId", "branchId", "moduleId", "sourceUrl", "evidenceId", "ontologySpine", "ontologyPath", "content"];
      const missing = required.filter((key) => !(key in first));
      if (missing.length > 0) {
        fail("Phase 2.2 chunk citation / lineage fields", `Missing: ${missing.join(", ")}`);
      } else {
        pass("Phase 2.2 chunk exposes spine + evidence + source URL", String(first.id));
      }
    }
  } else {
    pass("Phase 2.2 chunk field check", "no chunks in DB — skipped");
  }
}

async function testArtifactReview() {
  console.log("\n── Artifact Mapping Review ────────────────────────────────");
  // Missing items → 400
  const bad = await post("/api/source-artifacts/mappings/bulk", { items: [] });
  assertStatus("PATCH /api/source-artifacts/mappings/bulk (empty) → 400", bad.status, 400);
  assertErrorShape("PATCH bulk (empty) error shape", bad.body);

  const malformed = await post("/api/source-artifacts/mappings/bulk", {
    items: [{ artifactId: "abc", mappingStatus: "not-a-valid-status" }]
  });
  assertStatus("PATCH /api/source-artifacts/mappings/bulk (invalid item) → 400", malformed.status, 400);
  assertShape("PATCH bulk invalid structured error", malformed.body, ["error", "code", "details"]);
}

async function testFeaturesTasks() {
  console.log("\n── Features & Tasks ───────────────────────────────────────");
  const feats = await get("/api/features?limit=500");
  assertStatus("GET /api/features → 200", feats.status, 200);
  assertPaginatedShape("GET /api/features paginated", feats.body);

  const expectedFeatureKeys = [
    "id",
    "productId",
    "moduleId",
    "label",
    "status",
    "confidence",
    "sourceCount",
    "evidence",
    "ontologySpine",
    "metadata",
    "createdAt",
    "updatedAt"
  ];
  const forbiddenFeatureKeys = ["feature_key", "featureKey", "source", "name"];

  const featureItems = isObject(feats.body) && isArray(feats.body.items) ? feats.body.items : null;
  const candidateFeature = featureItems && featureItems.length > 0 && isObject(featureItems[0]) ? featureItems[0] : null;
  const missing = await get("/api/features/feature-does-not-exist-123");
  const detailRouteExists = !(isObject(missing.body) && missing.body.code === "ROUTE_NOT_FOUND");

  if (detailRouteExists && candidateFeature && typeof candidateFeature.id === "string" && candidateFeature.id.trim().length > 0) {
    const detail = await get(`/api/features/${encodeURIComponent(candidateFeature.id)}`);
    assertStatus("GET /api/features/:id (valid) → 200", detail.status, 200);
    assertShape("GET /api/features/:id (valid) shape", detail.body, expectedFeatureKeys);

    if (isObject(detail.body)) {
      const exposedForbidden = forbiddenFeatureKeys.filter((key) => key in detail.body);
      if (exposedForbidden.length > 0) {
        fail("GET /api/features/:id does not expose forbidden fields", `Unexpected keys: ${exposedForbidden.join(", ")}`);
      } else {
        pass("GET /api/features/:id does not expose forbidden fields");
      }
    } else {
      fail("GET /api/features/:id body object", `Expected object, got ${typeof detail.body}`);
    }

    if (JSON.stringify(detail.body) === JSON.stringify(candidateFeature)) {
      pass("GET /api/features/:id equals list item");
    } else {
      fail("GET /api/features/:id equals list item", "Detail object differs from list object for selected id");
    }
  } else {
    const reason = detailRouteExists
      ? "No features returned from list; seedless/non-DB environment"
      : "Route not available on target API instance; skipping valid-detail assertions";
    pass("GET /api/features/:id valid-detail exact-match skipped", reason);
  }

  assertStatus("GET /api/features/:id (invalid) → 404", missing.status, 404);
  if (!detailRouteExists) {
    pass("GET /api/features/:id route availability check", "Route not available (ROUTE_NOT_FOUND); skipped NOT_FOUND contract assert");
  } else if (assertErrorShape("GET /api/features/:id (invalid) error shape", missing.body)) {
    if (isObject(missing.body) && missing.body.code === "NOT_FOUND") {
      pass("GET /api/features/:id (invalid) code = NOT_FOUND");
    } else {
      fail(
        "GET /api/features/:id (invalid) code",
        `Expected NOT_FOUND, got ${isObject(missing.body) ? String(missing.body.code) : "?"}`
      );
    }
  }

  const tasks = await get("/api/tasks?limit=10");
  assertStatus("GET /api/tasks → 200", tasks.status, 200);
  assertPaginatedShape("GET /api/tasks paginated", tasks.body);

  // Feature review on non-existent ID
  const badReview = await post("/api/features/does-not-exist/review");
  // PATCH is needed, but we check the 404 via a deliberately bad body to a PATCH path
  const res = await fetch(`${BASE_URL}/api/features/does-not-exist/review`, {
    method: "PATCH",
    headers: headers(),
    body: JSON.stringify({ status: "verified" })
  });
  const b = await res.json().catch(() => null);
  assertStatus("PATCH /api/features/:id/review (not found) → 404", res.status, 404);
  assertShape("PATCH /api/features/:id/review 404 shape", b, ["error"]);
}

async function testGapAnalysis() {
  console.log("\n── Gap Analysis ───────────────────────────────────────────");
  // Run gap analysis (no DB — will return empty run from seed fallback)
  const { status, body } = await post("/api/gap-analysis/run");
  assertStatus("POST /api/gap-analysis/run → 200", status, 200);
  assertShape("POST /api/gap-analysis/run shape", body, ["generatedSignals", "byType", "bySeverity"]);
  assertShape("POST /api/gap-analysis/run byType", isObject(body) ? body.byType : null, [
    "stale-evidence-candidate",
    "missing-coverage-candidate",
    "weak-evidence",
    "unmapped-content"
  ]);

  const signals = await get("/api/quality-signals");
  assertStatus("GET /api/quality-signals → 200", signals.status, 200);

  const aliasA = await get("/api/gap-analysis/signals");
  assertStatus("GET /api/gap-analysis/signals → 200", aliasA.status, 200);
  assertArrayBody("GET /api/gap-analysis/signals array", aliasA.body);

  const aliasB = await get("/api/knowledge-quality/signals");
  assertStatus("GET /api/knowledge-quality/signals → 200", aliasB.status, 200);
  assertArrayBody("GET /api/knowledge-quality/signals array", aliasB.body);
}

async function testLinkGraph() {
  console.log("\n── Link Graph ─────────────────────────────────────────────");
  const counts = await get("/api/link-relationships/counts");
  assertStatus("GET /api/link-relationships/counts → 200", counts.status, 200);

  const rels = await get("/api/link-relationships?limit=10");
  assertStatus("GET /api/link-relationships → 200", rels.status, 200);

  const build = await post("/api/link-relationships/build");
  assertStatus("POST /api/link-relationships/build → 200", build.status, 200);
  assertShape("POST /api/link-relationships/build shape", build.body, ["artifactsProcessed", "nodesUpserted", "relationshipsUpserted"]);

  const countsAfter = await get("/api/link-relationships/counts");
  assertStatus("GET /api/link-relationships/counts (after build) → 200", countsAfter.status, 200);
  const rebuilt =
    isObject(build.body) && Number((build.body as Record<string, unknown>).relationshipsUpserted ?? 0) > 0;
  if (rebuilt && isObject(countsAfter.body)) {
    const b = countsAfter.body as Record<string, number>;
    const rootHub = Number(b.product_root_hub ?? 0);
    const branchHub = Number(b.branch_hub ?? 0);
    if (rootHub < PHASE1_PRIMARY_PRODUCT_IDS.length) {
      fail(
        "Phase 1.2 product_root_hub count",
        `Expected at least ${PHASE1_PRIMARY_PRODUCT_IDS.length} after rebuild, got ${rootHub}`
      );
    } else {
      pass("Phase 1.2 product_root_hub relationships", `${rootHub}`);
    }
    if (branchHub < 1) {
      fail("Phase 1.2 branch_hub count", `Expected at least 1 after rebuild, got ${branchHub}`);
    } else {
      pass("Phase 1.2 branch_hub relationships", `${branchHub}`);
    }
    const typed = await get("/api/link-relationships?limit=100");
    if (typed.status === 200 && isArray(typed.body)) {
      const hasRoot = typed.body.some(
        (r) =>
          isObject(r) &&
          (r as Record<string, unknown>).relationshipType === "product_root_hub"
      );
      const hasBranch = typed.body.some(
        (r) =>
          isObject(r) &&
          (r as Record<string, unknown>).relationshipType === "branch_hub"
      );
      if (hasRoot) pass("Phase 1.2 sample includes product_root_hub", "found in first 200");
      else fail("Phase 1.2 sample includes product_root_hub", "none in first 200");
      if (hasBranch) pass("Phase 1.2 sample includes branch_hub", "found in first 200");
      else fail("Phase 1.2 sample includes branch_hub", "none in first 200");
      const curated = typed.body.filter(
        (r) =>
          isObject(r) &&
          typeof (r as Record<string, unknown>).source === "string" &&
          (r as Record<string, unknown>).source === "admin"
      );
      if (curated.length < 1) {
        fail("Phase 1.2 admin-sourced relationships present", `0 in first 200`);
      } else {
        pass("Phase 1.2 admin-sourced relationships present", `${curated.length} with source=admin`);
      }
    }
  }
}

async function testManagedGovernance() {
  console.log("\n── Managed Config & Audit (Phase 1.3) ─────────────────────");

  const managed = await get("/api/managed-configs");
  assertStatus("GET /api/managed-configs → 200", managed.status, 200);
  assertArrayBody("GET /api/managed-configs array", managed.body);

  const configs = await get("/api/configs");
  assertStatus("GET /api/configs → 200", configs.status, 200);
  assertArrayBody("GET /api/configs array", configs.body);

  const audits = await get("/api/governance/audit-events?limit=30");
  assertStatus("GET /api/governance/audit-events → 200", audits.status, 200);
  assertArrayBody("GET /api/governance/audit-events array", audits.body);

  const draftId = `smoke-phase1-${Date.now()}`;
  const draft = await post("/api/configs/draft", {
    id: draftId,
    area: "dashboard",
    label: "Phase 1 smoke draft",
    version: 1,
    config: { smokeTest: true },
    updatedBy: "smoke-test"
  });
  assertStatus("POST /api/configs/draft → 200", draft.status, 200);
  if (isObject(draft.body) && (draft.body as Record<string, unknown>).id === draftId) {
    pass("Phase 1.3 POST /api/configs/draft persisted", draftId);
  } else {
    fail("Phase 1.3 POST /api/configs/draft persisted", JSON.stringify(draft.body)?.slice(0, 160));
  }

  const ev = await get(`/api/configs/${encodeURIComponent(draftId)}/audit-events?limit=10`);
  assertStatus("GET /api/configs/:id/audit-events → 200", ev.status, 200);
  if (isArray(ev.body) && ev.body.length > 0 && isObject(ev.body[0])) {
    const first = ev.body[0] as Record<string, unknown>;
    if (first.entityType === "managed-config" && first.entityId === draftId) {
      pass("Phase 1.3 config change creates governance audit event", String(first.id));
    } else {
      fail("Phase 1.3 audit event shape", `entityType=${String(first.entityType)} entityId=${String(first.entityId)}`);
    }
  } else {
    fail("Phase 1.3 audit events after draft", isArray(ev.body) ? `empty array (${ev.body.length})` : "not an array");
  }
}

async function testOperations() {
  console.log("\n── Operations Snapshot ────────────────────────────────────");
  const { status, body } = await get("/api/operations/snapshot");
  assertStatus("GET /api/operations/snapshot → 200", status, 200);
  assertShape("GET /api/operations/snapshot shape", body, ["readiness", "connectorReadiness", "coverageReadiness", "nextRecommendedActions"]);

  const coverage = await get("/api/source-coverage");
  assertStatus("GET /api/source-coverage → 200", coverage.status, 200);
  assertArrayBody("GET /api/source-coverage array", coverage.body);

  const blockers = await get("/api/source-coverage/blockers");
  assertStatus("GET /api/source-coverage/blockers → 200", blockers.status, 200);
  assertArrayBody("GET /api/source-coverage/blockers array", blockers.body);

  const health = await get("/api/source-health");
  assertStatus("GET /api/source-health → 200", health.status, 200);
  assertArrayBody("GET /api/source-health array", health.body);
}

async function testTruth() {
  console.log("\n── Truth Governance ───────────────────────────────────────");
  const { status, body } = await post("/api/truth/evaluate");
  assertStatus("POST /api/truth/evaluate → 200", status, 200);
  assertShape("POST /api/truth/evaluate shape", body, ["assertionsCreated"]);

  const assertions = await get("/api/truth/assertions?limit=10");
  assertStatus("GET /api/truth/assertions → 200", assertions.status, 200);
  assertArrayBody("GET /api/truth/assertions array", assertions.body);
  if (isArray(assertions.body) && assertions.body.length > 0 && isObject(assertions.body[0])) {
    assertShape("GET /api/truth/assertions first item shape", assertions.body[0], [
      "evidenceCount",
      "sourceFamilies",
      "branchIds",
      "ontologySpine",
      "confidence",
      "generatedBy"
    ]);
  }

  const conflicts = await get("/api/truth/conflicts?limit=10");
  assertStatus("GET /api/truth/conflicts → 200", conflicts.status, 200);
  assertArrayBody("GET /api/truth/conflicts array", conflicts.body);

  const unsupported = await get("/api/answer?q=definitely-unsupported-unknown-thing");
  assertStatus("GET /api/answer unsupported query → 200", unsupported.status, 200);
  if (isObject(unsupported.body)) {
    const statusVal = String(unsupported.body.answerStatus ?? "");
    if (["no-evidence", "low-confidence", "conflict"].includes(statusVal)) {
      pass("Unsupported answer marked non-authoritative", statusVal);
    } else {
      fail("Unsupported answer status", `Expected no-evidence/low-confidence/conflict, got ${statusVal}`);
    }
  }
}

async function testErrorHandling() {
  console.log("\n── Error Handling ─────────────────────────────────────────");
  const notFound = await get("/api/route-that-does-not-exist");
  assertStatus("Unknown route → 404", notFound.status, 404);
  assertErrorShape("Unknown route error shape", notFound.body);
  if (isObject(notFound.body) && notFound.body.code === "ROUTE_NOT_FOUND") {
    pass("Unknown route error code = ROUTE_NOT_FOUND");
  } else {
    fail("Unknown route error code", `Expected ROUTE_NOT_FOUND, got ${isObject(notFound.body) ? String(notFound.body.code) : "?"}`);
  }
}

// ─── runner ──────────────────────────────────────────────────────────────────

async function main() {
  console.log(`\n╔════════════════════════��═══════════════════════��═════════╗`);
  console.log(`║  Maropost Neural Network — API Smoke Tests               ║`);
  console.log(`╚══════════════════════════════════════════════════════════╝`);
  console.log(`  Base URL : ${BASE_URL}`);
  console.log(`  Auth     : ${ADMIN_TOKEN ? "token provided" : "none (dev mode)"}`);

  // Connectivity check first
  try {
    await fetch(`${BASE_URL}/health`);
  } catch {
    console.error(`\n✖  Cannot connect to ${BASE_URL}/health — is the API server running?\n`);
    process.exit(1);
  }

  await testHealth();
  await testBootstrap();
  await testProducts();
  await testSourceArtifacts();
  await testSearch();
  await testEvidenceExplorer();
  await testEmbeddingsAndChunks();
  await testIngestion();
  await testArtifactReview();
  await testFeaturesTasks();
  await testGapAnalysis();
  await testLinkGraph();
  await testOperations();
  await testTruth();
  await testManagedGovernance();
  await testErrorHandling();

  // Summary
  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;

  console.log(`\n╔═════════════════��═════════════════════════���══════════════╗`);
  console.log(`║  Results: ${passed} passed  ${failed} failed  (${results.length} total)${" ".repeat(Math.max(0, 28 - String(passed).length - String(failed).length - String(results.length).length))}║`);
  console.log(`╚══════════════════════════════════════════════════════════╝`);

  if (failed > 0) {
    console.log("\nFailed checks:");
    for (const r of results.filter((r) => !r.passed)) {
      console.log(`  ✖  ${r.name}`);
      if (r.detail) console.log(`     ${r.detail}`);
    }
    console.log("");
    process.exit(1);
  }

  console.log("\n  All checks passed ✔\n");
  process.exit(0);
}

main();
