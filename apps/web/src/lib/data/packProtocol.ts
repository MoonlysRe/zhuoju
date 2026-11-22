export const PACK_PROTOCOL_VERSION = 2;

export type PackFormat = "legacy-single-file" | "sharded-v1";
export type PackContentKind = "poetry" | "allusions";

export interface PackFileEntry {
  path: string;
  size: number;
  sha256: string;
}

export interface LegacyPackManifest {
  format: "legacy-single-file";
  version: string;
  files: PackFileEntry[];
  source?: string;
  releasedAt?: string;
  totalSize?: number;
}

export interface PackCatalog {
  kind: PackContentKind;
  path: string;
  size: number;
  sha256: string;
  recordCount: number;
}

export interface PackShard {
  id: string;
  kind: PackContentKind;
  path: string;
  size: number;
  sha256: string;
  contentHash: string;
  coverage: string[];
  dependencies?: string[];
}

export interface PackCapabilities {
  poetry: boolean;
  allusions: boolean;
  fullOfflineDownload: boolean;
}

export interface PackManifestV2 {
  format: "sharded-v1";
  schemaVersion: 2;
  version: string;
  generatedAt?: string;
  totalSize?: number;
  capabilities: PackCapabilities;
  catalogs: PackCatalog[];
  shards: PackShard[];
}

export type AnyPackManifest = LegacyPackManifest | PackManifestV2;

const VERSION_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const SHA256_PATTERN = /^[0-9a-f]{64}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function parseVersion(value: unknown): string {
  if (typeof value !== "string" || !VERSION_PATTERN.test(value)) {
    throw new Error("Pack version is invalid.");
  }
  return value;
}

function parseOptionalSize(value: unknown, label: string): number | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (!Number.isInteger(value) || (value as number) < 0) {
    throw new Error(`${label} must be a non-negative integer.`);
  }
  return value as number;
}

function parseHash(value: unknown, label: string): string {
  if (typeof value !== "string" || !SHA256_PATTERN.test(value)) {
    throw new Error(`${label} must be a 64-character SHA-256 hash.`);
  }
  return value.toLowerCase();
}

export function isSafePackPath(path: string): boolean {
  if (!path || path.startsWith("/") || path.startsWith("\\")) {
    return false;
  }
  if (path.includes("\\") || path.includes("\0")) {
    return false;
  }
  return path.split("/").every((segment) => segment && segment !== ".." && segment !== ".");
}

function parsePath(value: unknown, label: string): string {
  if (typeof value !== "string" || !isSafePackPath(value)) {
    throw new Error(`${label} contains an unsafe path.`);
  }
  return value;
}

function parseFileEntry(value: unknown, label: string): PackFileEntry {
  if (!isRecord(value)) {
    throw new Error(`${label} must be an object.`);
  }
  const path = parsePath(value.path, `${label} path`);
  const size = parseOptionalSize(value.size, `${label} size`);
  if (size === undefined) {
    throw new Error(`${label} size is required.`);
  }
  return {
    path,
    size,
    sha256: parseHash(value.sha256, `${label} sha256`)
  };
}

function parseCapabilities(value: unknown): PackCapabilities {
  if (!isRecord(value)) {
    throw new Error("Pack capabilities are required.");
  }
  if (
    typeof value.poetry !== "boolean" ||
    typeof value.allusions !== "boolean" ||
    typeof value.fullOfflineDownload !== "boolean"
  ) {
    throw new Error("Pack capabilities are incomplete.");
  }
  return {
    poetry: value.poetry,
    allusions: value.allusions,
    fullOfflineDownload: value.fullOfflineDownload
  };
}

function parseCatalog(value: unknown, index: number): PackCatalog {
  if (!isRecord(value)) {
    throw new Error(`catalogs[${index}] must be an object.`);
  }
  if (value.kind !== "poetry" && value.kind !== "allusions") {
    throw new Error(`catalogs[${index}] kind is invalid.`);
  }
  const size = parseOptionalSize(value.size, `catalogs[${index}] size`);
  const recordCount = parseOptionalSize(
    value.recordCount,
    `catalogs[${index}] recordCount`
  );
  if (size === undefined || recordCount === undefined) {
    throw new Error(`catalogs[${index}] size and recordCount are required.`);
  }
  return {
    kind: value.kind,
    path: parsePath(value.path, `catalogs[${index}]`),
    size,
    sha256: parseHash(value.sha256, `catalogs[${index}] sha256`),
    recordCount
  };
}

