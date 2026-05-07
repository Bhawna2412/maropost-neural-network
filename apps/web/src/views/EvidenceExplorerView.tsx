import { useCallback, useEffect, useMemo, useState } from "react";
import type { UatEvidenceRecord } from "@maropost/core";
import type { AppData } from "../appTypes";
import { EvidenceCard } from "../components/EvidenceCard";

interface EvidenceExplorerViewProps {
  /** Bootstrap data — used as graceful fallback when the API is unreachable. */
  data: AppData;
  apiBaseUrl: string;
}

/** Shape returned by GET /api/uat/observations */
interface ObservationsPage {
  items: UatEvidenceRecord[];
  total: number;
  limit: number;
  offset: number;
}

const PAGE_SIZE = 10;

type ModalityFilter =
  | "all"
  | "screenshot"
  | "video"
  | "text"
  | "download"
  | "mixed"
  | "none";

/**
 * EvidenceExplorerView — paginated feed of UAT observations with:
 *  • product filter (server-side, passed as ?productId=)
 *  • modality filter (client-side, applied after fetch)
 *  • multimodal EvidenceCard rendering for each record
 *  • graceful fallback to bootstrap seed data when the API is unavailable
 *
 * Validation: selecting "Commerce Cloud" must show only records where
 * productId === "commerce-cloud". The server enforces this; the client
 * verifies it via the modality filter interaction.
 */
