import { useEffect, useState } from "react";
import { StatusBadge } from "../components/StatusBadge";
import type { AppData } from "../appTypes";

interface GapAnalysisViewProps {
  data: AppData;
  apiBaseUrl: string;
}

type SignalType =
  | "stale-evidence-candidate"
  | "missing-coverage-candidate"
  | "weak-evidence"
  | "unmapped-content"
  | "broken-relationship"
  | "low-confidence-answer";

export function GapAnalysisView({ data, apiBaseUrl }: GapAnalysisViewProps) {
  const [signals, setSignals] = useState(data.qualitySignals);
  const [runStatus, setRunStatus] = useState<"idle" | "running" | "done" | "failed">("idle");
  const [filterType, setFilterType] = useState<string>("all");
  const [filterSeverity, setFilterSeverity] = useState<string>("all");
  const [lastRun, setLastRun] = useState<any>(null);

  const signalTypes: SignalType[] = [
    "stale-evidence-candidate",
    "missing-coverage-candidate",
    "weak-evidence",
    "unmapped-content",
    "broken-relationship",
    "low-confidence-answer"
  ];

  const runGapAnalysis = async () => {
    setRunStatus("running");
    try {
      const res = await fetch(`${apiBaseUrl}/api/gap-analysis/run`, { method: "POST" });
      if (res.ok) {
        const result = await res.json();
        setLastRun(result);
        // Reload signals
        const sigRes = await fetch(`${apiBaseUrl}/api/quality-signals`);
        if (sigRes.ok) {
          const sigData = await sigRes.json();
          setSignals(Array.isArray(sigData) ? sigData : sigData.items || []);
        }
        setRunStatus("done");
      } else {
        setRunStatus("failed");
      }
    } catch (error) {
      console.error("Gap analysis failed:", error);
      setRunStatus("failed");
    }
  };

  const filteredSignals = signals.filter((signal) => {
    if (filterType !== "all" && signal.type !== filterType) return false;
    if (filterSeverity !== "all" && signal.severity !== filterSeverity) return false;
    return true;
  });

  const groupedByType = signalTypes.reduce(
    (acc, type) => {
      acc[type] = filteredSignals.filter((s) => s.type === type);
      return acc;
    },
    {} as Record<SignalType, any[]>
  );

  return (
    <section className="gap-analysis-view">
      <div style={{ marginBottom: "20px" }}>
        <h2>Gap Analysis</h2>
        <p className="empty-note" style={{ marginBottom: "10px" }}>
          Core signal feed only: stale evidence, missing coverage, weak mappings, and low-confidence retrieval indicators.
          Advanced gap scoring and remediation workflows remain stacked-app responsibilities.
        </p>
        <button
          type="button"
          className="run-map-button"
          onClick={runGapAnalysis}
          disabled={runStatus === "running"}
        >
          {runStatus === "running" ? "Running..." : "Run Gap Analysis"}
        </button>

        {lastRun && (
          <div style={{ marginTop: "12px", padding: "12px", backgroundColor: "#f0f9ff", borderRadius: "6px" }}>
            <strong>{lastRun.generatedSignals} signals generated</strong>
            <div style={{ fontSize: "12px", marginTop: "8px" }}>
              {Object.entries(lastRun.byType || {}).map(([type, count]: [string, any]) => (
                <div key={type}>
                  {type}: {count}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px", marginBottom: "20px" }}>
        <div>
          <label htmlFor="filter-type">Signal Type</label>
          <select
            id="filter-type"
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
          >
            <option value="all">All Types</option>
            {signalTypes.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="filter-severity">Severity</label>
          <select
            id="filter-severity"
            value={filterSeverity}
            onChange={(e) => setFilterSeverity(e.target.value)}
          >
            <option value="all">All Severities</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </div>
      </div>

      <div className="signal-cards-grid">
        {Object.entries(groupedByType).map(([type, typeSignals]) => {
          if (typeSignals.length === 0) return null;

          return (
            <div key={type}>
              <h3>{type}</h3>
              <div className="record-list">
                {typeSignals.map((signal) => (
                  <article className="signal-card record-row" key={signal.id}>
                    <div>
                      <strong>{signal.label}</strong>
                      <span>
                        {signal.productId} · {signal.moduleId || "module-level"}
                      </span>
                      <span>{signal.sourceCount} sources</span>
                    </div>
                    <div className="record-meta">
                      <StatusBadge status={signal.severity} />
                    </div>
                  </article>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {filteredSignals.length === 0 && (
        <p className="empty-note">No signals match the current filters.</p>
      )}
    </section>
  );
}
