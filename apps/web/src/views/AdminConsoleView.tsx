import { useState, useEffect } from "react";
import { StatusBadge } from "../components/StatusBadge";
import type { AppData } from "../appTypes";
import {
  useAdminOps,
  deriveConnectorHealth,
  resolveBacklogCount,
  resolveActiveCrawlRuns,
  type SourceHealthRecord,
} from "../hooks/useAdminOps";

// ── Types ─────────────────────────────────────────────────────────────────────

interface AdminConsoleViewProps {
  data: AppData;
  apiBaseUrl: string;
}

type AdminTab =
  | "operations"
  | "source-health"
  | "governance"
  | "review-queue"
  | "features-tasks";

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatTimestamp(iso: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "short",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

/**
 * Groups source-health records by product / sourceFamily so the grid can show
 * one row per product and an indicator per connector in that product.
 */
function groupByProduct(
  records: SourceHealthRecord[]
): { productKey: string; productLabel: string; connectors: SourceHealthRecord[] }[] {
  const map = new Map<
    string,
    { productKey: string; productLabel: string; connectors: SourceHealthRecord[] }
  >();

  for (const r of records) {
    const key = r.sourceFamily ?? r.productId ?? "Other";
    if (!map.has(key)) {
      map.set(key, { productKey: key, productLabel: key, connectors: [] });
    }
    map.get(key)!.connectors.push(r);
  }

  return Array.from(map.values());
}

// ── Sub-panels ────────────────────────────────────────────────────────────────

function OperationsPanel({
  operationsSnapshot,
}: {
  operationsSnapshot: ReturnType<typeof useAdminOps>["operationsSnapshot"];
}) {
  if (!operationsSnapshot) {
    return <p className="empty-note">No operations data available.</p>;
  }

  const backlog = resolveBacklogCount(operationsSnapshot);
  const crawlRuns = resolveActiveCrawlRuns(operationsSnapshot);

  return (
    <div>
      {/* Key metrics */}
      <div className="ops-metrics-row" style={{ display: "flex", gap: "24px", marginBottom: "24px" }}>
        <div className="ops-metric-card" style={{ flex: 1 }}>
          <span className="metric-label" style={{ display: "block", fontSize: "0.75rem", opacity: 0.7, marginBottom: "4px" }}>
            Review Backlog
          </span>
          <span className="metric-value" style={{ fontSize: "2rem", fontWeight: 700 }}>
            {backlog}
          </span>
          <span style={{ fontSize: "0.75rem", opacity: 0.6, marginLeft: "6px" }}>items</span>
        </div>
        <div className="ops-metric-card" style={{ flex: 1 }}>
          <span className="metric-label" style={{ display: "block", fontSize: "0.75rem", opacity: 0.7, marginBottom: "4px" }}>
            Active Crawl Runs
          </span>
          <span className="metric-value" style={{ fontSize: "2rem", fontWeight: 700 }}>
            {crawlRuns}
          </span>
          <span style={{ fontSize: "0.75rem", opacity: 0.6, marginLeft: "6px" }}>running</span>
        </div>
        {operationsSnapshot.reviewBacklog?.highSeveritySignals !== undefined && (
          <div className="ops-metric-card" style={{ flex: 1 }}>
            <span className="metric-label" style={{ display: "block", fontSize: "0.75rem", opacity: 0.7, marginBottom: "4px" }}>
              High-Severity Signals
            </span>
            <span className="metric-value" style={{ fontSize: "2rem", fontWeight: 700 }}>
              {operationsSnapshot.reviewBacklog.highSeveritySignals}
            </span>
          </div>
        )}
      </div>

      {/* Pipeline readiness */}
      {operationsSnapshot.pipelineReadiness && (
        <>
          <h3 style={{ marginBottom: "12px" }}>Pipeline Readiness</h3>
          <div className="ops-readiness-grid">
            {Object.entries(operationsSnapshot.pipelineReadiness).map(([key, status]) => (
              <div className="readiness-card" key={key}>
                <span className="readiness-label">{key.replace(/([A-Z])/g, " $1").replace(/_/g, " ").trim()}</span>
                <StatusBadge status={String(status)} size="sm" />
              </div>
            ))}
          </div>
        </>
      )}

      {/* Recommended actions */}
      {operationsSnapshot.nextRecommendedActions && operationsSnapshot.nextRecommendedActions.length > 0 && (
        <div style={{ marginTop: "24px" }}>
          <h3 style={{ marginBottom: "12px" }}>Recommended Actions</h3>
          <ul style={{ paddingLeft: "20px", lineHeight: "1.8" }}>
            {operationsSnapshot.nextRecommendedActions.map((action, i) => (
              <li key={i}>{action}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function SourceHealthPanel({ sourceHealth }: { sourceHealth: SourceHealthRecord[] }) {
  if (sourceHealth.length === 0) {
    return <p className="empty-note">No source health data available.</p>;
  }

  const productGroups = groupByProduct(sourceHealth);

  return (
    <div>
      <h2 style={{ marginBottom: "16px" }}>Source Health</h2>
      <div className="source-health-grid" style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
        {productGroups.map(({ productKey, productLabel, connectors }) => (
          <div key={productKey} className="product-health-group">
            <h3 style={{ marginBottom: "10px", textTransform: "capitalize" }}>{productLabel}</h3>
            <div
              className="connector-health-row"
              style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: "10px" }}
            >
              {connectors.map((conn) => {
                const { status, label } = deriveConnectorHealth(conn);
                const lastRun = conn.latestRun?.finishedAt ?? conn.lastRunAt;
                return (
                  <div
                    key={conn.id}
                    className="connector-health-card"
                    style={{
                      border: "1px solid var(--border, #e2e8f0)",
                      borderRadius: "8px",
                      padding: "12px 14px",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "8px" }}>
                      <span style={{ fontWeight: 600, fontSize: "0.875rem", lineHeight: "1.3" }}>{conn.label}</span>
                      <StatusBadge status={status} size="sm" />
                    </div>
                    <div style={{ marginTop: "6px", fontSize: "0.75rem", opacity: 0.65 }}>
                      <span
                        style={{
                          display: "inline-block",
                          padding: "2px 6px",
                          borderRadius: "4px",
                          background: label === "Fresh" ? "rgba(34,197,94,0.12)" : label === "Failed" ? "rgba(239,68,68,0.12)" : "rgba(234,179,8,0.12)",
                          color: label === "Fresh" ? "#15803d" : label === "Failed" ? "#dc2626" : "#a16207",
                          fontWeight: 600,
                          fontSize: "0.7rem",
                          marginRight: "6px",
                        }}
                      >
                        {label}
                      </span>
                      {lastRun && <span>Last run {formatTimestamp(lastRun)}</span>}
                    </div>
                    {conn.warnings && conn.warnings.length > 0 && (
                      <div style={{ marginTop: "6px", fontSize: "0.7rem", color: "#b45309" }}>
                        {conn.warnings[0]}
                        {conn.warnings.length > 1 && ` (+${conn.warnings.length - 1} more)`}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function GovernancePanel({
  auditEvents,
}: {
  auditEvents: ReturnType<typeof useAdminOps>["auditEvents"];
}) {
  if (auditEvents.length === 0) {
    return <p className="empty-note">No audit events found.</p>;
  }

  // Spec: show latest 10–20 events. Cap at 20 in case the API returns more.
  const visibleEvents = auditEvents.slice(0, 20);

  return (
    <div>
      <h2 style={{ marginBottom: "16px" }}>Governance Audit Log</h2>
      <p style={{ fontSize: "0.8rem", opacity: 0.6, marginBottom: "16px" }}>
        Showing the latest {visibleEvents.length} event{visibleEvents.length !== 1 ? "s" : ""}
      </p>
      <div className="artifact-table">
        {visibleEvents.map((evt) => (
          <article className="artifact-row" key={evt.id} style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
                <StatusBadge status={evt.entityType} size="sm" />
                <strong style={{ fontSize: "0.875rem" }}>{evt.entityLabel}</strong>
                <span style={{ fontSize: "0.7rem", opacity: 0.55, textTransform: "uppercase", letterSpacing: "0.04em" }}>
                  {evt.entityType}
                </span>
              </div>
              <time
                dateTime={evt.changedAt}
                style={{ fontSize: "0.75rem", opacity: 0.65, whiteSpace: "nowrap", flexShrink: 0 }}
              >
                {formatTimestamp(evt.changedAt)}
              </time>
            </div>
            {evt.changeNote && (
              <p style={{ fontSize: "0.78rem", opacity: 0.7, margin: 0 }}>{evt.changeNote}</p>
            )}
            <p style={{ fontSize: "0.72rem", opacity: 0.55, margin: 0 }}>
              by {evt.changedBy ?? "system"}
            </p>
          </article>
        ))}
      </div>
    </div>
  );
}

// ── Main View ─────────────────────────────────────────────────────────────────

export function AdminConsoleView({ data: _data, apiBaseUrl }: AdminConsoleViewProps) {
  const [adminTab, setAdminTab] = useState<AdminTab>("operations");

  // Live data from the three operational endpoints — all fetched in parallel so
  // switching between these tabs is instantaneous.
  const { operationsSnapshot, sourceHealth, auditEvents, loading, error, lastRefreshedAt, refresh } =
    useAdminOps(apiBaseUrl);

  // Review-queue and features/tasks still fetch per-tab (separate endpoints).
  const [reviewQueue, setReviewQueue] = useState<any[]>([]);
  const [features, setFeatures] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [tabLoading, setTabLoading] = useState(false);

  useEffect(() => {
    if (adminTab !== "review-queue" && adminTab !== "features-tasks") return;

    const loadTabData = async () => {
      setTabLoading(true);
      try {
        if (adminTab === "review-queue") {
          const res = await fetch(`${apiBaseUrl}/api/source-artifacts/review-queue?limit=20`);
          if (res.ok) {
            const json = await res.json();
            setReviewQueue(json.items || []);
          }
        } else if (adminTab === "features-tasks") {
          const [featRes, tasksRes] = await Promise.all([
            fetch(`${apiBaseUrl}/api/features?status=candidate&limit=30`),
            fetch(`${apiBaseUrl}/api/tasks?status=candidate&limit=30`),
          ]);
          if (featRes.ok) {
            const json = await featRes.json();
            setFeatures(json.items || []);
          }
          if (tasksRes.ok) {
            const json = await tasksRes.json();
            setTasks(json.items || []);
          }
        }
      } catch (err) {
        console.error("Failed to load tab data:", err);
      } finally {
        setTabLoading(false);
      }
    };

    loadTabData();
  }, [adminTab, apiBaseUrl]);

  // Determine if we're in a loading state for the current tab
  const showSpinner =
    (["operations", "source-health", "governance"] as AdminTab[]).includes(adminTab)
      ? loading
      : tabLoading;

  return (
    <section className="admin-console-view">
      {/* Tab bar + refresh control */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div className="view-tabs">
          {(
            [
              { key: "operations", label: "Operations" },
              { key: "source-health", label: "Source Health" },
              { key: "governance", label: "Governance" },
              { key: "review-queue", label: "Review Queue" },
              { key: "features-tasks", label: "Features & Tasks" },
            ] as { key: AdminTab; label: string }[]
          ).map(({ key, label }) => (
            <button
              key={key}
              type="button"
              className={`view-tab ${adminTab === key ? "active" : ""}`}
              onClick={() => setAdminTab(key)}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Manual refresh */}
        <div style={{ display: "flex", alignItems: "center", gap: "10px", flexShrink: 0 }}>
          {lastRefreshedAt && (
            <span style={{ fontSize: "0.72rem", opacity: 0.5 }}>
              Updated {formatTimestamp(lastRefreshedAt.toISOString())}
            </span>
          )}
          <button
            type="button"
            className="mini-action"
            onClick={refresh}
            disabled={loading}
            style={{ minWidth: "72px" }}
          >
            {loading ? "Refreshing…" : "↻ Refresh"}
          </button>
        </div>
      </div>

      {/* Error banner */}
      {error && (
        <div
          style={{
            margin: "12px 0",
            padding: "10px 14px",
            borderRadius: "6px",
            background: "rgba(239,68,68,0.08)",
            color: "#dc2626",
            fontSize: "0.85rem",
          }}
        >
          {error}
        </div>
      )}

      {/* Content area */}
      <div className="view-content">
        {showSpinner && <p className="empty-note">Loading…</p>}

        {/* ── Operations ── */}
        {!showSpinner && adminTab === "operations" && (
          <OperationsPanel operationsSnapshot={operationsSnapshot} />
        )}

        {/* ── Source Health ── */}
        {!showSpinner && adminTab === "source-health" && (
          <SourceHealthPanel sourceHealth={sourceHealth} />
        )}

        {/* ── Governance ── */}
        {!showSpinner && adminTab === "governance" && (
          <GovernancePanel auditEvents={auditEvents} />
        )}

        {/* ── Review Queue ── */}
        {!showSpinner && adminTab === "review-queue" && (
          <div>
            <h2>Review Queue</h2>
            <div className="artifact-table">
              {reviewQueue.length > 0 ? (
                reviewQueue.map((item) => (
                  <article className="artifact-row" key={item.id}>
                    <div>
                      <strong>{item.title}</strong>
                      <a href={item.sourceUrl} target="_blank" rel="noreferrer">
                        {item.sourceUrl}
                      </a>
                    </div>
                    <div className="artifact-meta">
                      <span>{item.productId || "unmapped"}</span>
                      <span>{item.moduleId || "unassigned"}</span>
                      <StatusBadge status={item.mappingStatus} size="sm" />
                      {item.mappingConfidence !== null && (
                        <span>{Math.round(item.mappingConfidence * 100)}%</span>
                      )}
                    </div>
                    <div className="review-actions">
                      <button type="button" className="mini-action">Map</button>
                      <button type="button" className="mini-action">Ignore</button>
                    </div>
                  </article>
                ))
              ) : (
                <p className="empty-note">No items in review queue</p>
              )}
            </div>
          </div>
        )}

        {/* ── Features & Tasks ── */}
        {!showSpinner && adminTab === "features-tasks" && (
          <div>
            <h2>Features & Tasks</h2>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px", marginTop: "16px" }}>
              <div>
                <h3>Features ({features.length})</h3>
                <div className="record-list">
                  {features.length > 0 ? (
                    features.map((feat) => (
                      <article className="record-row" key={feat.id}>
                        <div>
                          <strong>{feat.label}</strong>
                          <span>{feat.sourceCount} sources</span>
                        </div>
                        <div className="record-meta">
                          <StatusBadge status={feat.status} size="sm" />
                        </div>
                      </article>
                    ))
                  ) : (
                    <p className="empty-note">No candidate features</p>
                  )}
                </div>
              </div>
              <div>
                <h3>Tasks ({tasks.length})</h3>
                <div className="record-list">
                  {tasks.length > 0 ? (
                    tasks.map((task) => (
                      <article className="record-row" key={task.id}>
                        <div>
                          <strong>{task.label}</strong>
                          <span>{task.sourceCount} sources</span>
                        </div>
                        <div className="record-meta">
                          <StatusBadge status={task.status} size="sm" />
                        </div>
                      </article>
                    ))
                  ) : (
                    <p className="empty-note">No candidate tasks</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