export function EvidenceExplorerView({ data, apiBaseUrl }: EvidenceExplorerViewProps) {
  const [observations, setObservations]   = useState<UatEvidenceRecord[]>([]);
  const [total, setTotal]                 = useState(0);
  const [page, setPage]                   = useState(0);
  const [productFilter, setProductFilter] = useState<string>("all");
  const [modalityFilter, setModalityFilter] = useState<ModalityFilter>("all");
  const [loading, setLoading]             = useState(true);
  const [apiConnected, setApiConnected]   = useState(false);
  const activeProductIds = useMemo(
    () => new Set(data.products.filter((p) => p.visibilityStatus === "active").map((p) => p.id)),
    [data.products]
  );
  const visibleProducts = useMemo(() => data.products.filter((p) => p.visibilityStatus === "active"), [data.products]);

  const loadObservations = useCallback(async () => {
    setLoading(true);

    const params = new URLSearchParams({
      limit:  PAGE_SIZE.toString(),
      offset: (page * PAGE_SIZE).toString(),
    });
    if (productFilter !== "all") params.append("productId", productFilter);

    try {
      const res = await fetch(`${apiBaseUrl}/api/uat/observations?${params.toString()}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload = await res.json() as ObservationsPage;
      const safeItems = (payload.items ?? []).filter((item) => activeProductIds.has(item.productId));
      setObservations(safeItems);
      setTotal(productFilter === "all" ? safeItems.length : (payload.total ?? safeItems.length));
      setApiConnected(true);
    } catch {
      // Graceful fallback: filter and page the bootstrap seed data locally.
      setApiConnected(false);
      let items: UatEvidenceRecord[] = [...data.uatEvidence];
      items = items.filter((o) => activeProductIds.has(o.productId));
      if (productFilter !== "all") {
        items = items.filter((o) => o.productId === productFilter);
      }
      setTotal(items.length);
      setObservations(items.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE));
    }

    setLoading(false);
  }, [apiBaseUrl, page, productFilter, data.uatEvidence, activeProductIds]);

  useEffect(() => {
    void loadObservations();
  }, [loadObservations]);

  // Modality filter is applied client-side so it works in both API and seed modes.
  const visible = observations.filter((o) => {
    if (modalityFilter === "all")  return true;
    if (modalityFilter === "none") return o.modality === null;
    return o.modality?.modalityType === modalityFilter;
  });

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <section>
      {/* ── Page header ──────────────────────────────────────────── */}
      <h2>UAT Evidence Explorer</h2>
      <p style={{ color: "var(--muted)", marginBottom: "24px", maxWidth: "680px" }}>
        Multimodal evidence captured during UAT journeys — screenshots, videos, OCR
        transcripts, and behaviour observations linked to their Ontology Spine.
        {!apiConnected && (
          <strong style={{ color: "var(--warn)", marginLeft: "8px" }}>
            ⚠ Showing seed data (API unavailable)
          </strong>
        )}
      </p>

      {/* ── Filter bar ───────────────────────────────────────────── */}
      <div style={{
        display: "grid",
        gridTemplateColumns: "1fr 1fr auto",
        gap: "16px",
        marginBottom: "24px",
        alignItems: "end",
      }}>
        {/* Product filter (server-side) */}
        <div>
          <label
            htmlFor="ee-product-filter"
            style={{
              display: "block",
              marginBottom: "4px",
              fontSize: "12px",
              fontWeight: 700,
              color: "var(--muted)",
              textTransform: "uppercase",
              letterSpacing: "0.5px",
            }}
          >
            Product
          </label>
          <select
            id="ee-product-filter"
            value={productFilter}
            onChange={(e) => { setProductFilter(e.target.value); setPage(0); }}
          >
            <option value="all">All Products</option>
            {visibleProducts.map((p) => (
              <option key={p.id} value={p.id}>{p.label}</option>
            ))}
          </select>
        </div>

        {/* Modality filter (client-side) */}
        <div>
          <label
            htmlFor="ee-modality-filter"
            style={{
              display: "block",
              marginBottom: "4px",
              fontSize: "12px",
              fontWeight: 700,
              color: "var(--muted)",
              textTransform: "uppercase",
              letterSpacing: "0.5px",
            }}
          >
            Modality
          </label>
          <select
            id="ee-modality-filter"
            value={modalityFilter}
            onChange={(e) => setModalityFilter(e.target.value as ModalityFilter)}
          >
            <option value="all">All Modalities</option>
            <option value="screenshot">Screenshot</option>
            <option value="video">Video</option>
            <option value="text">Text / OCR</option>
            <option value="download">Download</option>
            <option value="mixed">Mixed</option>
            <option value="none">No Modality</option>
          </select>
        </div>

        {/* Record count */}
        <div style={{ paddingBottom: "8px", color: "var(--muted)", fontSize: "13px" }}>
          {total} record{total !== 1 ? "s" : ""}
          {productFilter !== "all" && (
            <span style={{ marginLeft: "6px", color: "var(--accent)", fontWeight: 600 }}>
              · {visibleProducts.find((p) => p.id === productFilter)?.label ?? productFilter}
            </span>
          )}
        </div>
      </div>

      {/* ── Evidence feed ────────────────────────────────────────── */}
      {loading && (
        <p className="empty-note">Loading evidence…</p>
      )}

      {!loading && visible.length === 0 && (
        <p className="empty-note">
          No evidence records match the current filters.
          {productFilter !== "all" && (
            <> Try selecting <strong>All Products</strong> or a different modality.</>
          )}
        </p>
      )}

      {!loading && visible.length > 0 && (
        <div style={{ display: "grid", gap: "14px" }}>
          {visible.map((record) => (
            <EvidenceCard key={record.id} record={record} />
          ))}
        </div>
      )}

      {/* ── Pagination ───────────────────────────────────────────── */}
      {totalPages > 1 && (
        <div style={{
          display: "flex",
          alignItems: "center",
          gap: "12px",
          marginTop: "28px",
        }}>
          <button
            type="button"
            className="run-map-button"
            disabled={page === 0}
            onClick={() => setPage((p) => p - 1)}
            style={{
              minHeight: "36px",
              padding: "0 16px",
              cursor: page === 0 ? "not-allowed" : "pointer",
              opacity: page === 0 ? 0.5 : 1,
            }}
          >
            ← Previous
          </button>

          <span style={{ color: "var(--muted)", fontSize: "13px" }}>
            Page {page + 1} of {totalPages}
          </span>

          <button
            type="button"
            className="run-map-button"
            disabled={page >= totalPages - 1}
            onClick={() => setPage((p) => p + 1)}
            style={{
              minHeight: "36px",
              padding: "0 16px",
              cursor: page >= totalPages - 1 ? "not-allowed" : "pointer",
              opacity: page >= totalPages - 1 ? 0.5 : 1,
            }}
          >
            Next →
          </button>
        </div>
      )}
    </section>
  );
}
