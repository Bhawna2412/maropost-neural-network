/**
 * ManagedConfigView — Draft/Publish workflow for Managed Configurations.
 *
 * Responsibilities:
 *   - Delegates all data loading + save/publish to useManagedConfigs.
 *   - Displays configs grouped by area with product-chip filtering.
 *   - Opens ConfigEditor for create / edit operations.
 *   - Forwards a simulated `currentRole` to ConfigEditor for the RBAC gate.
 *
 * No constants are hardcoded here — area metadata comes from
 * MANAGED_CONFIG_AREA_LABELS in appTypes.ts.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Clock,
  History,
  Package,
  Plus,
  RefreshCw,
  Settings2,
} from "lucide-react";
import type { GovernanceAuditEvent, ManagedConfigRecord } from "@maropost/core";
import { StatusBadge } from "../components/StatusBadge";
import { ConfigEditor } from "../components/ConfigEditor";
import { useManagedConfigs } from "../hooks/useManagedConfigs";
import {
  MANAGED_CONFIG_AREA_LABELS,
  type AppData,
  type SimulatedRole,
} from "../appTypes";

// ── Types ──────────────────────────────────────────────────────────────────────

interface ManagedConfigViewProps {
  data: AppData;
  apiBaseUrl: string;
  /**
   * Simulated session role — Defaults to "admin" so existing call sites that
   * don't yet pass a role behave the same as before. Real auth will replace
   * this once a session layer lands.
   */
  currentRole?: SimulatedRole;
}

const STATE_ORDER: ManagedConfigRecord["state"][] = ["published", "draft", "archived"];

// ── Helpers ────────────────────────────────────────────────────────────────────

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "short",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

/** Sort configs: published first, then draft, then archived; newest first within each. */
function sortConfigs(configs: ManagedConfigRecord[]): ManagedConfigRecord[] {
  return [...configs].sort((a, b) => {
    const stateOrder = STATE_ORDER.indexOf(a.state) - STATE_ORDER.indexOf(b.state);
    if (stateOrder !== 0) return stateOrder;
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });
}

// ── Component ──────────────────────────────────────────────────────────────────

