import { useEffect, useState } from "react";
import { StatusBadge } from "../components/StatusBadge";
import type { AppData } from "../appTypes";

interface ConnectorsViewProps {
  data: AppData;
  apiBaseUrl: string;
}

export function ConnectorsView({ data, apiBaseUrl }: ConnectorsViewProps) {
  const [connectors, setConnectors] = useState(data.connectorConfigs);
  const [selectedConnectorId, setSelectedConnectorId] = useState<string | null>(null);
  const [runs, setRuns] = useState<any[]>([]);
  const [auditEvents, setAuditEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const loadData = async () => {
      try {
        const res = await fetch(`${apiBaseUrl}/api/ingestion/runs?limit=20`);
        if (res.ok) {
          const data = await res.json();
          setRuns(Array.isArray(data) ? data : data.items || []);
        }
      } catch (error) {
        console.error("Failed to load runs:", error);
      }
    };

    loadData();
  }, [apiBaseUrl]);

  useEffect(() => {
    const loadAuditEvents = async () => {
      if (!selectedConnectorId) return;

      setLoading(true);
      try {
        const res = await fetch(`${apiBaseUrl}/api/connectors/${selectedConnectorId}/audit-events`);
        if (res.ok) {
          const data = await res.json();
          setAuditEvents(Array.isArray(data) ? data : data.items || []);
        }
      } catch (error) {
        console.error("Failed to load audit events:", error);
      }
      setLoading(false);
    };

    loadAuditEvents();
  }, [selectedConnectorId, apiBaseUrl]);

  const selectedConnector = connectors.find((c) => c.id === selectedConnectorId);
  const selectedRuns = selectedConnectorId ? runs.filter((r) => r.connectorId === selectedConnectorId) : [];
  const latestRun = selectedRuns[0] ?? null;
  const canRetry = Boolean(selectedConnector?.enabled) && latestRun?.status === "failed";

  return (
    <section className="connectors-view">
      <div className="connector-grid">
        <div className="connector-list">
          <h2>Connectors</h2>
          {connectors.map((connector) => (
            <button
              key={connector.id}
              type="button"
              className={`connector-card ${selectedConnectorId === connector.id ? "selected" : ""}`}
              onClick={() => setSelectedConnectorId(connector.id)}
            >
              <div>
                <strong>{connector.label}</strong>
                <span>{connector.sourceFamily}</span>
                <small>{connector.baseUrl.slice(0, 40)}...</small>
              </div>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <StatusBadge status={connector.state} size="sm" />
                <StatusBadge status={connector.lastStatus} size="sm" />
              </div>
              {connector.lastRunAt && (
                <small style={{ color: "#999" }}>
                  Last run: {new Date(connector.lastRunAt).toLocaleDateString()}
                </small>
              )}
            </button>
          ))}
        </div>

        {selectedConnector && (
          <div className="connector-detail">
            <h2>{selectedConnector.label}</h2>

            <div style={{ marginBottom: "20px" }}>
              <h3>Details</h3>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                <div>
                  <small>Source Family</small>
                  <p>{selectedConnector.sourceFamily}</p>
                </div>
                <div>
                  <small>Auth Type</small>
                  <p>{selectedConnector.authType}</p>
                </div>
                <div>
                  <small>State</small>
                  <p>
                    <StatusBadge status={selectedConnector.state} />
                  </p>
                </div>
                <div>
                  <small>Enabled</small>
                  <p>{selectedConnector.enabled ? "Yes" : "No"}</p>
                </div>
              </div>
              <button
                type="button"
                className="run-map-button"
                disabled={!selectedConnector.enabled}
                onClick={() => {
                  fetch(`${apiBaseUrl}/api/ingestion/connectors/${selectedConnector.id}/pipeline`, {
                    method: "POST"
                  }).catch((e) => console.error("Pipeline failed:", e));
                }}
                style={{ marginTop: "12px" }}
              >
                Run Pipeline
              </button>
              <div style={{ display: "flex", gap: "8px", marginTop: "8px", flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="mini-action"
                  disabled={!canRetry}
                  onClick={() => {
                    fetch(`${apiBaseUrl}/api/ingestion/connectors/${selectedConnector.id}/pipeline`, {
                      method: "POST"
                    }).catch((e) => console.error("Retry failed:", e));
                  }}
                >
                  Retry failed run
                </button>
                <button
                  type="button"
                  className="mini-action"
                  disabled={!selectedConnector.enabled}
                  onClick={() => {
                    fetch(`${apiBaseUrl}/api/ingestion/trigger`, {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ connectorId: selectedConnector.id })
                    }).catch((e) => console.error("Queue trigger failed:", e));
                  }}
                >
                  Queue trigger
                </button>
              </div>
              <p style={{ marginTop: "8px", fontSize: "12px", color: "var(--muted)" }}>
                Retry is enabled only when the latest run failed. Queue trigger uses async mode when Redis is available,
                otherwise the API returns a scope/safety response.
              </p>
            </div>

            <div style={{ marginBottom: "20px" }}>
              <h3>Recent Runs</h3>
              <div className="artifact-table">
                {selectedRuns.length > 0 ? (
                  selectedRuns.map((run) => (
                    <article className="artifact-row" key={run.id}>
                      <div>
                        <strong>{new Date(run.startedAt).toLocaleString()}</strong>
                        <span>
                          {run.discoveredCount} discovered, {run.storedCount} stored
                        </span>
                        {run.error && <small style={{ color: "#ef4444" }}>Error: {run.error}</small>}
                      </div>
                      <div className="artifact-meta">
                        <StatusBadge status={run.status} />
                      </div>
                    </article>
                  ))
                ) : (
                  <p className="empty-note">No runs yet</p>
                )}
              </div>
            </div>

            <div>
              <h3>Audit History</h3>
              {loading && <p className="empty-note">Loading...</p>}
              <div className="record-list">
                {auditEvents.length > 0 ? (
                  auditEvents.map((event) => (
                    <article className="record-row" key={event.id}>
                      <div>
                        <strong>{event.changeNote || "Configuration change"}</strong>
                        <span>by {event.changedBy}</span>
                        <small>{new Date(event.changedAt).toLocaleString()}</small>
                      </div>
                    </article>
                  ))
                ) : (
                  <p className="empty-note">No audit events</p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
