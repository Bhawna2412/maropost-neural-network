import { useState, useEffect } from "react";
import { StatusBadge } from "../components/StatusBadge";
import type { AppData } from "../appTypes";

interface AdminConsoleViewProps {
  data: AppData;
  apiBaseUrl: string;
}

export function AdminConsoleView({ data, apiBaseUrl }: AdminConsoleViewProps) {
  const [adminTab, setAdminTab] = useState<"operations" | "review-queue" | "features-tasks" | "source-health">(
    "operations"
  );
  const [operationsData, setOperationsData] = useState<any>(null);
  const [reviewQueue, setReviewQueue] = useState<any[]>([]);
  const [features, setFeatures] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [sourceCoverage, setSourceCoverage] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const loadTabData = async () => {
      setLoading(true);
      try {
        if (adminTab === "operations") {
          const res = await fetch(`${apiBaseUrl}/api/operations/snapshot`);
          if (res.ok) {
            const data = await res.json();
            setOperationsData(data);
          }
        } else if (adminTab === "review-queue") {
          const res = await fetch(`${apiBaseUrl}/api/source-artifacts/review-queue?limit=20`);
          if (res.ok) {
            const data = await res.json();
            setReviewQueue(data.items || []);
          }
        } else if (adminTab === "features-tasks") {
          const [featRes, tasksRes] = await Promise.all([
            fetch(`${apiBaseUrl}/api/features?status=candidate&limit=30`),
            fetch(`${apiBaseUrl}/api/tasks?status=candidate&limit=30`)
          ]);
          if (featRes.ok) {
            const data = await featRes.json();
            setFeatures(data.items || []);
          }
          if (tasksRes.ok) {
            const data = await tasksRes.json();
            setTasks(data.items || []);
          }
        } else if (adminTab === "source-health") {
          const res = await fetch(`${apiBaseUrl}/api/source-coverage`);
          if (res.ok) {
            const data = await res.json();
            setSourceCoverage(Array.isArray(data) ? data : []);
          }
        }
      } catch (error) {
        console.error("Failed to load admin data:", error);
      }
      setLoading(false);
    };

    loadTabData();
  }, [adminTab, apiBaseUrl]);

  return (
    <section className="admin-console-view">
      <div className="view-tabs">
        <button
          type="button"
          className={`view-tab ${adminTab === "operations" ? "active" : ""}`}
          onClick={() => setAdminTab("operations")}
        >
          Operations
        </button>
        <button
          type="button"
          className={`view-tab ${adminTab === "review-queue" ? "active" : ""}`}
          onClick={() => setAdminTab("review-queue")}
        >
          Review Queue
        </button>
        <button
          type="button"
          className={`view-tab ${adminTab === "features-tasks" ? "active" : ""}`}
          onClick={() => setAdminTab("features-tasks")}
        >
          Features & Tasks
        </button>
        <button
          type="button"
          className={`view-tab ${adminTab === "source-health" ? "active" : ""}`}
          onClick={() => setAdminTab("source-health")}
        >
          Source Health
        </button>
      </div>

      <div className="view-content">
        {loading && <p className="empty-note">Loading...</p>}

        {!loading && adminTab === "operations" && operationsData && (
          <div>
            <h2>Operations Readiness</h2>
            <div className="ops-readiness-grid">
              {Object.entries(operationsData.pipelineReadiness || {}).map(([key, status]) => (
                <div className="readiness-card" key={key}>
                  <span className="readiness-label">{key.replace(/_/g, " ")}</span>
                  <StatusBadge status={String(status)} />
                </div>
              ))}
            </div>
            {operationsData.reviewBacklog && (
              <div>
                <h3>Review Backlog</h3>
                <p>
                  <strong>{operationsData.reviewBacklog.highSeveritySignals}</strong> high-severity signals
                </p>
              </div>
            )}
            {operationsData.nextRecommendedActions && (
              <div>
                <h3>Recommended Actions</h3>
                <ul>
                  {operationsData.nextRecommendedActions.map((action: string, i: number) => (
                    <li key={i}>{action}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {!loading && adminTab === "review-queue" && (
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
                      <span className={`mapping-pill ${item.mappingStatus}`}>{item.mappingStatus}</span>
                      {item.mappingConfidence !== null && (
                        <span>{Math.round(item.mappingConfidence * 100)}%</span>
                      )}
                    </div>
                    <div className="review-actions">
                      <button type="button" className="mini-action">
                        Map
                      </button>
                      <button type="button" className="mini-action">
                        Ignore
                      </button>
                    </div>
                  </article>
                ))
              ) : (
                <p className="empty-note">No items in review queue</p>
              )}
            </div>
          </div>
        )}

        {!loading && adminTab === "features-tasks" && (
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

        {!loading && adminTab === "source-health" && (
          <div>
            <h2>Source Coverage</h2>
            <div className="artifact-table">
              {sourceCoverage.length > 0 ? (
                sourceCoverage.map((cov) => (
                  <article className="artifact-row" key={`${cov.productId}-${cov.branchId}`}>
                    <div>
                      <strong>{cov.productLabel}</strong>
                      <span>{cov.branchLabel}</span>
                    </div>
                    <div className="artifact-meta">
                      <StatusBadge status={cov.coverageStatus} />
                      <span>{cov.artifactCount} artifacts</span>
                      <span>{cov.chunkCount} chunks</span>
                    </div>
                  </article>
                ))
              ) : (
                <p className="empty-note">No source coverage data</p>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
