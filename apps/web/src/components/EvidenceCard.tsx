import { Camera, Download, FileText, Video } from "lucide-react";
import type { UatEvidenceRecord } from "@maropost/core";
import { StatusBadge } from "./StatusBadge";

interface EvidenceCardProps {
  record: UatEvidenceRecord;
}

/**
 * Derive a 0–1 confidence score from the UAT result field.
 * Mirrors the scoring logic used when writing to evidence_records.confidence.
 */
function deriveConfidence(result: UatEvidenceRecord["result"]): number {
  switch (result) {
    case "pass":    return 0.88;
    case "changed": return 0.65;
    case "blocked": return 0.40;
    case "fail":    return 0.20;
    default:        return 0.55; // "unknown"
  }
}

interface ConfidenceStyle {
  color: string;
  background: string;
}

function confidenceStyle(score: number): ConfidenceStyle {
  if (score >= 0.75) return { color: "#2e604f", background: "#e5f5ef" };
  if (score >= 0.50) return { color: "#7b4a09", background: "#fff3d8" };
  return { color: "#8f1c35", background: "#ffe8ee" };
}

/** Renders the multimodal evidence block for a single UatEvidenceModality. */
function ModalityBlock({ modality }: { modality: UatEvidenceRecord["modality"] }) {
  if (!modality) {
    return (
      <div style={{
        padding: "10px 12px",
        background: "var(--surface-2)",
        border: "1px solid var(--line)",
        borderRadius: "6px",
        color: "var(--muted)",
        fontSize: "12px",
      }}>
        No modality captured yet — evidence will be enriched after UAT run.
      </div>
    );
  }

  return (
    <div style={{ display: "grid", gap: "8px" }}>
      {/* Screenshot thumbnail */}
      {modality.screenshotUrl && (
        <div style={{
          border: "1px solid var(--line)",
          borderRadius: "6px",
          overflow: "hidden",
          maxWidth: "320px",
        }}>
          <a href={modality.screenshotUrl} target="_blank" rel="noopener noreferrer">
            <img
              src={modality.screenshotUrl}
              alt="UAT screenshot evidence"
              style={{ width: "100%", display: "block", maxHeight: "180px", objectFit: "cover" }}
              onError={(e) => {
                const img = e.currentTarget;
                img.style.display = "none";
                const fallback = img.nextElementSibling as HTMLElement | null;
                if (fallback) fallback.style.display = "flex";
              }}
            />
            {/* Fallback shown when image URL is a placeholder / broken */}
            <div style={{
              display: "none",
              alignItems: "center",
              justifyContent: "center",
              height: "72px",
              background: "var(--surface-2)",
              color: "var(--muted)",
              gap: "8px",
              fontSize: "12px",
            }}>
              <Camera size={18} />
              <span>Screenshot preview unavailable</span>
            </div>
          </a>
          <div style={{
            display: "flex",
            alignItems: "center",
            gap: "6px",
            padding: "6px 10px",
            background: "var(--surface-2)",
            fontSize: "11px",
            color: "var(--muted)",
          }}>
            <Camera size={12} aria-hidden />
            <span>Screenshot</span>
            {modality.capturedByStep !== null && (
              <span>· step {modality.capturedByStep}</span>
            )}
          </div>
        </div>
      )}

      {/* Video play link */}
      {modality.videoUrl && (
        <a
          href={modality.videoUrl}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "8px",
            padding: "8px 14px",
            background: "var(--surface-2)",
            border: "1px solid var(--line)",
            borderRadius: "6px",
            color: "var(--accent)",
            fontSize: "13px",
            textDecoration: "none",
            width: "fit-content",
          }}
        >
          <Video size={16} aria-hidden />
          <span>View Video Evidence</span>
        </a>
      )}

      {/* OCR / transcript text snippet */}
      {modality.extractedText && (
        <div style={{
          padding: "10px 12px",
          background: "var(--surface-2)",
          border: "1px solid var(--line)",
          borderRadius: "6px",
        }}>
          <div style={{
            display: "flex",
            alignItems: "center",
            gap: "6px",
            marginBottom: "6px",
            color: "var(--muted)",
            fontSize: "11px",
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: "0.5px",
          }}>
            <FileText size={11} aria-hidden />
            <span>OCR / Transcript</span>
          </div>
          <p style={{ margin: 0, fontSize: "12px", color: "var(--text)", lineHeight: 1.6 }}>
            {modality.extractedText.length > 220
              ? `${modality.extractedText.slice(0, 220)}…`
              : modality.extractedText}
          </p>
        </div>
      )}

      {/* Download artefact reference */}
      {modality.downloadRef && (
        <div style={{
          display: "flex",
          alignItems: "center",
          gap: "8px",
          padding: "8px 12px",
          background: "var(--surface-2)",
          border: "1px solid var(--line)",
          borderRadius: "6px",
          fontSize: "13px",
          color: "var(--muted)",
        }}>
          <Download size={14} aria-hidden />
          <span>
            Artefact ref:{" "}
            <code style={{ fontSize: "11px", color: "var(--text)" }}>{modality.downloadRef}</code>
          </span>
        </div>
      )}
    </div>
  );
}

