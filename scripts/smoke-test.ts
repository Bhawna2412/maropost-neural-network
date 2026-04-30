/**
 * Smoke / regression test script for the Maropost Neural Network API.
 *
 * Usage:
 *   # Start the API server first (npm run dev:api), then:
 *   npx tsx scripts/smoke-test.ts
 *   npx tsx scripts/smoke-test.ts --base http://127.0.0.1:4310
 *
 * Exit codes:
 *   0 — all checks passed
 *   1 — one or more checks failed
 *
 * Environment:
 *   API_BASE  overrides the default base URL (same as --base flag)
 *   ADMIN_TOKEN  included in Authorization header for write tests
 */

const BASE_URL = process.env.API_BASE ?? (process.argv.find((a) => a.startsWith("--base="))?.split("=")[1]) ?? "http://127.0.0.1:4310";
const ADMIN_TOKEN = process.env.ADMIN_TOKEN ?? null;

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
}

async function testIngestion() {
  console.log("\n── Ingestion Plan ─────────────────────────────────────────");
  const { status, body } = await post("/api/ingestion/plan", {});
  assertStatus("POST /api/ingestion/plan → 200", status, 200);
  assertShape("POST /api/ingestion/plan shape", body, ["generatedAt", "selectedCount"]);

  // Plan with scope filter
  const scoped = await post("/api/ingestion/plan", { sourceFamilies: ["galaxy-help"] });
  assertStatus("POST /api/ingestion/plan (scoped) → 200", scoped.status, 200);
}

async function testArtifactReview() {
  console.log("\n── Artifact Mapping Review ────────────────────────────────");
  // Missing items → 400
  const bad = await post("/api/source-artifacts/mappings/bulk", { items: [] });
  assertStatus("PATCH /api/source-artifacts/mappings/bulk (empty) → 400", bad.status, 400);
  assertErrorShape("PATCH bulk (empty) error shape", bad.body);
}

async function testFeaturesTasks() {
  console.log("\n── Features & Tasks ───────────────────────────────────────");
  const feats = await get("/api/features?limit=10");
  assertStatus("GET /api/features → 200", feats.status, 200);
  assertPaginatedShape("GET /api/features paginated", feats.body);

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
}

async function testLinkGraph() {
  console.log("\n── Link Graph ─────────────────────────────────────────────");
  const counts = await get("/api/link-relationships/counts");
  assertStatus("GET /api/link-relationships/counts → 200", counts.status, 200);

  const rels = await get("/api/link-relationships?limit=10");
  assertStatus("GET /api/link-relationships → 200", rels.status, 200);

  // Build is a POST (no-op without DB, still returns a shape)
  const build = await post("/api/link-relationships/build");
  assertStatus("POST /api/link-relationships/build → 200", build.status, 200);
  assertShape("POST /api/link-relationships/build shape", build.body, ["artifactsProcessed", "nodesUpserted", "relationshipsUpserted"]);
}

async function testOperations() {
  console.log("\n── Operations Snapshot ────────────────────────────────────");
  const { status, body } = await get("/api/operations/snapshot");
  assertStatus("GET /api/operations/snapshot → 200", status, 200);
  assertShape("GET /api/operations/snapshot shape", body, ["readiness"]);
}

async function testTruth() {
  console.log("\n── Truth Governance ───────────────────────────────────────");
  const { status, body } = await post("/api/truth/evaluate");
  assertStatus("POST /api/truth/evaluate → 200", status, 200);
  assertShape("POST /api/truth/evaluate shape", body, ["assertionsCreated"]);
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
  await testIngestion();
  await testArtifactReview();
  await testFeaturesTasks();
  await testGapAnalysis();
  await testLinkGraph();
  await testOperations();
  await testTruth();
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
