/**
 * useManagedConfigs — single hook responsible for the entire managed-config
 * lifecycle on the client. Encapsulates:
 *
 *   - Loading the list of configurations from GET /api/configs
 *   - Loading the active product list from GET /api/products
 *   - Saving drafts via POST /api/configs/draft
 *   - Publishing via POST /api/configs/publish (requires changeNote)
 *   - Fetching post-publish audit verification entries
 *
 * Fallback behavior: if the API can't be reached, the hook falls back to the
 * seed data already present in `AppData` so the UI stays usable in offline /
 * dev modes. Save and publish operations always go to the API — they never
 * mutate seed data.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  GovernanceAuditEvent,
  ManagedConfigRecord,
  MaropostProduct,
} from "@maropost/core";
import type { AppData } from "../appTypes";

// ── Types ─────────────────────────────────────────────────────────────────────

export type ManagedConfigsLoadState = "loading" | "loaded" | "error";

export interface SaveDraftInput {
  id: string;
  area: ManagedConfigRecord["area"];
  label: string;
  version?: number;
  config: Record<string, unknown>;
  updatedBy?: string;
}

export interface PublishInput extends SaveDraftInput {
  /** Required by the Governance Audit Layer — backend rejects empty strings. */
  changeNote: string;
}

export interface UseManagedConfigsResult {
  // Data
  products: MaropostProduct[];
  configs: ManagedConfigRecord[];
  // Status
  loadState: ManagedConfigsLoadState;
  loadError: string | null;
  // Actions
  refresh: () => Promise<void>;
  saveDraft: (input: SaveDraftInput) => Promise<ManagedConfigRecord>;
  publish:   (input: PublishInput)   => Promise<ManagedConfigRecord>;
  fetchAuditEvents: (configId: string, limit?: number) => Promise<GovernanceAuditEvent[]>;
  /**
   * Fan-out helper: fetch audit events for several configs (one per HTTP call,
   * merged + sorted newest-first). Used by the "Recent Changes" sidebar to show
   * activity for an entire product, since the audit endpoint is scoped to a
   * single config id.
   */
  fetchAuditEventsForConfigs: (
    configIds: string[],
    perConfigLimit?: number
  ) => Promise<GovernanceAuditEvent[]>;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

async function readJsonOrItems<T>(response: Response): Promise<T[]> {
  const raw = await response.json() as T[] | { items: T[] };
  if (Array.isArray(raw)) return raw;
  if (raw && Array.isArray((raw as { items?: T[] }).items)) return (raw as { items: T[] }).items;
  return [];
}

async function readErrorMessage(response: Response): Promise<string> {
  try {
    const body = await response.json() as Record<string, unknown>;
    if (typeof body.error === "string") return body.error;
  } catch {
    // ignore — fall back to status code below
  }
  return `HTTP ${response.status}`;
}

function mergeSavedConfig(
  existing: ManagedConfigRecord[],
  saved: ManagedConfigRecord
): ManagedConfigRecord[] {
  const idx = existing.findIndex((c) => c.id === saved.id);
  if (idx >= 0) {
    const next = existing.slice();
    next[idx] = saved;
    return next;
  }
  return [saved, ...existing];
}

// ── Hook ──────────────────────────────────────────────────────────────────────

export function useManagedConfigs(apiBaseUrl: string, fallback: AppData): UseManagedConfigsResult {
  const [products,  setProducts]  = useState<MaropostProduct[]>([]);
  const [configs,   setConfigs]   = useState<ManagedConfigRecord[]>([]);
  const [loadState, setLoadState] = useState<ManagedConfigsLoadState>("loading");
  const [loadError, setLoadError] = useState<string | null>(null);

  // Cache the active products from the seed for fallback use.
  const seedActiveProducts = useMemo(
    () => fallback.products.filter((p) => p.visibilityStatus === "active"),
    [fallback.products]
  );

  // ── Refresh ────────────────────────────────────────────────────────────────

  const refresh = useCallback(async () => {
    setLoadState("loading");
    setLoadError(null);

    try {
      const [productsRes, configsRes] = await Promise.all([
        fetch(`${apiBaseUrl}/api/products`),
        fetch(`${apiBaseUrl}/api/configs`),
      ]);

      // Products — primary list; only show active ones in the picker.
      if (productsRes.ok) {
        const all = await readJsonOrItems<MaropostProduct>(productsRes);
        setProducts(all.filter((p) => p.visibilityStatus === "active"));
      } else {
        setProducts(seedActiveProducts);
      }

      // Configs
      if (configsRes.ok) {
        setConfigs(await readJsonOrItems<ManagedConfigRecord>(configsRes));
      } else {
        setConfigs(fallback.managedConfigs ?? []);
      }

      setLoadState("loaded");
    } catch {
      // API unreachable — fall back to seed data.
      setProducts(seedActiveProducts);
      setConfigs(fallback.managedConfigs ?? []);
      setLoadState("error");
      setLoadError("Could not reach the API — showing seed data. Save and Publish require the API to be running.");
    }
  }, [apiBaseUrl, seedActiveProducts, fallback.managedConfigs]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // ── Save as Draft ──────────────────────────────────────────────────────────

  const saveDraft = useCallback(async (input: SaveDraftInput): Promise<ManagedConfigRecord> => {
    const payload = {
      id:        input.id,
      area:      input.area,
      label:     input.label.trim(),
      version:   input.version ?? 1,
      config:    input.config,
      updatedBy: input.updatedBy ?? "admin",
    };
    const res = await fetch(`${apiBaseUrl}/api/configs/draft`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(await readErrorMessage(res));
    }
    const saved = await res.json() as ManagedConfigRecord;
    setConfigs((prev) => mergeSavedConfig(prev, saved));
    return saved;
  }, [apiBaseUrl]);

  // ── Publish ────────────────────────────────────────────────────────────────

  const publish = useCallback(async (input: PublishInput): Promise<ManagedConfigRecord> => {
    const note = input.changeNote.trim();
    if (note.length === 0) {
      // Mirror the backend's CHANGE_NOTE_REQUIRED guard so callers see the
      // failure synchronously without a network round-trip.
      throw new Error("A change note is required when publishing a configuration.");
    }
    const payload = {
      id:         input.id,
      area:       input.area,
      label:      input.label.trim(),
      version:    input.version ?? 1,
      config:     input.config,
      updatedBy:  input.updatedBy ?? "admin",
      changeNote: note,
    };
    const res = await fetch(`${apiBaseUrl}/api/configs/publish`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(await readErrorMessage(res));
    }
    const saved = await res.json() as ManagedConfigRecord;
    setConfigs((prev) => mergeSavedConfig(prev, saved));
    return saved;
  }, [apiBaseUrl]);

  // ── Audit verification ─────────────────────────────────────────────────────

  const fetchAuditEvents = useCallback(async (
    configId: string,
    limit = 5
  ): Promise<GovernanceAuditEvent[]> => {
    const res = await fetch(
      `${apiBaseUrl}/api/configs/${encodeURIComponent(configId)}/audit-events?limit=${limit}`
    );
    if (!res.ok) return [];
    return readJsonOrItems<GovernanceAuditEvent>(res);
  }, [apiBaseUrl]);

  const fetchAuditEventsForConfigs = useCallback(async (
    configIds: string[],
    perConfigLimit = 5
  ): Promise<GovernanceAuditEvent[]> => {
    if (configIds.length === 0) return [];
    const settled = await Promise.allSettled(
      configIds.map((id) => fetchAuditEvents(id, perConfigLimit))
    );
    const merged: GovernanceAuditEvent[] = [];
    for (const result of settled) {
      if (result.status === "fulfilled") merged.push(...result.value);
    }
    return merged.sort(
      (a, b) => new Date(b.changedAt).getTime() - new Date(a.changedAt).getTime()
    );
  }, [fetchAuditEvents]);

  return {
    products,
    configs,
    loadState,
    loadError,
    refresh,
    saveDraft,
    publish,
    fetchAuditEvents,
    fetchAuditEventsForConfigs,
  };
}
