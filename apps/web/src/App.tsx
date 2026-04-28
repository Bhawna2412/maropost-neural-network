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
  Settings2,
  ShieldCheck,
  Sparkles,
  TestTubeDiagonal
} from "lucide-react";
import { apiEndpointRegistry, galaxyRoot, managedConfigs, products, qualitySignals, uatEvidence } from "./data/knowledgeSeed";
import { ProductCard } from "./components/ProductCard";
import { MetricTile } from "./components/MetricTile";
import { Panel } from "./components/Panel";

const totalBranches = products.reduce((sum, product) => sum + product.branches.length, 0);
const totalModules = products.reduce((sum, product) => sum + product.modules.length, 0);
const totalEvidence = products.reduce(
  (sum, product) => sum + product.modules.reduce((moduleSum, module) => moduleSum + module.evidenceCount, 0),
  0
);
const totalSignals = products.reduce(
  (sum, product) => sum + product.modules.reduce((moduleSum, module) => moduleSum + module.openSignals, 0),
  0
);

export function App() {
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
            <span>Search product, module, feature, task, evidence</span>
          </div>
        </header>

        <section className="hero-band" id="overview">
          <div>
            <p className="eyebrow">Galaxy root</p>
            <h2>{galaxyRoot}</h2>
            <p>
              Core knowledge substrate for products, branches, modules, features, tasks, evidence, UAT observations,
              source relationships, and future stacked applications.
            </p>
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
          <MetricTile icon={Boxes} label="Products" value={products.length.toString()} detail="Seeded primary clouds" />
          <MetricTile icon={GitBranch} label="Branches" value={totalBranches.toString()} detail="Universal source branches" />
          <MetricTile icon={Database} label="Evidence" value={totalEvidence.toString()} detail="Module-level seed count" />
          <MetricTile icon={Activity} label="Signals" value={totalSignals.toString()} detail="Knowledge quality candidates" />
        </section>

        <section className="product-grid" aria-label="Products">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </section>

        <section className="two-column">
          <Panel id="evidence" title="UAT Evidence Core" icon={TestTubeDiagonal}>
            <div className="record-list">
              {uatEvidence.map((record) => (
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
              {qualitySignals.map((signal) => (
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

        <section className="two-column">
          <Panel id="admin" title="Admin-Managed Configuration" icon={Settings2}>
            <div className="config-grid">
              {managedConfigs.map((config) => (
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

          <Panel title="Vanilla API v2 Registry" icon={Braces}>
            <div className="endpoint-list">
              {apiEndpointRegistry.map((endpoint) => (
                <article className="endpoint-row" key={endpoint.id}>
                  <code>{endpoint.method}</code>
                  <span>{endpoint.path}</span>
                  <small>{endpoint.group}</small>
                </article>
              ))}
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