export function ManagedConfigView({
  data,
  apiBaseUrl,
  currentRole = "admin",
}: ManagedConfigViewProps) {
  const {
    products,
    configs,
    loadState,
    loadError,
    refresh,
    saveDraft,
    publish,
    fetchAuditEvents,
  } = useManagedConfigs(apiBaseUrl, data);

  // ── Filters ────────────────────────────────────────────────────────────────

  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [areaFilter,        setAreaFilter]        = useState<string>("all");
  const [stateFilter,       setStateFilter]       = useState<"all" | ManagedConfigRecord["state"]>("all");

  // ── Editor (undefined = closed; null = creating; record = editing) ─────────

  const [editingConfig, setEditingConfig] =
    useState<ManagedConfigRecord | null | undefined>(undefined);

  // After a successful save, auto-close the modal so the user sees the
  // refreshed list. Wrap publish/saveDraft so the editor can stay decoupled.
  const handleSaveDraft = useCallback(
    async (input: Parameters<typeof saveDraft>[0]) => {
      const saved = await saveDraft(input);
      window.setTimeout(() => setEditingConfig(undefined), 1200);
      return saved;
    },
    [saveDraft]
  );

  const handlePublish = useCallback(
    async (input: Parameters<typeof publish>[0]) => {
      const saved = await publish(input);
      window.setTimeout(() => setEditingConfig(undefined), 1500);
      return saved;
    },
    [publish]
  );

  // ── Filtered + grouped configs ─────────────────────────────────────────────

  const filteredConfigs = useMemo(() => {
    return sortConfigs(
      configs.filter((c) => {
        if (stateFilter !== "all" && c.state !== stateFilter) return false;
        if (areaFilter  !== "all" && c.area  !== areaFilter)  return false;
        if (selectedProductId) {
          const cfgProduct = (c.config as Record<string, unknown>)?.productId;
          if (cfgProduct !== selectedProductId) return false;
        }
        return true;
      })
    );
  }, [configs, stateFilter, areaFilter, selectedProductId]);

  const groupedByArea = useMemo(() => {
    return filteredConfigs.reduce<Record<string, ManagedConfigRecord[]>>((acc, c) => {
      if (!acc[c.area]) acc[c.area] = [];
      acc[c.area].push(c);
      return acc;
    }, {});
  }, [filteredConfigs]);

  const activeProduct = selectedProductId
    ? products.find((p) => p.id === selectedProductId)
    : null;

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <section className="managed-config-view">

      {/* ── Page header ─────────────────────────────────────────────────────── */}
      <div className="mcv-page-header">
        <div className="mcv-page-header-text">
          <div className="mcv-page-header-icon">
            <Settings2 size={20} aria-hidden />
          </div>
          <div>
            <h2>Managed Configurations</h2>
            <p className="mcv-subtitle">
              Draft and publish product &amp; branch configuration.
              Every change is recorded in the Governance Audit Log.
            </p>
          </div>
        </div>
        <div className="mcv-page-header-actions">
          <span
            className="role-pill role-pill--header"
            title={`Simulated session role: ${currentRole}`}
          >
            role: <strong>{currentRole}</strong>
          </span>
          <button
            type="button"
            className="btn btn--secondary btn--icon"
            onClick={() => void refresh()}
            title="Refresh"
            aria-label="Refresh configurations"
          >
            <RefreshCw size={15} aria-hidden />
          </button>
          <button
            type="button"
            className="btn btn--publish"
            onClick={() => setEditingConfig(null)}
          >
            <Plus size={15} aria-hidden />
            New Configuration
          </button>
        </div>
      </div>

      {/* ── Error banner ────────────────────────────────────────────────────── */}
      {loadState === "error" && loadError && (
        <div className="inline-banner inline-banner--warn" role="alert">
          <AlertCircle size={15} aria-hidden />
          <span>{loadError}</span>
        </div>
      )}

      {/* ── Product selector ────────────────────────────────────────────────── */}
      <div className="product-selector-row" role="group" aria-label="Filter by product">
        <button
          type="button"
          className={`product-chip${!selectedProductId ? " product-chip--active" : ""}`}
          onClick={() => setSelectedProductId(null)}
        >
          All Products
        </button>
        {products.map((p) => (
          <button
            key={p.id}
            type="button"
            className={`product-chip${selectedProductId === p.id ? " product-chip--active" : ""}`}
            onClick={() => setSelectedProductId(selectedProductId === p.id ? null : p.id)}
          >
            <Package size={12} aria-hidden />
            {p.label}
          </button>
        ))}
      </div>

      {/* ── Filter bar ──────────────────────────────────────────────────────── */}
      <div className="config-filter-bar">
        <div className="config-filter-field">
          <label htmlFor="area-filter">Area</label>
          <select
            id="area-filter"
            value={areaFilter}
            onChange={(e) => setAreaFilter(e.target.value)}
          >
            <option value="all">All Areas</option>
            {Object.entries(MANAGED_CONFIG_AREA_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </div>

        <div className="config-filter-field">
          <label htmlFor="state-filter">State</label>
          <select
            id="state-filter"
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value as typeof stateFilter)}
          >
            <option value="all">All States</option>
            <option value="draft">Draft</option>
            <option value="published">Published</option>
            <option value="archived">Archived</option>
          </select>
        </div>

        <div className="config-filter-count">
          {loadState === "loading"
            ? "Loading…"
            : `${filteredConfigs.length} configuration${filteredConfigs.length !== 1 ? "s" : ""}${activeProduct ? ` for ${activeProduct.label}` : ""}`}
        </div>
      </div>

      {/* ── Config list ─────────────────────────────────────────────────────── */}

      {loadState === "loading" && (
        <p className="empty-note">Loading configurations…</p>
      )}

      {loadState !== "loading" && filteredConfigs.length === 0 && (
        <div className="mcv-empty-state">
          <Settings2 size={32} aria-hidden />
          <p>No configurations match the current filters.</p>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => setEditingConfig(null)}
          >
            <Plus size={14} aria-hidden />
            Create a configuration
          </button>
        </div>
      )}

      {loadState !== "loading" && filteredConfigs.length > 0 && (
        <div className="config-list">
          {Object.entries(groupedByArea).map(([areaKey, areaConfigs]) => (
            <div key={areaKey} className="config-area-group">
              <h4 className="area-group-header">
                {MANAGED_CONFIG_AREA_LABELS[areaKey as ManagedConfigRecord["area"]] ?? areaKey}
                <span className="area-group-count">{areaConfigs.length}</span>
              </h4>

              <div className="config-cards">
                {areaConfigs.map((c) => {
                  const cfgProductId = (c.config as Record<string, unknown>)?.productId as string | undefined;
                  const linkedProduct = cfgProductId
                    ? products.find((p) => p.id === cfgProductId)
                    : undefined;

                  return (
                    <article key={c.id} className="config-card">
                      <div className="config-card-body">
                        <div className="config-card-title-row">
                          <strong className="config-card-label">{c.label}</strong>
                          <StatusBadge
                            status={
                              c.state === "published" ? "healthy"
                              : c.state === "draft"     ? "warning"
                              : "not-configured"
                            }
                            size="sm"
                          />
                          <span className={`state-pill state-pill--${c.state}`}>{c.state}</span>
                        </div>

                        <div className="config-card-meta">
                          <span>v{c.version}</span>
                          <span className="meta-sep">·</span>
                          <span>{c.updatedBy}</span>
                          <span className="meta-sep">·</span>
                          <span>{formatDate(c.updatedAt)}</span>
                          {linkedProduct && (
                            <>
                              <span className="meta-sep">·</span>
                              <span className="config-product-tag">
                                <Package size={11} aria-hidden />
                                {linkedProduct.label}
                              </span>
                            </>
                          )}
                        </div>

                        {c.config && Object.keys(c.config).length > 0 && (
                          <details className="config-preview">
                            <summary>Preview JSON</summary>
                            <pre className="config-preview-json">
                              {JSON.stringify(c.config, null, 2)}
                            </pre>
                          </details>
                        )}
                      </div>

                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        onClick={() => setEditingConfig(c)}
                        aria-label={`Edit ${c.label}`}
                      >
                        Edit
                      </button>
                    </article>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── Config Editor modal ──────────────────────────────────────────────── */}
      {editingConfig !== undefined && (
        <ConfigEditor
          config={editingConfig}
          products={products}
          currentRole={currentRole}
          onSaveDraft={handleSaveDraft}
          onPublish={handlePublish}
          onFetchAuditEvents={fetchAuditEvents}
          onClose={() => setEditingConfig(undefined)}
        />
      )}
    </section>
  );
}
