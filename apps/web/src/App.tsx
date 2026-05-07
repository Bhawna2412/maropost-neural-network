import {
  Activity,
  Boxes,
  Database,
  FileSearch,
  Microscope,
  Search,
  Settings2,
  ShieldCheck,
  Network,
  Sliders,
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
import { OverviewView } from "./views/OverviewView";
import { AdminConsoleView } from "./views/AdminConsoleView";
import { SearchView } from "./views/SearchView";
import { ConnectorsView } from "./views/ConnectorsView";
import { GapAnalysisView } from "./views/GapAnalysisView";
import { GovernanceView } from "./views/GovernanceView";
import { ManagedConfigView } from "./views/ManagedConfigView";
import { EvidenceExplorerView } from "./views/EvidenceExplorerView";
import type {
  MaropostProduct,
  ProductId,
  SearchResultRecord,
  SourceArtifactRecord
} from "@maropost/core";
import type { AppData } from "./appTypes";

type AppView = "overview" | "admin" | "search" | "connectors" | "gap-analysis" | "governance" | "configs" | "evidence";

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
  const [activeView, setActiveView] = useState<AppView>("overview");
  const [selectedProductId, setSelectedProductId] = useState<ProductId>("retail-express");
  const [apiStatus, setApiStatus] = useState<"loading" | "connected" | "fallback">("loading");
  const [mappingStatus, setMappingStatus] = useState<"idle" | "running" | "done" | "failed">("idle");
  const [chunkingStatus, setChunkingStatus] = useState<"idle" | "running" | "done" | "failed">("idle");
  const [linkGraphStatus, setLinkGraphStatus] = useState<"idle" | "running" | "done" | "failed">("idle");
  const [pipelineStatus, setPipelineStatus] = useState<Record<string, "idle" | "running" | "done" | "failed">>({});
  const [reviewArtifacts, setReviewArtifacts] = useState<SourceArtifactRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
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
          return fetch(`${apiBaseUrl}/api/source-artifacts/review-queue?limit=12`, {
            signal: controller.signal
          });
        })
        .then((response) => {
          if (!response.ok) {
            throw new Error(`Review queue returned ${response.status}`);
          }
          return response.json() as Promise<SourceArtifactRecord[] | { items?: SourceArtifactRecord[] }>;
        })
        .then((payload) => {
          setReviewArtifacts(Array.isArray(payload) ? payload : payload.items ?? []);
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

  const navigateToSearch = (query: string = "") => {
    if (query.trim().length > 0) {
      setSearchQuery(query);
    }
    setActiveView("search");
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
          <button
            type="button"
            className={`nav-item ${activeView === "overview" ? "active" : ""}`}
            onClick={() => setActiveView("overview")}
          >
            <Boxes size={18} aria-hidden />
            <span>Overview</span>
          </button>
          <button
            type="button"
            className={`nav-item ${activeView === "search" ? "active" : ""}`}
            onClick={() => setActiveView("search")}
          >
            <Search size={18} aria-hidden />
            <span>Search & Answer</span>
          </button>
          <button
            type="button"
            className={`nav-item ${activeView === "admin" ? "active" : ""}`}
            onClick={() => setActiveView("admin")}
          >
            <Settings2 size={18} aria-hidden />
            <span>Admin Console</span>
          </button>
          <button
            type="button"
            className={`nav-item ${activeView === "connectors" ? "active" : ""}`}
            onClick={() => setActiveView("connectors")}
          >
            <Database size={18} aria-hidden />
            <span>Connectors</span>
          </button>
          <button
            type="button"
            className={`nav-item ${activeView === "gap-analysis" ? "active" : ""}`}
            onClick={() => setActiveView("gap-analysis")}
          >
            <Activity size={18} aria-hidden />
            <span>Gap Analysis</span>
          </button>
          <button
            type="button"
            className={`nav-item ${activeView === "governance" ? "active" : ""}`}
            onClick={() => setActiveView("governance")}
          >
            <ShieldCheck size={18} aria-hidden />
            <span>Governance</span>
          </button>
          <button
            type="button"
            className={`nav-item ${activeView === "configs" ? "active" : ""}`}
            onClick={() => setActiveView("configs")}
          >
            <Sliders size={18} aria-hidden />
            <span>Config Manager</span>
          </button>
          <button
            type="button"
            className={`nav-item ${activeView === "evidence" ? "active" : ""}`}
            onClick={() => setActiveView("evidence")}
          >
            <Microscope size={18} aria-hidden />
            <span>Evidence Explorer</span>
          </button>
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
                  navigateToSearch(searchQuery);
                }
              }}
              placeholder="Search product, module, feature, task, evidence"
              aria-label="Search knowledge chunks"
            />
            <button type="button" onClick={() => navigateToSearch(searchQuery)}>
              Search
            </button>
          </div>
        </header>

        {activeView === "overview" && (
          <OverviewView
            data={data}
            apiBaseUrl={apiBaseUrl}
            apiStatus={apiStatus}
            mappingStatus={mappingStatus}
            chunkingStatus={chunkingStatus}
            linkGraphStatus={linkGraphStatus}
            pipelineStatus={pipelineStatus}
            reviewArtifacts={reviewArtifacts}
            onRunMapping={runArtifactMapping}
            onRunChunking={runChunking}
            onRunLinkGraph={runLinkGraphBuild}
            onRunPipeline={runConnectorPipeline}
            onNavigateToSearch={navigateToSearch}
          />
        )}

        {activeView === "admin" && (
          <AdminConsoleView
            data={data}
            apiBaseUrl={apiBaseUrl}
          />
        )}

        {activeView === "search" && (
          <SearchView
            data={data}
            apiBaseUrl={apiBaseUrl}
            initialQuery={searchQuery}
          />
        )}

        {activeView === "connectors" && (
          <ConnectorsView
            data={data}
            apiBaseUrl={apiBaseUrl}
          />
        )}

        {activeView === "gap-analysis" && (
          <GapAnalysisView
            data={data}
            apiBaseUrl={apiBaseUrl}
          />
        )}

        {activeView === "governance" && (
          <GovernanceView
            apiBaseUrl={apiBaseUrl}
          />
        )}

        {activeView === "configs" && (
          <ManagedConfigView
            data={data}
            apiBaseUrl={apiBaseUrl}
          />
        )}

        {activeView === "evidence" && (
          <EvidenceExplorerView
            data={data}
            apiBaseUrl={apiBaseUrl}
          />
        )}
      </section>
    </main>
  );
}
