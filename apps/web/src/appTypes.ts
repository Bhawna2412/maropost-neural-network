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
