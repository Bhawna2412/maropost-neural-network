import { useMemo, useState } from "react";
import type { BranchId, ProductId, UserRole } from "@maropost/core";
import { StatusBadge } from "../components/StatusBadge";
import type { AppData } from "../appTypes";

interface SearchViewProps {
  data: AppData;
  apiBaseUrl: string;
  initialQuery?: string;
}

const USER_ROLES: UserRole[] = [
  "merchant",
  "store-staff",
  "admin",
  "developer",
  "support-agent",
  "technical-writer",
  "product-manager",
  "customer-success",
  "future-customer"
];

export function SearchView({ data, apiBaseUrl, initialQuery = "" }: SearchViewProps) {
  const [query, setQuery] = useState(initialQuery);
  const [productId, setProductId] = useState<ProductId | null>(null);
  const [branchId, setBranchId] = useState<BranchId | null>(null);
  const [moduleId, setModuleId] = useState<string | null>(null);
  const [evidenceTier, setEvidenceTier] = useState<string | null>(null);
  const [freshness, setFreshness] = useState<string | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const [answerResult, setAnswerResult] = useState<any>(null);
  const [searchStatus, setSearchStatus] = useState<"idle" | "running" | "done" | "failed">("idle");

  const activeProducts = useMemo(() => data.products.filter((product) => product.visibilityStatus === "active"), [data.products]);
  const selectedProduct = useMemo(() => activeProducts.find((product) => product.id === productId) ?? null, [activeProducts, productId]);
  const availableBranches = useMemo(
    () => selectedProduct?.branches ?? activeProducts.flatMap((product) => product.branches),
    [activeProducts, selectedProduct]
  );
  const availableModules = useMemo(
    () => selectedProduct?.modules ?? activeProducts.flatMap((product) => product.modules),
    [activeProducts, selectedProduct]
  );

  const handleSearch = async () => {
    if (query.trim().length < 2) {
      return;
    }

    setSearchStatus("running");
    try {
      const params = new URLSearchParams({
        q: query,
        limit: "8"
      });

      if (productId) params.append("productId", productId);
      if (branchId) params.append("branchId", branchId);
      if (moduleId) params.append("moduleId", moduleId);
      if (evidenceTier) params.append("evidenceTier", evidenceTier);
      if (freshness) params.append("freshness", freshness);
      if (role) params.append("role", role);

      const res = await fetch(`${apiBaseUrl}/api/answer?${params}`);
      if (res.ok) {
        const result = await res.json();
        setAnswerResult(result);
        setSearchStatus("done");
      } else {
        setSearchStatus("failed");
      }
    } catch (error) {
      console.error("Search failed:", error);
      setSearchStatus("failed");
    }
  };

  return (
    <section className="search-view">
      <div className="search-form-band">
        <h2>Search & Answer</h2>
        <div className="search-form">
          <div className="form-group">
            <label htmlFor="search-query">Query</label>
            <input
              id="search-query"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  handleSearch();
                }
              }}
              placeholder="Ask a product question..."
            />
          </div>

          <div className="form-group">
            <label htmlFor="search-product">Product</label>
            <select
              id="search-product"
              value={productId || ""}
              onChange={(e) => {
                const next = (e.target.value as ProductId) || null;
                setProductId(next);
                setModuleId(null);
                setBranchId(null);
              }}
            >
              <option value="">All products</option>
              {activeProducts.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.label}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="search-branch">Branch</label>
            <select id="search-branch" value={branchId || ""} onChange={(e) => setBranchId((e.target.value as BranchId) || null)}>
              <option value="">All branches</option>
              {availableBranches.map((branch) => (
                <option key={`${branch.id}-${branch.label}`} value={branch.id}>
                  {branch.label}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="search-module">Module</label>
            <select id="search-module" value={moduleId || ""} onChange={(e) => setModuleId(e.target.value || null)}>
              <option value="">All modules</option>
              {availableModules.map((module) => (
                <option key={`${module.id}-${module.label}`} value={module.id}>
                  {module.label}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="search-tier">Evidence tier</label>
            <select id="search-tier" value={evidenceTier || ""} onChange={(e) => setEvidenceTier(e.target.value || null)}>
              <option value="">All tiers</option>
              <option value="tier-1">Tier 1</option>
              <option value="tier-2">Tier 2</option>
              <option value="tier-3">Tier 3</option>
              <option value="tier-4">Tier 4</option>
              <option value="tier-5">Tier 5</option>
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="search-freshness">Freshness</label>
            <select id="search-freshness" value={freshness || ""} onChange={(e) => setFreshness(e.target.value || null)}>
              <option value="">All freshness</option>
              <option value="current">Current</option>
              <option value="stale">Stale</option>
              <option value="unknown">Unknown</option>
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="search-role">Role</label>
            <select id="search-role" value={role || ""} onChange={(e) => setRole((e.target.value as UserRole) || null)}>
              <option value="">All roles</option>
              {USER_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleSearch}
            disabled={searchStatus === "running" || query.trim().length < 2}
          >
            {searchStatus === "running" ? "Searching..." : "Search"}
          </button>
        </div>
      </div>

      {searchStatus === "failed" && <p className="empty-note">Search failed. Please try again.</p>}

      {answerResult && (
        <div className="answer-result">
          <AnswerCard result={answerResult} />
        </div>
      )}

      {searchStatus === "idle" && !answerResult && (
        <p className="empty-note">Enter a query and click Search to get started.</p>
      )}
    </section>
  );
}

function AnswerCard({ result }: { result: any }) {
  const [showPlan, setShowPlan] = useState(true);
  const [showChunks, setShowChunks] = useState(false);

  return (
    <div>
      {result.answerPlan && (
        <div className="answer-plan-card" style={{ marginBottom: "20px" }}>
          <div className="card-header" onClick={() => setShowPlan(!showPlan)} style={{ cursor: "pointer" }}>
            <strong>Answer Plan {showPlan ? "▼" : "▶"}</strong>
          </div>
          {showPlan && (
            <div className="card-body">
              {result.answerPlan.intent && (
                <div style={{ marginBottom: "12px" }}>
                  <StatusBadge status={result.answerPlan.intent} />
                </div>
              )}
              {result.answerPlan.sourcePriorities && result.answerPlan.sourcePriorities.length > 0 && (
                <div style={{ marginBottom: "12px" }}>
                  <h4>Source Priorities</h4>
                  {result.answerPlan.sourcePriorities.map((sp: any) => (
                    <div key={sp.branchId} className="source-priority-row">
                      <span>{sp.branchId}</span>
                      <div className="weight-bar" style={{ width: `${sp.weight * 100}%` }}></div>
                      <span>{(sp.weight * 100).toFixed(0)}%</span>
                    </div>
                  ))}
                </div>
              )}
              {result.answerPlan.inferredModules && result.answerPlan.inferredModules.length > 0 && (
                <div>
                  <h4>Inferred Modules</h4>
                  <ul>
                    {result.answerPlan.inferredModules.map((m: any) => (
                      <li key={m.id}>{m.label}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {result.answer && (
        <div className="answer-card" style={{ marginBottom: "20px" }}>
          <div className="card-header">
            <strong>Answer</strong>
          </div>
          <div className="card-body">
            <p>{result.answer}</p>
            {result.confidence !== undefined && (
              <div className="confidence-bar" style={{ marginTop: "12px" }}>
                <div className="bar-label">Confidence: {Math.round(result.confidence * 100)}%</div>
                <div
                  style={{
                    height: "8px",
                    backgroundColor: "#e0e0e0",
                    borderRadius: "4px",
                    overflow: "hidden"
                  }}
                >
                  <div
                    style={{
                      height: "100%",
                      width: `${result.confidence * 100}%`,
                      backgroundColor: result.confidence > 0.8 ? "#10b981" : result.confidence > 0.5 ? "#f59e0b" : "#ef4444"
                    }}
                  ></div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {result.citations && result.citations.length > 0 && (
        <div className="citations-section" style={{ marginBottom: "20px" }}>
          <h3>Citations</h3>
          <div className="citations-list">
            {result.citations.map((citation: any, idx: number) => (
              <div className="citation-card" key={citation.id}>
                <div style={{ marginBottom: "8px" }}>
                  <strong>[{idx + 1}]</strong> {citation.title}
                </div>
                <div style={{ fontSize: "12px", color: "#666", marginBottom: "8px" }}>
                  <a href={citation.sourceUrl} target="_blank" rel="noreferrer">
                    {citation.sourceUrl}
                  </a>
                </div>
                {citation.quote && (
                  <div style={{ fontSize: "12px", fontStyle: "italic", margin: "8px 0", color: "#555" }}>
                    "{citation.quote}"
                  </div>
                )}
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  {citation.branchId && <StatusBadge status={citation.branchId} size="sm" />}
                  {citation.evidenceTier && <StatusBadge status={citation.evidenceTier} size="sm" />}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {result.supportingChunks && result.supportingChunks.length > 0 && (
        <div className="supporting-chunks-section">
          <div onClick={() => setShowChunks(!showChunks)} style={{ cursor: "pointer" }}>
            <strong>Supporting Chunks {showChunks ? "▼" : "▶"}</strong>
          </div>
          {showChunks && (
            <div className="record-list" style={{ marginTop: "12px" }}>
              {result.supportingChunks.map((chunk: any) => (
                <article className="record-row" key={chunk.id}>
                  <div>
                    <strong>{chunk.title}</strong>
                    <span>{chunk.content.slice(0, 100)}...</span>
                  </div>
                  <div className="record-meta">
                    <span>{chunk.productId}</span>
                    <span>score {chunk.score?.toFixed(2) || "N/A"}</span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
