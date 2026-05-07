/**
 * ConfigEditor — Modal panel for creating and editing ManagedConfigRecords.
 *
 * Supports:
 *   - Inline JSON editor with live parse validation
 *   - Live slug validation (e.g. blocks "/categories/neto")
 *   - "Save as Draft" → POST /api/configs/draft
 *   - "Publish"       → inline Change-Note form → POST /api/configs/publish
 *   - RBAC placeholder: Publish is disabled unless the simulated session role
 *     is "admin" or "technical_writer"
 *   - Post-publish audit verification fetched from /api/configs/:id/audit-events
 *
 * Side effects (network) are delegated to the parent's `onSaveDraft` /
 * `onPublish` functions — this component is purely presentational + form-state.
 */
import { useCallback, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle,
  Clock,
  Lock,
  Save,
  Send,
  X,
} from "lucide-react";
import type {
  GovernanceAuditEvent,
  ManagedConfigRecord,
  MaropostProduct,
} from "@maropost/core";
import {
  MANAGED_CONFIG_AREAS,
  canPublishConfig,
  validateSlug,
  type SimulatedRole,
} from "../appTypes";

// ── Types ──────────────────────────────────────────────────────────────────────

export interface ConfigEditorProps {
  /** null = creating a new config */
  config: ManagedConfigRecord | null;
  products: MaropostProduct[];
  /** Simulated session role — controls Publish gating (RBAC placeholder). */
  currentRole: SimulatedRole;
  onSaveDraft: (input: SaveDraftRequest) => Promise<ManagedConfigRecord>;
  onPublish:   (input: PublishRequest)   => Promise<ManagedConfigRecord>;
  onFetchAuditEvents?: (configId: string) => Promise<GovernanceAuditEvent[]>;
  onClose: () => void;
}

export interface SaveDraftRequest {
  id: string;
  area: ManagedConfigRecord["area"];
  label: string;
  version: number;
  config: Record<string, unknown>;
  updatedBy: string;
}

export interface PublishRequest extends SaveDraftRequest {
  changeNote: string;
}

type EditorStatus =
  | "idle"
  | "saving-draft"
  | "publishing"
  | "saved-draft"
  | "published"
  | "error";

// ── Helpers ────────────────────────────────────────────────────────────────────

function generateId(label: string, area: string): string {
  const slug = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  return `${area}-${slug || "config"}-${Date.now().toString(36)}`;
}

function tryParseJson(
  text: string
): { ok: true; value: Record<string, unknown> } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(text);
    if (typeof parsed !== "object" || Array.isArray(parsed) || parsed === null) {
      return { ok: false, error: "Must be a JSON object (not an array or null)" };
    }
    return { ok: true, value: parsed as Record<string, unknown> };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

/**
 * Walks the parsed config object looking for keys named `slug` (or
 * `productSlug`, `branchSlug`, etc.) and returns the first invalid one. This
 * lets us surface slug errors even when the user is editing JSON directly.
 */
function findInvalidSlug(
  obj: Record<string, unknown>,
  path: string[] = []
): { path: string; value: string; error: string } | null {
  for (const [key, value] of Object.entries(obj)) {
    const here = [...path, key];
    if (typeof value === "string" && /slug/i.test(key)) {
      const result = validateSlug(value);
      if (!result.ok) {
        return { path: here.join("."), value, error: result.error ?? "Invalid slug" };
      }
    } else if (value && typeof value === "object" && !Array.isArray(value)) {
      const nested = findInvalidSlug(value as Record<string, unknown>, here);
      if (nested) return nested;
    }
  }
  return null;
}

// ── Component ──────────────────────────────────────────────────────────────────