/**
 * EvidenceCard — renders a single UatEvidenceRecord with:
 *  • multimodal evidence block (screenshot / video / OCR / download)
 *  • ontology spine (product › module › feature › task)
 *  • color-coded confidence percentage badge
 *  • result + review-status badges and capture metadata
 */
export function EvidenceCard({ record }: EvidenceCardProps) {
  const confidence = deriveConfidence(record.result);
  const pct = Math.round(confidence * 100);
  const { color: cfColor, background: cfBg } = confidenceStyle(confidence);

  return (
    <article style={{
      background: "var(--surface)",
      border: "1px solid var(--line)",
      borderRadius: "8px",
      padding: "18px",
      display: "grid",
      gap: "14px",
      boxShadow: "0 4px 14px rgba(24,38,58,0.05)",
    }}>
      {/* ── Header ─────────────────────────────────────────────── */}
      <div style={{
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "space-between",
        gap: "12px",
      }}>
        <div>
          <strong style={{ fontSize: "15px" }}>{record.feature}</strong>
          <span style={{ color: "var(--muted)", marginLeft: "8px", fontSize: "13px" }}>
            → {record.task}
          </span>
        </div>

        {/* Confidence badge */}
        <span
          aria-label={`Confidence ${pct}%`}
          style={{
            display: "inline-block",
            padding: "3px 10px",
            borderRadius: "999px",
            fontSize: "12px",
            fontWeight: 700,
            color: cfColor,
            background: cfBg,
            whiteSpace: "nowrap",
            flexShrink: 0,
          }}
        >
          {pct}% confidence
        </span>
      </div>

      {/* ── Ontology Spine ─────────────────────────────────────── */}
      <div
        aria-label="Ontology spine"
        style={{
          display: "flex",
          alignItems: "center",
          gap: "6px",
          flexWrap: "wrap",
          fontSize: "12px",
          color: "var(--muted)",
          padding: "7px 10px",
          background: "var(--surface-2)",
          border: "1px solid var(--line)",
          borderRadius: "6px",
        }}
      >
        <span style={{ fontWeight: 700, color: "var(--accent)" }}>{record.productId}</span>
        <span>›</span>
        <span>{record.moduleId}</span>
        <span>›</span>
        <span style={{ color: "var(--text)" }}>{record.feature}</span>
        <span>›</span>
        <span style={{ color: "var(--text)" }}>{record.task}</span>
      </div>

      {/* ── Multimodal Evidence Block ───────────────────────────── */}
      <ModalityBlock modality={record.modality} />

      {/* ── Observed behaviour summary ─────────────────────────── */}
      <p style={{ margin: 0, color: "var(--muted)", fontSize: "13px", lineHeight: 1.6 }}>
        {record.observedBehavior}
      </p>

      {/* ── Footer metadata ────────────────────────────────────── */}
      <div style={{
        display: "flex",
        alignItems: "center",
        gap: "8px",
        flexWrap: "wrap",
        paddingTop: "10px",
        borderTop: "1px solid var(--line)",
      }}>
        <StatusBadge status={record.result} size="sm" />
        <StatusBadge status={record.reviewStatus} size="sm" />
        <StatusBadge status={record.freshness} size="sm" />
        <StatusBadge status={record.evidenceTier} size="sm" />
        <span style={{
          color: "var(--muted)",
          fontSize: "11px",
          marginLeft: "auto",
          whiteSpace: "nowrap",
        }}>
          {record.environment} · {record.role} · {record.uiPath} · {new Date(record.capturedAt).toLocaleDateString()}
        </span>
      </div>
    </article>
  );
}
