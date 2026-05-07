/**
 * Shared frontend types — imported by App.tsx and all view components.
 * Kept in a single file to avoid the "two AppData types" TS error that
 * occurs when each view re-declares its own local version.
 */
import type {
  ApiEndpointRegistryEntry,
  ConnectorConfigRecord,
  KnowledgeChunkRecord,
  KnowledgeQualitySignal,
  LinkRelationship,
  ManagedConfigRecord,
  MaropostProduct,
  SourceArtifactRecord,
  SourceCoverageRecord,
  UatEvidenceRecord
} from "@maropost/core";

export interface AppData {
  galaxyRoot: string;
  products: MaropostProduct[];
  uatEvidence: UatEvidenceRecord[];
  qualitySignals: KnowledgeQualitySignal[];
  apiEndpointRegistry: ApiEndpointRegistryEntry[];
  managedConfigs: ManagedConfigRecord[];
  connectorConfigs: ConnectorConfigRecord[];
  sourceArtifacts: SourceArtifactRecord[];
  sourceArtifactCounts: Record<string, number>;
  sourceMappingCounts: Record<string, number>;
  chunkCount: number;
  relationshipCounts: Record<string, number>;
  recentRelationships: LinkRelationship[];
  recentChunks: KnowledgeChunkRecord[];
  sourceCoverage: SourceCoverageRecord[];
  /** stackedApps comes from seed (readonly tuple) or API (mutable array) */
  stackedApps: readonly unknown[];
  storageMode: "seed" | "postgres";
}

// ── Managed Configuration shared constants ────────────────────────────────────
//
// Single source of truth for area metadata used by ManagedConfigView and
// ConfigEditor so neither component has to hardcode its own copy.

export type ManagedConfigArea = ManagedConfigRecord["area"];

export interface ConfigAreaDescriptor {
  value: ManagedConfigArea;
  label: string;
}

export const MANAGED_CONFIG_AREAS: readonly ConfigAreaDescriptor[] = [
  { value: "product-data",      label: "Product Data" },
  { value: "source-rules",      label: "Source Rules" },
  { value: "connector-policy",  label: "Connector Policy" },
  { value: "navigation",        label: "Navigation" },
  { value: "dashboard",         label: "Dashboard" },
  { value: "design-token",      label: "Design Token" },
  { value: "evidence-policy",   label: "Evidence Policy" },
] as const;

export const MANAGED_CONFIG_AREA_LABELS: Readonly<Record<ManagedConfigArea, string>> =
  Object.fromEntries(MANAGED_CONFIG_AREAS.map((a) => [a.value, a.label])) as Record<ManagedConfigArea, string>;

// ── RBAC placeholder ──────────────────────────────────────────────────────────
//
// Until real authentication is wired up, the front end uses a simulated
// session role. Only "admin" and "technical_writer" can publish managed
// configurations; other roles can save drafts only.

export type SimulatedRole =
  | "admin"
  | "technical_writer"
  | "developer"
  | "viewer";

export const ROLES_WITH_PUBLISH: readonly SimulatedRole[] = [
  "admin",
  "technical_writer",
] as const;

export function canPublishConfig(role: SimulatedRole): boolean {
  return (ROLES_WITH_PUBLISH as readonly string[]).includes(role);
}

// ── Slug validation ───────────────────────────────────────────────────────────
//
// Product slugs (e.g. `neto-by-maropost`) feed both navigation and the
// evidence-policy URL builder, so they must be plain kebab-case identifiers.
// The backend will reject anything containing path separators, but we want
// the UI to surface the error before the user clicks Save.

/** Slug values that are reserved or have caused production routing bugs. */
export const BLACKLISTED_SLUG_PATTERNS: readonly string[] = [
  "/categories/neto",
  "categories/",
  "category-x",
] as const;

export interface SlugValidationResult {
  ok: boolean;
  error?: string;
}

export function validateSlug(slug: string): SlugValidationResult {
  const trimmed = slug.trim();
  if (trimmed.length === 0) {
    return { ok: false, error: "Slug is required." };
  }
  if (trimmed.startsWith("/") || trimmed.endsWith("/")) {
    return { ok: false, error: "Slug must not start or end with a '/'." };
  }
  if (trimmed.includes("/")) {
    return { ok: false, error: "Slug must not contain '/'. Use a plain kebab-case identifier (e.g. 'neto-by-maropost')." };
  }
  if (/\s/.test(trimmed)) {
    return { ok: false, error: "Slug must not contain whitespace." };
  }
  if (!/^[a-z0-9-]+$/.test(trimmed)) {
    return { ok: false, error: "Slug must contain only lowercase letters, digits, and hyphens." };
  }
  for (const pattern of BLACKLISTED_SLUG_PATTERNS) {
    if (trimmed === pattern || trimmed.includes(pattern)) {
      return { ok: false, error: `Slug "${trimmed}" is blacklisted. Use a clean product slug like 'neto-by-maropost'.` };
    }
  }
  return { ok: true };
}