function parseShard(value: unknown, index: number): PackShard {
  if (!isRecord(value)) {
    throw new Error(`shards[${index}] must be an object.`);
  }
  if (value.kind !== "poetry" && value.kind !== "allusions") {
    throw new Error(`shards[${index}] kind is invalid.`);
  }
  if (typeof value.id !== "string" || !value.id.trim()) {
    throw new Error(`shards[${index}] id is required.`);
  }
  const size = parseOptionalSize(value.size, `shards[${index}] size`);
  if (size === undefined) {
    throw new Error(`shards[${index}] size is required.`);
  }
  if (
    !Array.isArray(value.coverage) ||
    !value.coverage.every((entry) => typeof entry === "string")
  ) {
    throw new Error(`shards[${index}] coverage must be a string array.`);
  }
  const dependencies = value.dependencies;
  if (
    dependencies !== undefined &&
    (!Array.isArray(dependencies) ||
      !dependencies.every((entry) => typeof entry === "string"))
  ) {
    throw new Error(`shards[${index}] dependencies must be a string array.`);
  }
  return {
    id: value.id,
    kind: value.kind,
    path: parsePath(value.path, `shards[${index}]`),
    size,
    sha256: parseHash(value.sha256, `shards[${index}] sha256`),
    contentHash: parseHash(
      value.contentHash,
      `shards[${index}] contentHash`
    ),
    coverage: [...value.coverage],
    ...(dependencies !== undefined ? { dependencies: [...dependencies] } : {})
  };
}

function assertUniquePaths(entries: PackFileEntry[]): void {
  const paths = new Set<string>();
  for (const entry of entries) {
    if (paths.has(entry.path)) {
      throw new Error(`Duplicate pack path: ${entry.path}`);
    }
    paths.add(entry.path);
  }
}

function parseLegacyManifest(
  value: Record<string, unknown>
): LegacyPackManifest {
  if (!Array.isArray(value.files) || value.files.length === 0) {
    throw new Error("Legacy pack files must be a non-empty array.");
  }
  const files = value.files.map((file, index) =>
    parseFileEntry(file, `files[${index}]`)
  );
  assertUniquePaths(files);
  const totalSize = parseOptionalSize(value.totalSize, "totalSize");
  return {
    format: "legacy-single-file",
    version: parseVersion(value.version),
    files,
    ...(typeof value.source === "string" ? { source: value.source } : {}),
    ...(typeof value.releasedAt === "string"
      ? { releasedAt: value.releasedAt }
      : {}),
    ...(totalSize !== undefined ? { totalSize } : {})
  };
}

function parseShardedManifest(
  value: Record<string, unknown>
): PackManifestV2 {
  if (value.schemaVersion !== PACK_PROTOCOL_VERSION) {
    throw new Error(
      `Sharded pack schemaVersion must be ${PACK_PROTOCOL_VERSION}.`
    );
  }
  if (!Array.isArray(value.catalogs) || value.catalogs.length === 0) {
    throw new Error("Sharded pack catalogs must be a non-empty array.");
  }
  if (!Array.isArray(value.shards) || value.shards.length === 0) {
    throw new Error("Sharded pack shards must be a non-empty array.");
  }

  const catalogs = value.catalogs.map(parseCatalog);
  const shards = value.shards.map(parseShard);
  assertUniquePaths([...catalogs, ...shards]);
  const totalSize = parseOptionalSize(value.totalSize, "totalSize");

  const shardIds = new Set(shards.map((shard) => shard.id));
  if (shardIds.size !== shards.length) {
    throw new Error("Sharded pack contains duplicate shard ids.");
  }
  for (const shard of shards) {
    for (const dependency of shard.dependencies ?? []) {
      if (!shardIds.has(dependency)) {
        throw new Error(
          `Shard ${shard.id} references unknown dependency ${dependency}.`
        );
      }
    }
  }

  return {
    format: "sharded-v1",
    schemaVersion: PACK_PROTOCOL_VERSION,
    version: parseVersion(value.version),
    ...(typeof value.generatedAt === "string"
      ? { generatedAt: value.generatedAt }
      : {}),
    ...(totalSize !== undefined ? { totalSize } : {}),
    capabilities: parseCapabilities(value.capabilities),
    catalogs,
    shards
  };
}

export function parsePackManifest(value: unknown): AnyPackManifest {
  if (!isRecord(value)) {
    throw new Error("Pack manifest must be an object.");
  }
  if (value.format === "sharded-v1" || value.schemaVersion === 2) {
    return parseShardedManifest(value);
  }
  return parseLegacyManifest(value);
}

export function shardedFileEntries(
  manifest: PackManifestV2
): PackFileEntry[] {
  return [...manifest.catalogs, ...manifest.shards].map((entry) => ({
    path: entry.path,
    size: entry.size,
    sha256: entry.sha256
  }));
}
