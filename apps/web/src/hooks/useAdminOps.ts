import { useState, useEffect, useCallback } from "react";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface OperationsSnapshot {
  generatedAt?: string;
  storageMode?: string;
  totals?: Record<string, number>;
  connectorReadiness?: {
    healthy: number;
    warning: number;
    failed: number;
    notRun: number;
  };
  coverageReadiness?: Record<string, number>;
  pipelineReadiness?: Record<string, string>;
  reviewBacklog?: {
    artifacts: number;
    highSeveritySignals: number;
    openTruthConflicts: number;
    topReasons: string[];
  };
  /** Top-level alias some server versions expose directly */
  reviewBacklogCount?: number;
  activeCrawlRuns?: number;
  nextRecommendedActions?: string[];
}

export interface LatestRun {
  id: string;
  status: string;
  startedAt?: string;
  finishedAt?: string;
  discoveredCount?: number;
  storedCount?: number;
  error?: string;
}

export interface SourceHealthRecord {
  id: string;
  label: string;
  sourceFamily?: string;
  productId?: string;
  state?: string;
  enabled?: boolean;
  health?: string;
  lastRunAt?: string;
  lastStatus?: string;
  latestRun?: LatestRun;
  readiness?: {
    ingestion?: string;
    mapping?: string;
    chunking?: string;
    semantics?: string;
    embeddings?: string;
    gaps?: string;
  };
  warnings?: string[];
}

export interface GovernanceAuditEvent {
  id: string;
  entityType: "managed-config" | "connector";
  entityId: string;
  entityLabel: string;
  changedBy?: string;
  changeNote?: string;
  changedAt: string;
  previousValue?: Record<string, unknown> | null;
  newValue?: Record<string, unknown>;
}

export interface AdminOpsData {
  operationsSnapshot: OperationsSnapshot | null;
  sourceHealth: SourceHealthRecord[];
  auditEvents: GovernanceAuditEvent[];
  loading: boolean;
  error: string | null;
  lastRefreshedAt: Date | null;
  refresh: () => void;
}

// ── Derived helpers ───────────────────────────────────────────────────────────

/**
 * Collapses the snapshot's various backlog fields into a single count so the
 * view doesn't need to know which field name the server happens to use.
 */
export function resolveBacklogCount(snap: OperationsSnapshot | null): number {
  if (!snap) return 0;
  return (
    snap.reviewBacklogCount ??
    snap.reviewBacklog?.artifacts ??
    0
  );
}

/**
 * Returns the number of active crawl runs from wherever the snapshot exposes it.
 */
export function resolveActiveCrawlRuns(snap: OperationsSnapshot | null): number {
  if (!snap) return 0;
  return (
    snap.activeCrawlRuns ??
    snap.totals?.activeCrawlRuns ??
    0
  );
}

/**
 * Maps a SourceHealthRecord's raw state to a StatusBadge-compatible status
 * string together with a human-readable freshness label.
 */
export function deriveConnectorHealth(record: SourceHealthRecord): {
  status: string;
  label: "Fresh" | "Stale" | "Failed" | "Not Run";
} {
  if (!record.enabled) {
    return { status: "disabled", label: "Not Run" };
  }

  const h = (record.health ?? record.lastStatus ?? record.latestRun?.status ?? "").toLowerCase();

  if (["healthy", "success", "pass", "active"].includes(h)) {
    return { status: "healthy", label: "Fresh" };
  }
  if (["warning", "has-gaps", "partial", "needs-review", "changed"].includes(h)) {
    return { status: "warning", label: "Stale" };
  }
  if (["failed", "error", "rejected", "empty"].includes(h)) {
    return { status: "failed", label: "Failed" };
  }

  // No run recorded yet
  return { status: "not-run", label: "Not Run" };
}

// ── Hook ──────────────────────────────────────────────────────────────────────

/**
 * Fetches all three Admin Console data sources in parallel and caches the
 * results so that switching between the Operations, Source Health, and
 * Governance tabs is instantaneous.
 *
 * Call `refresh()` to re-fetch everything.
 */
export function useAdminOps(apiBaseUrl: string): AdminOpsData {
  const [operationsSnapshot, setOperationsSnapshot] = useState<OperationsSnapshot | null>(null);
  const [sourceHealth, setSourceHealth] = useState<SourceHealthRecord[]>([]);
  const [auditEvents, setAuditEvents] = useState<GovernanceAuditEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<Date | null>(null);

  // Incrementing this triggers a re-fetch without resetting cached data first,
  // so the UI keeps showing stale values while the fresh request is in-flight.
  const [refreshTick, setRefreshTick] = useState(0);

  const refresh = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const fetchAll = async () => {
      setLoading(true);
      setError(null);

      try {
        const [snapshotRes, healthRes, auditRes] = await Promise.all([
          fetch(`${apiBaseUrl}/api/operations/snapshot`),
          fetch(`${apiBaseUrl}/api/source-health`),
          fetch(`${apiBaseUrl}/api/governance/audit-events?limit=20`),
        ]);

        if (cancelled) return;

        if (snapshotRes.ok) {
          const json = await snapshotRes.json();
          if (!cancelled) setOperationsSnapshot(json);
        }

        if (healthRes.ok) {
          const json = await healthRes.json();
          if (!cancelled) setSourceHealth(Array.isArray(json) ? json : []);
        }

        if (auditRes.ok) {
          const json = await auditRes.json();
          if (!cancelled) setAuditEvents(Array.isArray(json) ? json : []);
        }

        if (!cancelled) setLastRefreshedAt(new Date());
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load admin data");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchAll();

    return () => {
      cancelled = true;
    };
  }, [apiBaseUrl, refreshTick]);

  return {
    operationsSnapshot,
    sourceHealth,
    auditEvents,
    loading,
    error,
    lastRefreshedAt,
    refresh,
  };
}
