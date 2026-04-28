import {
  Activity,
  Boxes,
  Braces,
  CircleHelp,
  Database,
  FileSearch,
  GitBranch,
  Layers3,
  Link2,
  Network,
  Route,
  Search,
  SlidersHorizontal,
  Settings2,
  ShieldCheck,
  Sparkles,
  TestTubeDiagonal
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  apiEndpointRegistry,
  connectorConfigs,
  galaxyRoot,
  managedConfigs,
  products,
  qualitySignals,
  stackedApps,
  uatEvidence
} from "./data/knowledgeSeed";
import { ProductCard } from "./components/ProductCard";
import { MetricTile } from "./components/MetricTile";
import { Panel } from "./components/Panel";
import type {
  ApiEndpointRegistryEntry,
  ConnectorConfigRecord,
  KnowledgeQualitySignal,
  ManagedConfigRecord,
  MaropostProduct,
  ProductId,
  KnowledgeChunkRecord,
  LinkRelationship,
  SearchResultRecord,
  SourceCoverageRecord,
  SourceArtifactRecord,
  UatEvidenceRecord
} from "@maropost/core";

interface AppData {
  galaxyRoot: string;
  products: MaropostProduct[];
  uatEvidence: UatEvidenceRecord[];
  qualitySignals: KnowledgeQualitySignal[];
  apiEndpointRegistry: ApiEndpointRegistryEntry[];
  managedConfigs: ManagedConfigRecord[];
  connectorConfigs: ConnectorConfigRecord[];
  sourceArtifacts: SourceArtifactRecord[];
  sourceArtifactCounts: Record<string, number>;
  sourceMappingCounts: Record<string, number>;
  chunkCount: number;
  relationshipCounts: Record<string, number>;
  recentRelationships: LinkRelationship[];
  recentChunks: KnowledgeChunkRecord[];
  sourceCoverage: SourceCoverageRecord[];
  stackedApps: typeof stackedApps;
  storageMode: "seed" | "postgres";
}

const seedData: AppData = {
  galaxyRoot,
  products,
  uatEvidence,
  qualitySignals,
  apiEndpointRegistry,
  managedConfigs,
  connectorConfigs,
  sourceArtifacts: [],
  sourceArtifactCounts: {},
  sourceMappingCounts: {},
  chunkCount: 0,
  relationshipCounts: {},
  recentRelationships: [],
  recentChunks: [],
  sourceCoverage: [],
  stackedApps,
  storageMode: "seed"
};

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "http://127.0.0.1:4310";

const breadcrumbLabelPath = (artifact: SourceArtifactRecord) => {
  const raw = artifact.raw && typeof artifact.raw === "object" ? (artifact.raw as Record<string, unknown>) : null;
  const breadcrumbs = raw && Array.isArray(raw.breadcrumbs) ? raw.breadcrumbs : [];
  return breadcrumbs
    .map((item) => (item && typeof item === "object" ? (item as Record<string, unknown>).name : null))
    .filter((name): name is string => typeof name === "string" && name.length > 0)
    .join(" > ");
};

