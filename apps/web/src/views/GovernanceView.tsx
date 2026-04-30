import { useEffect, useState } from "react";
import { StatusBadge } from "../components/StatusBadge";

interface GovernanceViewProps {
  apiBaseUrl: string;
}

export function GovernanceView({ apiBaseUrl }: GovernanceViewProps) {
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [entityTypeFilter, setEntityTypeFilter] = useState<"all" | "managed-config" | "connector">("all");
  const [limit, setLimit] = useState(50);
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);

  useEffect(() => {
    const loadEvents = async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ limit: limit.toString() });
        if (entityTypeFilter !== "all") {
          params.append("entityType", entityTypeFilter);
        }

        const res = await fetch(`${apiBaseUrl}/api/governance/audit-events?${params}`);
        if (res.ok) {
          const data = await res.json();
          setEvents(Array.isArray(data) ? data : data.items || []);
        }
      } catch (error) {
        console.error("Failed to load audit events:", error);
      }
      setLoading(false);
    };

    loadEvents();
  }, [entityTypeFilter, limit, apiBaseUrl]);

  return (
    <section className="governance-view">
      <h2>Governance Audit Log</h2>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px", marginBottom: "20px" }}>
        <div>
          <label htmlFor="entity-type-filter">Entity Type</label>
          <select
            id="entity-type-filter"
            value={entityTypeFilter}
            onChange={(e) => setEntityTypeFilter(e.target.value as "all" | "managed-config" | "connector")}
          >
            <option value="all">All</option>
            <option value="managed-config">Configs</option>
            <option value="connector">Connectors</option>
          </select>
        </div>
        <div>
          <label htmlFor="limit-select">Limit</label>
          <select
            id="limit-select"
            value={limit}
            onChange={(e) => setLimit(parseInt(e.target.value))}
          >
            <option value={20}>20</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </select>
        </div>
      </div>

      {loading && <p className="empty-note">Loading...</p>}

      {!loading && events.length > 0 && (
        <div className="artifact-table">
          {events.map((event) => (
            <div key={event.id}>
              <article
                className="audit-row artifact-row"
                onClick={() => setExpandedRowId(expandedRowId === event.id ? null : event.id)}
                style={{ cursor: "pointer" }}
              >
                <div>
                  <strong>{new Date(event.changedAt).toLocaleString()}</strong>
                  <span>{event.entityLabel}</span>
                  <span>{event.changedBy}</span>
                </div>
                <div className="artifact-meta">
                  <StatusBadge status={event.entityType} />
                  {event.changeNote && <span>{event.changeNote}</span>}
                </div>
              </article>

              {expandedRowId === event.id && (
                <div className="diff-block" style={{ padding: "12px", backgroundColor: "#f9fafb", borderLeft: "3px solid #176b87" }}>
                  <h4>Changes</h4>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
                    <div>
                      <strong>Previous Value</strong>
                      {event.previousValue ? (
                        <pre style={{ fontSize: "11px", overflow: "auto", maxHeight: "200px" }}>
                          {JSON.stringify(event.previousValue, null, 2)}
                        </pre>
                      ) : (
                        <p style={{ color: "#999" }}>N/A</p>
                      )}
                    </div>
                    <div>
                      <strong>New Value</strong>
                      <pre style={{ fontSize: "11px", overflow: "auto", maxHeight: "200px" }}>
                        {JSON.stringify(event.newValue, null, 2)}
                      </pre>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {!loading && events.length === 0 && <p className="empty-note">No audit events found.</p>}
    </section>
  );
}