export function ConfigEditor({
  config,
  products,
  currentRole,
  onSaveDraft,
  onPublish,
  onFetchAuditEvents,
  onClose,
}: ConfigEditorProps) {
  const isNew = config === null;
  const userCanPublish = canPublishConfig(currentRole);

  // ── Form state ──────────────────────────────────────────────────────────────

  const [label, setLabel] = useState(config?.label ?? "");
  const [area,  setArea]  = useState<ManagedConfigRecord["area"]>(config?.area ?? "product-data");
  const [configJson, setConfigJson] = useState(
    config?.config && Object.keys(config.config).length > 0
      ? JSON.stringify(config.config, null, 2)
      : "{\n\n}"
  );
  const [jsonError,    setJsonError]    = useState<string | null>(null);
  const [slugWarning,  setSlugWarning]  = useState<string | null>(null);
  const [status,       setStatus]       = useState<EditorStatus>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [savedConfig,  setSavedConfig]  = useState<ManagedConfigRecord | null>(null);

  // Publish confirmation flow
  const [showPublishDialog, setShowPublishDialog] = useState(false);
  const [changeNote,        setChangeNote]        = useState("");
  const [changeNoteError,   setChangeNoteError]   = useState<string | null>(null);

  // Post-publish audit verification
  const [auditEvents,  setAuditEvents]  = useState<GovernanceAuditEvent[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);

  // ── Live JSON + slug validation ─────────────────────────────────────────────

  const handleJsonChange = useCallback((text: string) => {
    setConfigJson(text);

    if (text.trim().length === 0) {
      setJsonError(null);
      setSlugWarning(null);
      return;
    }

    const parsed = tryParseJson(text);
    if (!parsed.ok) {
      setJsonError(parsed.error);
      setSlugWarning(null);
      return;
    }
    setJsonError(null);

    const badSlug = findInvalidSlug(parsed.value);
    setSlugWarning(
      badSlug
        ? `Invalid slug at "${badSlug.path}" → "${badSlug.value}": ${badSlug.error}`
        : null
    );
  }, []);

  // ── Whole-form validation ──────────────────────────────────────────────────

  const validate = useCallback((): boolean => {
    if (!label.trim()) {
      setErrorMessage("Label is required.");
      return false;
    }
    const parsed = tryParseJson(configJson);
    if (!parsed.ok) {
      setJsonError(parsed.error);
      setErrorMessage("Fix the JSON errors before saving.");
      return false;
    }
    const badSlug = findInvalidSlug(parsed.value);
    if (badSlug) {
      setSlugWarning(
        `Invalid slug at "${badSlug.path}" → "${badSlug.value}": ${badSlug.error}`
      );
      setErrorMessage(`Slug validation failed at "${badSlug.path}".`);
      return false;
    }
    setErrorMessage(null);
    return true;
  }, [label, configJson]);

  // ── Build payload ──────────────────────────────────────────────────────────

  const buildPayload = useCallback((): SaveDraftRequest | null => {
    const parsed = tryParseJson(configJson);
    if (!parsed.ok) return null;
    return {
      id:         config?.id ?? generateId(label.trim(), area),
      area,
      label:      label.trim(),
      version:    config?.version ?? 1,
      config:     parsed.value,
      updatedBy:  currentRole, // simulated identity from RBAC placeholder
    };
  }, [config, label, area, configJson, currentRole]);

  // ── Save as Draft ──────────────────────────────────────────────────────────

  const saveDraft = useCallback(async () => {
    if (!validate()) return;
    const payload = buildPayload();
    if (!payload) return;

    setStatus("saving-draft");
    setErrorMessage(null);

    try {
      const saved = await onSaveDraft(payload);
      setSavedConfig(saved);
      setStatus("saved-draft");
    } catch (err) {
      setStatus("error");
      setErrorMessage((err as Error).message);
    }
  }, [validate, buildPayload, onSaveDraft]);

  // ── Open publish dialog ────────────────────────────────────────────────────

  const openPublishDialog = useCallback(() => {
    if (!userCanPublish) {
      setErrorMessage(
        `Your role ("${currentRole}") does not have permission to publish managed configurations.`
      );
      return;
    }
    if (!validate()) return;
    setChangeNote("");
    setChangeNoteError(null);
    setShowPublishDialog(true);
  }, [validate, userCanPublish, currentRole]);

  // ── Confirm publish ────────────────────────────────────────────────────────

  const confirmPublish = useCallback(async () => {
    if (!changeNote.trim()) {
      setChangeNoteError("A change note is required before publishing.");
      return;
    }
    const payload = buildPayload();
    if (!payload) return;

    setShowPublishDialog(false);
    setStatus("publishing");
    setErrorMessage(null);

    try {
      const saved = await onPublish({ ...payload, changeNote: changeNote.trim() });
      setSavedConfig(saved);
      setStatus("published");

      // Best-effort audit verification — non-blocking.
      if (onFetchAuditEvents) {
        setAuditLoading(true);
        try {
          const events = await onFetchAuditEvents(saved.id);
          setAuditEvents(events);
        } catch {
          /* audit panel just stays hidden */
        } finally {
          setAuditLoading(false);
        }
      }
    } catch (err) {
      setStatus("error");
      setErrorMessage((err as Error).message);
    }
  }, [changeNote, buildPayload, onPublish, onFetchAuditEvents]);

  // ── Derived state ──────────────────────────────────────────────────────────

  const isBusy     = status === "saving-draft" || status === "publishing";
  const hasSuccess = status === "saved-draft" || status === "published";
  const blockSave  = isBusy || !!jsonError;

  const publishTooltip = useMemo(() => {
    if (!userCanPublish) {
      return `Publishing requires the "admin" or "technical_writer" role (you are signed in as "${currentRole}").`;
    }
    if (slugWarning) return "Resolve the slug warning before publishing.";
    if (jsonError)   return "Resolve the JSON error before publishing.";
    return undefined;
  }, [userCanPublish, currentRole, slugWarning, jsonError]);

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div
      className="config-editor-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={isNew ? "New Configuration" : `Edit: ${config.label}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="config-editor-panel">
        {/* Header */}
        <header className="config-editor-header">
          <div>
            <h3>{isNew ? "New Configuration" : `Edit: ${config.label}`}</h3>
            {!isNew && (
              <span className={`state-pill state-pill--${config.state}`}>
                {config.state}
              </span>
            )}
            <span className="role-pill" title={`Simulated role: ${currentRole}`}>
              <Lock size={11} aria-hidden /> {currentRole}
            </span>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close editor"
          >
            <X size={18} />
          </button>
        </header>

        {/* Body */}
        <div className="config-editor-body">

          {/* Label */}
          <div className="field-group">
            <label htmlFor="cfg-label">
              Label <span className="required-star">*</span>
            </label>
            <input
              id="cfg-label"
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Commerce Cloud – Product Data"
              disabled={isBusy}
            />
          </div>

          {/* Area — derived from MANAGED_CONFIG_AREAS (no hardcoding) */}
          <div className="field-group">
            <label htmlFor="cfg-area">
              Area <span className="required-star">*</span>
            </label>
            <select
              id="cfg-area"
              value={area}
              onChange={(e) => setArea(e.target.value as ManagedConfigRecord["area"])}
              disabled={isBusy}
            >
              {MANAGED_CONFIG_AREAS.map((a) => (
                <option key={a.value} value={a.value}>{a.label}</option>
              ))}
            </select>
          </div>

          {/* Quick-fill from product */}
          {products.length > 0 && (
            <div className="field-group">
              <label>Quick-fill from product</label>
              <div className="quick-fill-chips">
                {products.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="quick-fill-chip"
                    disabled={isBusy}
                    onClick={() => {
                      const current = tryParseJson(configJson);
                      const base = current.ok ? current.value : {};
                      const updated: Record<string, unknown> = {
                        ...base,
                        productId:    p.id,
                        productLabel: p.label,
                        slug:         p.id,
                        galaxyHubUrl: p.galaxyHubUrl,
                        branches:     (base.branches as Record<string, unknown> | undefined) ?? {},
                      };
                      const nextJson = JSON.stringify(updated, null, 2);
                      handleJsonChange(nextJson);
                      if (!label.trim()) {
                        const areaLabel =
                          MANAGED_CONFIG_AREAS.find((a) => a.value === area)?.label ?? area;
                        setLabel(`${p.label} – ${areaLabel}`);
                      }
                    }}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* JSON editor */}
          <div className="field-group">
            <label htmlFor="cfg-json">
              Configuration JSON
              {jsonError && (
                <span className="json-error-inline">
                  <AlertCircle size={12} aria-hidden /> {jsonError}
                </span>
              )}
            </label>
            <textarea
              id="cfg-json"
              value={configJson}
              onChange={(e) => handleJsonChange(e.target.value)}
              rows={14}
              className={`json-textarea${jsonError ? " has-error" : ""}${slugWarning ? " has-warning" : ""}`}
              disabled={isBusy}
              spellCheck={false}
              autoComplete="off"
              aria-invalid={!!jsonError || !!slugWarning}
              aria-describedby={
                jsonError    ? "cfg-json-error"
                : slugWarning ? "cfg-slug-warning"
                : undefined
              }
            />
            {jsonError && (
              <span id="cfg-json-error" className="sr-only">{jsonError}</span>
            )}
            {slugWarning && !jsonError && (
              <div
                id="cfg-slug-warning"
                className="inline-banner inline-banner--warn"
                role="alert"
              >
                <AlertCircle size={13} aria-hidden />
                <span>{slugWarning}</span>
              </div>
            )}
          </div>

          {/* Existing config metadata */}
          {!isNew && (
            <div className="config-meta-row">
              <span>Version: <strong>v{config.version}</strong></span>
              <span>Updated by: <strong>{config.updatedBy}</strong></span>
              <span>Last saved: <strong>{new Date(config.updatedAt).toLocaleDateString()}</strong></span>
            </div>
          )}

          {/* Error banner */}
          {status === "error" && errorMessage && (
            <div className="inline-banner inline-banner--error" role="alert">
              <AlertCircle size={15} aria-hidden />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* RBAC notice (always visible to non-publishers) */}
          {!userCanPublish && (
            <div className="inline-banner inline-banner--info" role="status">
              <Lock size={13} aria-hidden />
              <span>
                Your role <code>{currentRole}</code> can save drafts but cannot publish.
                Ask an <code>admin</code> or <code>technical_writer</code> to publish.
              </span>
            </div>
          )}

          {/* Success banner */}
          {hasSuccess && savedConfig && (
            <div className="inline-banner inline-banner--success" role="status">
              <CheckCircle size={15} aria-hidden />
              <span>
                {status === "published"
                  ? `Published — v${savedConfig.version}`
                  : `Saved as draft — v${savedConfig.version}`}
              </span>
            </div>
          )}

          {/* Governance Audit Verification */}
          {(auditLoading || auditEvents.length > 0) && (
            <div className="audit-verification">
              <h4 className="audit-verification-title">
                <CheckCircle size={14} aria-hidden />
                Governance Audit Verification
              </h4>
              {auditLoading && (
                <p className="empty-note">Fetching audit record…</p>
              )}
              {!auditLoading && auditEvents.length > 0 && (
                <div className="audit-entries">
                  {auditEvents.slice(0, 3).map((ev) => (
                    <div key={ev.id} className="audit-entry">
                      <div className="audit-entry-main">
                        <strong>{ev.entityLabel}</strong>
                        <span className="audit-entry-when">
                          <Clock size={11} aria-hidden />
                          {new Date(ev.changedAt).toLocaleString()}
                        </span>
                      </div>
                      <div className="audit-entry-meta">
                        <span className={`state-pill state-pill--${(ev.newValue?.state as string) ?? ""}`}>
                          {(ev.newValue?.state as string) ?? "—"}
                        </span>
                        {ev.changeNote && (
                          <em className="audit-change-note">"{ev.changeNote}"</em>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer actions */}
        <footer className="config-editor-footer">
          <button
            type="button"
            className="btn btn--secondary"
            onClick={onClose}
            disabled={isBusy}
          >
            Cancel
          </button>
          <div className="config-editor-actions">
            <button
              type="button"
              className="btn btn--draft"
              onClick={saveDraft}
              disabled={blockSave}
              aria-busy={status === "saving-draft"}
            >
              <Save size={14} aria-hidden />
              {status === "saving-draft" ? "Saving…" : "Save as Draft"}
            </button>
            <button
              type="button"
              className="btn btn--publish"
              onClick={openPublishDialog}
              disabled={blockSave || !userCanPublish || !!slugWarning}
              aria-busy={status === "publishing"}
              title={publishTooltip}
            >
              {userCanPublish ? <Send size={14} aria-hidden /> : <Lock size={14} aria-hidden />}
              {status === "publishing" ? "Publishing…" : "Publish"}
            </button>
          </div>
        </footer>
      </div>

      {/* ── Publish confirmation dialog ────────────────────────────────────── */}
      {showPublishDialog && (
        <div
          className="publish-dialog-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Publish"
        >
          <div className="publish-dialog-card">
            <h4>Confirm Publish</h4>
            <p className="publish-dialog-info">
              Publishing will activate this configuration and create a permanent governance
              audit record. Provide a clear change note describing what changed and why.
            </p>

            <div className="field-group">
              <label htmlFor="change-note">
                Change Note <span className="required-star">*</span>
              </label>
              <textarea
                id="change-note"
                value={changeNote}
                onChange={(e) => {
                  setChangeNote(e.target.value);
                  setChangeNoteError(null);
                }}
                rows={4}
                placeholder="Describe what changed and why (required for governance audit)…"
                className={changeNoteError ? "has-error" : ""}
                // eslint-disable-next-line jsx-a11y/no-autofocus
                autoFocus
              />
              {changeNoteError && (
                <span className="field-error" role="alert">{changeNoteError}</span>
              )}
            </div>

            <div className="publish-dialog-actions">
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => setShowPublishDialog(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn--publish"
                onClick={confirmPublish}
              >
                <Send size={14} aria-hidden />
                Confirm &amp; Publish
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