export function App() {
  const [data, setData] = useState<AppData>(seedData);
  const [selectedProductId, setSelectedProductId] = useState<ProductId>("retail-express");
  const [apiStatus, setApiStatus] = useState<"loading" | "connected" | "fallback">("loading");
  const [artifactFilter, setArtifactFilter] = useState<"all" | SourceArtifactRecord["artifactType"]>("all");
  const [mappingStatus, setMappingStatus] = useState<"idle" | "running" | "done" | "failed">("idle");
  const [chunkingStatus, setChunkingStatus] = useState<"idle" | "running" | "done" | "failed">("idle");
  const [linkGraphStatus, setLinkGraphStatus] = useState<"idle" | "running" | "done" | "failed">("idle");
  const [pipelineStatus, setPipelineStatus] = useState<Record<string, "idle" | "running" | "done" | "failed">>({});
  const [reviewArtifacts, setReviewArtifacts] = useState<SourceArtifactRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResultRecord[]>([]);
  const [searchStatus, setSearchStatus] = useState<"idle" | "running" | "done" | "failed">("idle");
  const activeProducts = useMemo(
    () => data.products.filter((product) => product.visibilityStatus === "active"),
    [data.products]
  );
  const hiddenProducts = useMemo(
    () => data.products.filter((product) => product.visibilityStatus !== "active"),
    [data.products]
  );
  const selectedProduct =
    activeProducts.find((product) => product.id === selectedProductId) ?? activeProducts[0] ?? data.products[0] ?? products[0]!;

  const loadBootstrap = useCallback(
    () => {
      const controller = new AbortController();
      const promise = fetch(`${apiBaseUrl}/api/bootstrap`, { signal: controller.signal })
        .then((response) => {
          if (!response.ok) {
            throw new Error(`API returned ${response.status}`);
          }
          return response.json() as Promise<AppData>;
        })
        .then((payload) => {
          setData(payload);
          setApiStatus("connected");
          return fetch(`${apiBaseUrl}/api/source-artifacts?mappingStatus=needs-review&limit=12`, {
            signal: controller.signal
          });
        })
        .then((response) => {
          if (!response.ok) {
            throw new Error(`Review queue returned ${response.status}`);
          }
          return response.json() as Promise<SourceArtifactRecord[]>;
        })
        .then((payload) => {
          setReviewArtifacts(payload);
        })
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === "AbortError") {
            return;
          }
          setApiStatus("fallback");
        });
      return { controller, promise };
    },
    []
  );

  useEffect(() => {
    const { controller } = loadBootstrap();
    return () => controller.abort();
  }, [loadBootstrap]);

  const runArtifactMapping = () => {
    setMappingStatus("running");
    fetch(`${apiBaseUrl}/api/source-artifacts/classify`, { method: "POST" })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Mapping returned ${response.status}`);
        }
        return response.json();
      })
      .then(() => loadBootstrap().promise)
      .then(() => setMappingStatus("done"))
      .catch(() => setMappingStatus("failed"));
  };

  const runChunking = () => {
    setChunkingStatus("running");
    fetch(`${apiBaseUrl}/api/source-artifacts/chunk`, { method: "POST" })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Chunking returned ${response.status}`);
        }
        return response.json();
      })
      .then(() => loadBootstrap().promise)
      .then(() => setChunkingStatus("done"))
      .catch(() => setChunkingStatus("failed"));
  };

  const runLinkGraphBuild = () => {
    setLinkGraphStatus("running");
    fetch(`${apiBaseUrl}/api/link-relationships/build`, { method: "POST" })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Link graph returned ${response.status}`);
        }
        return response.json();
      })
      .then(() => loadBootstrap().promise)
      .then(() => setLinkGraphStatus("done"))
      .catch(() => setLinkGraphStatus("failed"));
  };

  const runSearch = () => {
    if (searchQuery.trim().length < 2) {
      setSearchResults([]);
      setSearchStatus("idle");
      return;
    }
    setSearchStatus("running");
    fetch(`${apiBaseUrl}/api/search?q=${encodeURIComponent(searchQuery)}&productId=${selectedProduct.id}&limit=6`)
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Search returned ${response.status}`);
        }
        return response.json() as Promise<SearchResultRecord[]>;
      })
      .then((payload) => {
        setSearchResults(payload);
        setSearchStatus("done");
      })
      .catch(() => setSearchStatus("failed"));
  };

  const runConnectorPipeline = (connectorId: string) => {
    setPipelineStatus((current) => ({ ...current, [connectorId]: "running" }));
    fetch(`${apiBaseUrl}/api/ingestion/connectors/${connectorId}/pipeline`, { method: "POST" })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Pipeline returned ${response.status}`);
        }
        return response.json();
      })
      .then(() => loadBootstrap().promise)
      .then(() => setPipelineStatus((current) => ({ ...current, [connectorId]: "done" })))
      .catch(() => setPipelineStatus((current) => ({ ...current, [connectorId]: "failed" })));
  };

  const totals = useMemo(() => {
    const totalBranches = activeProducts.reduce((sum, product) => sum + product.branches.length, 0);
    const totalModules = activeProducts.reduce((sum, product) => sum + product.modules.length, 0);
    const totalEvidence = activeProducts.reduce(
      (sum, product) => sum + product.modules.reduce((moduleSum, module) => moduleSum + module.evidenceCount, 0),
      0
    );
    const totalSignals = activeProducts.reduce(
      (sum, product) => sum + product.modules.reduce((moduleSum, module) => moduleSum + module.openSignals, 0),
      0
    );
    return { totalBranches, totalModules, totalEvidence, totalSignals };
  }, [activeProducts]);

  const selectedContext = useMemo(() => {
    const signals = data.qualitySignals.filter((signal) => signal.productId === selectedProduct.id);
    const evidence = data.uatEvidence.filter((record) => record.productId === selectedProduct.id);
    return { signals, evidence };
  }, [data.qualitySignals, data.uatEvidence, selectedProduct]);

  const filteredArtifacts = useMemo(
    () =>
      artifactFilter === "all"
        ? data.sourceArtifacts
        : data.sourceArtifacts.filter((artifact) => artifact.artifactType === artifactFilter),
    [artifactFilter, data.sourceArtifacts]
  );

  const artifactTypes = useMemo(
    () => ["all", ...Object.keys(data.sourceArtifactCounts)] as Array<"all" | SourceArtifactRecord["artifactType"]>,
    [data.sourceArtifactCounts]
  );

  const coverageSummary = useMemo(
    () => ({
      chunked: data.sourceCoverage.filter((item) => item.coverageStatus === "chunked").length,
      pulled: data.sourceCoverage.filter((item) => item.coverageStatus === "pulled").length,
      notPulled: data.sourceCoverage.filter((item) => item.coverageStatus === "not-pulled").length
    }),
    [data.sourceCoverage]
  );
  const coverageRows = useMemo(
    () =>
      [...data.sourceCoverage].sort(
        (left, right) =>
          left.coverageStatus.localeCompare(right.coverageStatus) ||
          left.visibilityStatus.localeCompare(right.visibilityStatus) ||
          left.productLabel.localeCompare(right.productLabel) ||
          left.branchLabel.localeCompare(right.branchLabel)
      ),
    [data.sourceCoverage]
  );

  return (
    <main className="app-shell">
      <aside className="sidebar" aria-label="Primary navigation">
        <div className="brand-mark">
          <Network size={26} aria-hidden />
          <div>
            <strong>Maropost</strong>
            <span>Neural Network</span>
          </div>
        </div>

        <nav className="nav-stack">
          <a className="nav-item active" href="#overview">
            <Boxes size={18} aria-hidden />
            <span>Product Overview</span>
          </a>
          <a className="nav-item" href="#evidence">
            <ShieldCheck size={18} aria-hidden />
            <span>Evidence</span>
          </a>
          <a className="nav-item" href="#admin">
            <Settings2 size={18} aria-hidden />
            <span>Admin Console</span>
          </a>
          <a className="nav-item" href="#ecosystem">
            <Layers3 size={18} aria-hidden />
            <span>Stacked Apps</span>
          </a>
        </nav>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div>
            <p className="eyebrow">Product Knowledge Operating System</p>
            <h1>Maropost Neural Network</h1>
          </div>
          <div className="search-box">
            <Search size={18} aria-hidden />
            <input
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  runSearch();
                }
              }}
              placeholder="Search product, module, feature, task, evidence"
              aria-label="Search knowledge chunks"
            />
            <button type="button" onClick={runSearch} disabled={searchStatus === "running"}>
              Search
            </button>
          </div>
        </header>

        <section className="hero-band" id="overview">
          <div>
            <p className="eyebrow">Galaxy root</p>
            <h2>{data.galaxyRoot}</h2>
            <p>
              Core knowledge substrate for products, branches, modules, features, tasks, evidence, UAT observations,
              source relationships, and future stacked applications.
            </p>
            <div className="runtime-strip">
              <span>{apiStatus === "connected" ? "API connected" : apiStatus === "loading" ? "Connecting to API" : "Seed fallback"}</span>
              <span>{data.storageMode} storage</span>
            </div>
          </div>
          <div className="hero-actions">
            <button type="button">
              <Route size={17} aria-hidden />
              User Console
            </button>
            <button type="button" className="secondary">
              <Settings2 size={17} aria-hidden />
              Admin Console
            </button>
          </div>
        </section>

        <section className="metric-grid" aria-label="Platform metrics">
          <MetricTile
            icon={Boxes}
            label="Products"
            value={activeProducts.length.toString()}
            detail={`${hiddenProducts.length} hidden shells managed by admin`}
          />
          <MetricTile icon={GitBranch} label="Branches" value={totals.totalBranches.toString()} detail="Universal source branches" />
          <MetricTile
            icon={Database}
            label="Artifacts"
            value={Object.values(data.sourceArtifactCounts).reduce((sum, count) => sum + count, 0).toString()}
            detail="Pulled from Galaxy"
          />
          <MetricTile icon={FileSearch} label="Chunks" value={data.chunkCount.toString()} detail="Evidence-backed retrieval units" />
          <MetricTile
            icon={Link2}
            label="Links"
            value={Object.values(data.relationshipCounts).reduce((sum, count) => sum + count, 0).toString()}
            detail="Graph relationship records"
          />
          <MetricTile
            icon={Activity}
            label="Coverage"
            value={coverageSummary.chunked.toString()}
            detail={`${coverageSummary.notPulled} branches not pulled`}
          />
        </section>

        <section className="product-grid" aria-label="Products">
          {activeProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              selected={product.id === selectedProduct.id}
              onSelect={() => setSelectedProductId(product.id)}
            />
          ))}
        </section>

        <ProductDetail product={selectedProduct} evidence={selectedContext.evidence} signals={selectedContext.signals} />

        {searchResults.length > 0 && (
          <section className="source-artifacts-band" id="search-results">
            <div className="detail-header">
              <div>
                <p className="eyebrow">Citation-ready search</p>
                <h2>Search Results</h2>
                <p>Chunk-level matches scoped to {selectedProduct.label}, with source URLs and ontology paths preserved.</p>
              </div>
            </div>
            <div className="artifact-table">
              {searchResults.map((result) => (
                <article className="artifact-row" key={result.chunk.id}>
                  <div>
                    <strong>{result.chunk.title}</strong>
                    <a href={result.chunk.sourceUrl} target="_blank" rel="noreferrer">
                      {result.chunk.sourceUrl}
                    </a>
                    <small className="ontology-path">{result.chunk.content.slice(0, 240)}{result.chunk.content.length > 240 ? "..." : ""}</small>
                  </div>
                  <div className="artifact-meta">
                    <span>{result.chunk.productId}</span>
                    <span>{result.chunk.moduleId ?? "module pending"}</span>
                    <span>{result.chunk.tokenEstimate} tokens</span>
                    <span>score {result.score.toFixed(1)}</span>
                    {result.matchedTerms.map((term) => (
                      <span key={term}>{term}</span>
                    ))}
                  </div>
                  {result.chunk.ontologyPath.length > 0 && <small className="ontology-path">{result.chunk.ontologyPath.join(" > ")}</small>}
                </article>
              ))}
            </div>
          </section>
        )}

        <section className="two-column">
          <Panel id="evidence" title="UAT Evidence Core" icon={TestTubeDiagonal}>
            <div className="record-list">
              {data.uatEvidence.map((record) => (
                <article className="record-row" key={record.id}>
                  <div>
                    <strong>{record.feature}</strong>
                    <span>{record.uiPath}</span>
                  </div>
                  <div className="record-meta">
                    <span>{record.environment}</span>
                    <span>{record.reviewStatus}</span>
                    <span>{record.freshness}</span>
                  </div>
                </article>
              ))}
            </div>
          </Panel>

          <Panel title="Knowledge Quality Signals" icon={FileSearch}>
            <div className="record-list">
              {data.qualitySignals.map((signal) => (
                <article className="record-row" key={signal.id}>
                  <div>
                    <strong>{signal.label}</strong>
                    <span>{signal.type.replaceAll("-", " ")}</span>
                  </div>
                  <div className={`severity ${signal.severity}`}>{signal.severity}</div>
                </article>
              ))}
            </div>
          </Panel>
        </section>

        <section className="source-artifacts-band" id="source-artifacts">
          <div className="detail-header">
            <div>
              <p className="eyebrow">Live Galaxy ingestion</p>
              <h2>Source Artifacts</h2>
              <p>Persisted categories, knowledge bases, and articles pulled from Galaxy with product/module mapping status and confidence.</p>
            </div>
            <div className="artifact-filters" aria-label="Artifact type filters">
              <SlidersHorizontal size={17} aria-hidden />
              {artifactTypes.map((type) => (
                <button
                  type="button"
                  key={type}
                  className={artifactFilter === type ? "active" : ""}
                  onClick={() => setArtifactFilter(type)}
                >
                  {type === "all" ? "All" : type}
                </button>
              ))}
              <button type="button" className="run-map-button" onClick={runArtifactMapping} disabled={mappingStatus === "running"}>
                {mappingStatus === "running" ? "Mapping" : "Run mapping"}
              </button>
            </div>
          </div>

          <div className="artifact-counts" aria-label="Source artifact counts">
            {Object.entries(data.sourceArtifactCounts).map(([type, count]) => (
              <span key={type}>
                <strong>{count}</strong>
                {type}
              </span>
            ))}
          </div>

          <div className="mapping-counts" aria-label="Source mapping counts">
            {Object.entries(data.sourceMappingCounts).map(([status, count]) => (
              <span className={`mapping-pill ${status}`} key={status}>
                {count} {status}
              </span>
            ))}
            {mappingStatus === "done" && <span>Mapping run completed</span>}
            {mappingStatus === "failed" && <span className="mapping-pill needs-review">Mapping run failed</span>}
          </div>

          <div className="artifact-table">
            {filteredArtifacts.length > 0 ? (
              filteredArtifacts.map((artifact) => (
                <article className="artifact-row" key={artifact.id}>
                  <div>
                    <strong>{artifact.title}</strong>
                    <a href={artifact.sourceUrl} target="_blank" rel="noreferrer">
                      {artifact.sourceUrl}
                    </a>
                  </div>
                  <div className="artifact-meta">
                    <span>{artifact.artifactType}</span>
                    <span className={`mapping-pill ${artifact.mappingStatus}`}>{artifact.mappingStatus}</span>
                    <span>{artifact.mappingScope}</span>
                    <span>{artifact.productId ?? "product unmapped"}</span>
                    <span>{artifact.moduleId ?? "module unmapped"}</span>
                    <span>{artifact.branchId ?? "branch pending"}</span>
                    <span>v{artifact.artifactVersion}</span>
                    <span>{artifact.contentHash ? artifact.contentHash.slice(0, 8) : "hash pending"}</span>
                    {artifact.mappingConfidence !== null && <span>{Math.round(artifact.mappingConfidence * 100)}%</span>}
                  </div>
                  {artifact.ontologyPath.length > 0 && <small className="ontology-path">{artifact.ontologyPath.join(" > ")}</small>}
                </article>
              ))
            ) : (
              <p className="empty-note">No source artifacts are available yet. Run Galaxy ingestion to populate this view.</p>
            )}
          </div>
        </section>

        <section className="two-column">
          <Panel title="Source Coverage Matrix" icon={Database}>
            <div className="coverage-summary">
              <span><strong>{coverageSummary.chunked}</strong> chunked</span>
              <span><strong>{coverageSummary.pulled}</strong> pulled only</span>
              <span><strong>{coverageSummary.notPulled}</strong> not pulled</span>
            </div>
            <div className="coverage-list">
              {coverageRows.slice(0, 18).map((item) => (
                <article className="coverage-row" key={`${item.productId}-${item.branchId}`}>
                  <div>
                    <strong>{item.productLabel}</strong>
                    <span>{item.branchLabel} · {item.sourceFamily}</span>
                  </div>
                  <div className="coverage-metrics">
                    <span className={`coverage-status ${item.coverageStatus}`}>{item.coverageStatus}</span>
                    <span>{item.artifactCount} artifacts</span>
                    <span>{item.chunkCount} chunks</span>
                    <span>{item.visibilityStatus}</span>
                  </div>
                </article>
              ))}
            </div>
          </Panel>

          <Panel title="Chunk + Evidence Pipeline" icon={FileSearch}>
            <div className="pipeline-header">
              <div>
                <strong>{data.chunkCount} chunks indexed</strong>
                <span>Mapped articles become citation-ready evidence records.</span>
              </div>
              <button type="button" className="run-map-button" onClick={runChunking} disabled={chunkingStatus === "running"}>
                {chunkingStatus === "running" ? "Chunking" : "Run chunking"}
              </button>
            </div>
            <div className="record-list">
              {data.recentChunks.map((chunk) => (
                <article className="record-row review-row" key={chunk.id}>
                  <div>
                    <strong>{chunk.title}</strong>
                    <span>{chunk.content.slice(0, 140)}{chunk.content.length > 140 ? "..." : ""}</span>
                    {chunk.ontologyPath.length > 0 && <small>{chunk.ontologyPath.join(" > ")}</small>}
                  </div>
                  <div className="record-meta">
                    <span>{chunk.productId ?? "root"}</span>
                    <span>{chunk.tokenEstimate} tokens</span>
                    <span>{chunk.evidenceId.replace("evidence-", "")}</span>
                  </div>
                </article>
              ))}
              {data.recentChunks.length === 0 && <p className="empty-note">No chunks are available yet. Run chunking after artifact mapping.</p>}
              {chunkingStatus === "done" && <p className="empty-note">Chunking completed and evidence records were refreshed.</p>}
              {chunkingStatus === "failed" && <p className="empty-note">Chunking failed. Check the API logs before retrying.</p>}
            </div>
          </Panel>

          <Panel title="Link Intelligence Layer" icon={Link2}>
            <div className="pipeline-header">
              <div>
                <strong>
                  {Object.values(data.relationshipCounts).reduce((sum, count) => sum + count, 0)} relationship records
                </strong>
                <span>Hub links, canonical URLs, hierarchy edges, and related source references stored as graph records.</span>
              </div>
              <button type="button" className="run-map-button" onClick={runLinkGraphBuild} disabled={linkGraphStatus === "running"}>
                {linkGraphStatus === "running" ? "Building" : "Build graph"}
              </button>
            </div>
            <div className="mapping-counts" aria-label="Relationship counts">
              {Object.entries(data.relationshipCounts).map(([type, count]) => (
                <span className="mapping-pill mapped" key={type}>
                  {count} {type.replaceAll("_", " ")}
                </span>
              ))}
            </div>
            <div className="record-list">
              {data.recentRelationships.slice(0, 8).map((relationship) => (
                <article className="record-row review-row" key={relationship.id}>
                  <div>
                    <strong>{relationship.relationshipType.replaceAll("_", " ")}</strong>
                    <span>{relationship.fromNode.label} &gt; {relationship.toNode.label}</span>
                  </div>
                  <div className="record-meta">
                    <span>{relationship.source}</span>
                    <span>{Math.round(relationship.confidence * 100)}%</span>
                    <span>{relationship.toNode.type}</span>
                  </div>
                </article>
              ))}
              {data.recentRelationships.length === 0 && <p className="empty-note">No link graph has been built yet.</p>}
              {linkGraphStatus === "done" && <p className="empty-note">Link graph refreshed from current artifacts.</p>}
              {linkGraphStatus === "failed" && <p className="empty-note">Link graph build failed. Check the API logs before retrying.</p>}
            </div>
          </Panel>

          <Panel id="admin" title="Admin-Managed Configuration" icon={Settings2}>
            <div className="config-grid">
              {data.managedConfigs.map((config) => (
                <article className="config-card" key={config.id}>
                  <span>{config.area.replaceAll("-", " ")}</span>
                  <strong>{config.label}</strong>
                  <small>
                    v{config.version} · {config.state}
                  </small>
                </article>
              ))}
            </div>
          </Panel>

          <Panel title="Knowledge Quality Review Queue" icon={FileSearch}>
            <div className="record-list">
              {reviewArtifacts.map((artifact) => (
                <article className="record-row review-row" key={artifact.id}>
                  <div>
                    <strong>{artifact.title}</strong>
                    <span>{breadcrumbLabelPath(artifact) || artifact.mappingRationale || "Awaiting admin assignment"}</span>
                    {artifact.ontologyPath.length > 0 && <small>{artifact.ontologyPath.join(" > ")}</small>}
                  </div>
                  <div className="record-meta">
                    <span>{artifact.productId ?? "root"}</span>
                    <span>{artifact.moduleId ?? "unassigned"}</span>
                    <span>{artifact.mappingStatus}</span>
                  </div>
                </article>
              ))}
              {reviewArtifacts.length === 0 && <p className="empty-note">No review items are waiting in the queue.</p>}
            </div>
          </Panel>
        </section>

        <section className="two-column">
          <Panel title="Product Shell Inventory" icon={Boxes}>
            <div className="record-list">
              {hiddenProducts.map((product) => (
                <article className="record-row" key={product.id}>
                  <div>
                    <strong>{product.label}</strong>
                    <span>{product.galaxyHubUrl}</span>
                  </div>
                  <div className="record-meta">
                    <span>{product.shellType}</span>
                    <span>{product.visibilityStatus}</span>
                    <span>{product.branches.length} branches</span>
                  </div>
                </article>
              ))}
              {hiddenProducts.length === 0 && <p className="empty-note">No hidden product shells are configured.</p>}
            </div>
          </Panel>

          <Panel title="Vanilla API v2 Registry" icon={Braces}>
            <div className="endpoint-list">
              {data.apiEndpointRegistry.map((endpoint) => (
                <article className="endpoint-row" key={endpoint.id}>
                  <code>{endpoint.method}</code>
                  <span>{endpoint.path}</span>
                  <small>{endpoint.group}</small>
                </article>
              ))}
            </div>
          </Panel>
        </section>

        <section className="two-column">
          <Panel title="Connector Runtime" icon={Database}>
            <div className="record-list">
              {data.connectorConfigs.map((connector) => (
                <article className="record-row" key={connector.id}>
                  <div>
                    <strong>{connector.label}</strong>
                    <span>{connector.baseUrl}</span>
                  </div>
                  <div className="record-meta">
                    <span>{connector.state}</span>
                    <span>{connector.lastStatus}</span>
                    <button
                      type="button"
                      className="mini-action"
                      onClick={() => runConnectorPipeline(connector.id)}
                      disabled={!connector.enabled || pipelineStatus[connector.id] === "running"}
                    >
                      {pipelineStatus[connector.id] === "running" ? "Running" : "Pipeline"}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </Panel>

          <Panel title="Live Integration Boundary" icon={Link2}>
            <div className="config-grid">
              <article className="config-card">
                <span>bootstrap</span>
                <strong>{apiBaseUrl}/api/bootstrap</strong>
                <small>UI reads this endpoint before falling back to seeds.</small>
              </article>
              <article className="config-card">
                <span>ingestion</span>
                <strong>POST /api/ingestion/connectors/:id/discover</strong>
                <small>Requires GALAXY_BEARER_TOKEN for live Galaxy discovery.</small>
              </article>
            </div>
          </Panel>
        </section>

        <section className="ecosystem-band" id="ecosystem">
          <div className="section-heading">
            <p className="eyebrow">Stacked application ecosystem</p>
            <h2>Build on the knowledge substrate</h2>
          </div>
          <div className="ecosystem-grid">
            <article>
              <FileSearch size={21} aria-hidden />
              <strong>Gap Intelligence & Content Update</strong>
              <span>Advanced gap scoring, conflict analysis, remediation, and update workflows.</span>
            </article>
            <article>
              <TestTubeDiagonal size={21} aria-hidden />
              <strong>Synthetic UAT Automation</strong>
              <span>Controlled browser journeys that feed product-observation evidence back in.</span>
            </article>
            <article>
              <Sparkles size={21} aria-hidden />
              <strong>AI Support Copilot</strong>
              <span>Cited assistant workflows powered by governed evidence and truth records.</span>
            </article>
            <article>
              <CircleHelp size={21} aria-hidden />
              <strong>Launch Readiness</strong>
              <span>Readiness scoring from coverage, release notes, UAT evidence, and source health.</span>
            </article>
            <article>
              <Activity size={21} aria-hidden />
              <strong>Product Insights</strong>
              <span>Demand, community pain, ideas, weak coverage, and feature trends.</span>
            </article>
            <article>
              <Link2 size={21} aria-hidden />
              <strong>Developer Intelligence</strong>
              <span>API behavior search, endpoint drift, examples, and technical evidence views.</span>
            </article>
          </div>
        </section>
      </section>
    </main>
  );
}

interface ProductDetailProps {
  product: MaropostProduct;
  evidence: UatEvidenceRecord[];
  signals: KnowledgeQualitySignal[];
}

function ProductDetail({ product, evidence, signals }: ProductDetailProps) {
  const branchWarnings = product.branches.filter((branch) => branch.health !== "healthy").length;
  const moduleEvidenceCount = product.modules.reduce((sum, module) => sum + module.evidenceCount, 0);

  return (
    <section className="product-detail" aria-label={`${product.label} intelligence detail`}>
      <div className="detail-header">
        <div>
          <p className="eyebrow">Selected product intelligence</p>
          <h2>{product.label}</h2>
          <p>{product.description}</p>
        </div>
        <a href={product.galaxyHubUrl} target="_blank" rel="noreferrer">
          <Link2 size={17} aria-hidden />
          Galaxy hub
        </a>
      </div>

      <div className="detail-stats" aria-label="Selected product stats">
        <span>{product.branches.length} branches</span>
        <span>{product.modules.length} modules</span>
        <span>{moduleEvidenceCount} evidence refs</span>
        <span>{branchWarnings} branch reviews</span>
      </div>

      <div className="detail-grid">
        <div className="detail-section">
          <div className="detail-title">
            <GitBranch size={17} aria-hidden />
            <strong>Source Branches</strong>
          </div>
          <div className="branch-list">
            {product.branches.map((branch) => (
              <article className="branch-row" key={branch.id}>
                <div>
                  <strong>{branch.label}</strong>
                  <span>{branch.purpose}</span>
                </div>
                <div className={`health-dot ${branch.health}`}>{branch.health}</div>
              </article>
            ))}
          </div>
        </div>

        <div className="detail-section">
          <div className="detail-title">
            <Boxes size={17} aria-hidden />
            <strong>Modules, Features, Tasks</strong>
          </div>
          <div className="module-table">
            {product.modules.map((module) => (
              <article className="module-row" key={module.id}>
                <div>
                  <strong>{module.label}</strong>
                  <span>{module.description}</span>
                </div>
                <div className="module-counts">
                  <span>{module.featureCount} features</span>
                  <span>{module.taskCount} tasks</span>
                  <span>{module.openSignals} signals</span>
                </div>
              </article>
            ))}
          </div>
        </div>

        <div className="detail-section">
          <div className="detail-title">
            <TestTubeDiagonal size={17} aria-hidden />
            <strong>UAT Evidence Records</strong>
          </div>
          {evidence.length > 0 ? (
            <div className="branch-list">
              {evidence.map((record) => (
                <article className="branch-row" key={record.id}>
                  <div>
                    <strong>{record.feature}</strong>
                    <span>{record.task} · {record.uiPath}</span>
                  </div>
                  <div className="health-dot warning">{record.result}</div>
                </article>
              ))}
            </div>
          ) : (
            <p className="empty-note">No UAT records have been captured for this product yet.</p>
          )}
        </div>

        <div className="detail-section">
          <div className="detail-title">
            <FileSearch size={17} aria-hidden />
            <strong>Gap Candidates</strong>
          </div>
          {signals.length > 0 ? (
            <div className="branch-list">
              {signals.map((signal) => (
                <article className="branch-row" key={signal.id}>
                  <div>
                    <strong>{signal.label}</strong>
                    <span>{signal.type.replaceAll("-", " ")} · {signal.sourceCount} sources</span>
                  </div>
                  <div className={`severity ${signal.severity}`}>{signal.severity}</div>
                </article>
              ))}
            </div>
          ) : (
            <p className="empty-note">No quality signals are open for this product in the seed model.</p>
          )}
        </div>
      </div>
    </section>
  );
}
