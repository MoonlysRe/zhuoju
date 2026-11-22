import {
  STORAGE_KEYS,
  readStorage,
  writeStorage
} from "../storage/browserStorage.js";
import { ZhuojuDatabase } from "../db/database.js";
import {
  parsePackManifest,
  shardedFileEntries,
  type AnyPackManifest,
  type PackFileEntry
} from "./packProtocol.js";

export interface DataPackFile {
  path: string;
  size: number;
  sha256: string;
}

export type DataPackManifest = AnyPackManifest;

export interface DataPackVersionUsage {
  version: string;
  bytes: number;
  referenced: boolean;
  current: boolean;
}

export interface DataPackStorageUsage {
  usedBytes: number;
  cleanableBytes: number;
  versions: DataPackVersionUsage[];
}

export interface DataPackReferenceStore {
  listReferencedVersions(): Promise<Set<string>>;
}

export interface DataPackStorage {
  getCurrentVersion(): Promise<string | null>;
  setCurrentVersion(version: string): Promise<void>;
  hasVersion(version: string): Promise<boolean>;
  listVersions(): Promise<string[]>;
  listVersionUsage(): Promise<Array<{ version: string; bytes: number }>>;
  removeVersion(version: string): Promise<void>;
  writeVersion(
    version: string,
    files: Array<{ path: string; bytes: ArrayBuffer }>
  ): Promise<void>;
}

interface DataPackServiceOptions {
  storage: DataPackStorage;
  fetchImpl?: typeof fetch;
  sha256?: (bytes: ArrayBuffer) => Promise<string>;
  references?: DataPackReferenceStore;
}

export class DataPackHashError extends Error {
  constructor(readonly path: string) {
    super(`Data pack hash mismatch: ${path}`);
    this.name = "DataPackHashError";
  }
}

async function webCryptoSha256(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
}

function safeRelativePath(path: string): boolean {
  return (
    path.length > 0 &&
    !path.startsWith("/") &&
    !path.includes("..") &&
    !path.includes("\\")
  );
}

function safeVersion(version: string): boolean {
  return /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(version);
}

function parseManifest(value: unknown): DataPackManifest {
  try {
    return parsePackManifest(value);
  } catch (error) {
    throw new Error(
      error instanceof Error
        ? `数据更新清单格式不正确：${error.message}`
        : "数据更新清单格式不正确。",
      { cause: error }
    );
  }
}

function validateMaterialContents(
  files: Array<{ path: string; bytes: ArrayBuffer }>
): void {
  const materialFile = files.find((file) => file.path === "materials.json");
  if (!materialFile) {
    throw new Error("本地资料格式不正确：缺少 materials.json。");
  }
  let payload: unknown;
  try {
    payload = JSON.parse(
      new TextDecoder().decode(materialFile.bytes)
    ) as unknown;
  } catch {
    throw new Error("本地资料格式不正确：materials.json 不是有效 JSON。");
  }
  if (!Array.isArray(payload) || payload.length === 0) {
    throw new Error("本地资料格式不正确：materials.json 必须是非空数组。");
  }
  for (const item of payload) {
    if (!item || typeof item !== "object") {
      throw new Error("本地资料格式不正确：存在无效材料记录。");
    }
    const material = item as Record<string, unknown>;
    if (
      typeof material.id !== "string" ||
      !material.id.trim() ||
      typeof material.lineText !== "string" ||
      typeof material.title !== "string" ||
      typeof material.author !== "string" ||
      typeof material.dynasty !== "string" ||
      (material.lineLength !== 5 && material.lineLength !== 7) ||
      typeof material.sourceName !== "string" ||
      !["primary", "secondary", "web", "ai_association"].includes(
        String(material.sourceTier)
      )
    ) {
      throw new Error("本地资料格式不正确：材料字段不完整。");
    }
  }
}

function validateJsonRecords(
  bytes: ArrayBuffer,
  path: string,
  expectedCount?: number
): void {
  let payload: unknown;
  try {
    payload = JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  } catch {
    throw new Error(`数据文件不是有效 JSON：${path}`);
  }
  if (
    !payload ||
    typeof payload !== "object" ||
    !Array.isArray((payload as { records?: unknown }).records)
  ) {
    throw new Error(`数据文件缺少 records 数组：${path}`);
  }
  const records = (payload as { records: unknown[] }).records;
  if (expectedCount !== undefined && records.length !== expectedCount) {
    throw new Error(
      `数据目录记录数不匹配：${path}（${records.length} != ${expectedCount}）`
    );
  }
}

function entriesForInstall(
  manifest: DataPackManifest,
  fullOffline: boolean
): Array<PackFileEntry & { recordCount?: number }> {
  if (manifest.format === "legacy-single-file") {
    return manifest.files;
  }
  if (fullOffline && !manifest.capabilities.fullOfflineDownload) {
    throw new Error("该数据版本不支持完整离线下载。");
  }
  const catalogs = manifest.catalogs.map((entry) => ({
    path: entry.path,
    size: entry.size,
    sha256: entry.sha256,
    recordCount: entry.recordCount
  }));
  return fullOffline
    ? [...catalogs, ...shardedFileEntries(manifest).slice(catalogs.length)]
    : catalogs;
}

function addProjectVersions(value: unknown, versions: Set<string>): void {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return;
  }
  const project = value as Record<string, unknown>;
  if (typeof project.dataVersion === "string" && project.dataVersion) {
    versions.add(project.dataVersion);
  }
  const context = project.creationContext;
  if (!context || typeof context !== "object" || Array.isArray(context)) {
    return;
  }
  const references = (context as Record<string, unknown>).references;
  if (!Array.isArray(references)) {
    return;
  }
  for (const reference of references) {
    if (
      reference &&
      typeof reference === "object" &&
      !Array.isArray(reference)
    ) {
      const dataVersion = (reference as Record<string, unknown>).dataVersion;
      if (typeof dataVersion === "string" && dataVersion) {
        versions.add(dataVersion);
      }
    }
  }
}

export class DexieDataPackReferenceStore implements DataPackReferenceStore {
  constructor(private readonly database = new ZhuojuDatabase()) {}

  async listReferencedVersions(): Promise<Set<string>> {
    const [projects, trashed] = await Promise.all([
      this.database.projects.toArray(),
      this.database.trashedProjects.toArray()
    ]);
    const versions = new Set<string>();
    for (const project of projects) {
      addProjectVersions(project, versions);
    }
    for (const record of trashed) {
      addProjectVersions(record.project, versions);
    }
    return versions;
  }
}

export class DataPackService {
  private readonly storage: DataPackStorage;
  private readonly fetchImpl: typeof fetch;
  private readonly sha256: (bytes: ArrayBuffer) => Promise<string>;
  private readonly references: DataPackReferenceStore;

  constructor(options: DataPackServiceOptions) {
    this.storage = options.storage;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
    this.sha256 = options.sha256 ?? webCryptoSha256;
    this.references =
      options.references ?? new DexieDataPackReferenceStore();
  }

  getCurrentVersion(): Promise<string | null> {
    return this.storage.getCurrentVersion();
  }

  async checkManifest(manifest: DataPackManifest): Promise<void> {
    parseManifest(manifest);
  }

  async checkForUpdate(manifestUrl = "/data-packs/latest.json"): Promise<{
    available: boolean;
    manifest: DataPackManifest;
  }> {
    const response = await this.fetchImpl(manifestUrl, {
      headers: { Accept: "application/json" }
    });
    if (!response.ok) {
      throw new Error(`数据更新清单不可用（${response.status}）。`);
    }
    const manifest = parseManifest(await response.json());
    const current = await this.storage.getCurrentVersion();
    return {
      available: manifest.version !== current,
      manifest
    };
  }

  async downloadUpdate(
    manifest: DataPackManifest,
    options:
      | {
          fullOffline?: boolean;
          onProgress?: (completed: number, total: number) => void;
        }
      | ((completed: number, total: number) => void) = {}
  ): Promise<void> {
    const parsed = parseManifest(manifest);
    const normalized =
      typeof options === "function" ? { onProgress: options } : options;
    const entries = entriesForInstall(parsed, normalized.fullOffline === true);
    const files: Array<{ path: string; bytes: ArrayBuffer }> = [];

    for (const [index, file] of entries.entries()) {
      if (!safeRelativePath(file.path)) {
        throw new Error(`Unsafe data-pack path: ${file.path}`);
      }
      const response = await this.fetchImpl(
        `/data-packs/${parsed.version}/${file.path}`
      );
      if (!response.ok) {
        throw new Error(`材料文件下载失败：${file.path}`);
      }
      const bytes = await response.arrayBuffer();
      if (bytes.byteLength !== file.size) {
        throw new Error(`材料文件大小不匹配：${file.path}`);
      }
      if ((await this.sha256(bytes)) !== file.sha256) {
        throw new DataPackHashError(file.path);
      }
      if (parsed.format === "sharded-v1") {
        validateJsonRecords(bytes, file.path, file.recordCount);
      }
      files.push({ path: file.path, bytes });
      normalized.onProgress?.(index + 1, entries.length);
    }

    if (parsed.format === "legacy-single-file") {
      validateMaterialContents(files);
    }
    await this.storage.writeVersion(parsed.version, files);
  }

  async activateUpdate(manifest: DataPackManifest): Promise<void> {
    await this.activateVersion(manifest.version);
  }

  async listStagedVersions(): Promise<string[]> {
    const [current, versions] = await Promise.all([
      this.storage.getCurrentVersion(),
      this.storage.listVersions()
    ]);
    return versions
      .filter((version) => version !== current)
      .sort((left, right) => right.localeCompare(left));
  }

  async activateVersion(version: string): Promise<void> {
    if (!safeVersion(version)) {
      throw new Error("待启用数据版本名称不安全。");
    }
    if (!(await this.storage.hasVersion(version))) {
      throw new Error("待启用数据包尚未完整下载。");
    }
    await this.storage.setCurrentVersion(version);
  }

  async getStorageUsage(): Promise<DataPackStorageUsage> {
    const [usage, current, referenced] = await Promise.all([
      this.storage.listVersionUsage(),
      this.storage.getCurrentVersion(),
      this.references.listReferencedVersions()
    ]);
    const versions = usage
      .map((entry) => ({
        ...entry,
        referenced: referenced.has(entry.version),
        current: entry.version === current
      }))
      .sort((left, right) => right.version.localeCompare(left.version));
    return {
      usedBytes: versions.reduce((total, entry) => total + entry.bytes, 0),
      cleanableBytes: versions.reduce(
        (total, entry) =>
          total +
          (entry.current || entry.referenced ? 0 : entry.bytes),
        0
      ),
      versions
    };
  }

  async removeVersion(version: string): Promise<void> {
    if (!safeVersion(version)) {
      throw new Error("数据版本名称不安全。");
    }
    const [current, referenced] = await Promise.all([
      this.storage.getCurrentVersion(),
      this.references.listReferencedVersions()
    ]);
    if (version === current) {
      throw new Error("当前启用版本暂不能清理。");
    }
    if (referenced.has(version)) {
      throw new Error(`版本 ${version} 仍被草稿引用，暂不能清理。`);
    }
    if (!(await this.storage.hasVersion(version))) {
      throw new Error("数据版本不存在或尚未完整下载。");
    }
    await this.storage.removeVersion(version);
  }
}

const ACTIVE_VERSION_KEY = STORAGE_KEYS.dataPackActiveVersion;
const CACHE_PREFIX = "zhuoju-data-";
const COMPLETE_MARKER = "__complete__.json";

function versionCacheName(version: string): string {
  return `${CACHE_PREFIX}${version}`;
}

function completionRequest(version: string): Request {
  return new Request(`/data-packs/${version}/${COMPLETE_MARKER}`);
}

export function createBrowserDataPackStorage(): DataPackStorage {
  return {
    async getCurrentVersion() {
      return readStorage(ACTIVE_VERSION_KEY);
    },
    async setCurrentVersion(version) {
      writeStorage(ACTIVE_VERSION_KEY, version);
    },
    async hasVersion(version) {
      if (!(await caches.has(versionCacheName(version)))) {
        return false;
      }
      const cache = await caches.open(versionCacheName(version));
      return (await cache.match(completionRequest(version)))?.ok === true;
    },
    async listVersions() {
      const keys = await caches.keys();
      const candidates = keys
        .filter((key) => key.startsWith(CACHE_PREFIX))
        .map((key) => key.slice(CACHE_PREFIX.length));
      const completed = await Promise.all(
        candidates.map(async (version) => {
          const cache = await caches.open(versionCacheName(version));
          return (await cache.match(completionRequest(version)))?.ok === true
            ? version
            : null;
        })
      );
      return completed.filter((version): version is string => version !== null);
    },
    async listVersionUsage() {
      const keys = await caches.keys();
      const candidates = keys
        .filter((key) => key.startsWith(CACHE_PREFIX))
        .map((key) => key.slice(CACHE_PREFIX.length));
      const usage = await Promise.all(
        candidates.map(async (version): Promise<{
          version: string;
          bytes: number;
        } | null> => {
          const cache = await caches.open(versionCacheName(version));
          const response = await cache.match(completionRequest(version));
          if (!response?.ok) {
            return null;
          }
          const marker = (await response.json()) as {
            files?: Array<string | { path?: unknown; size?: unknown }>;
          };
          if (!Array.isArray(marker.files)) {
            return { version, bytes: 0 };
          }
          let bytes = 0;
          for (const file of marker.files) {
            if (file && typeof file === "object") {
              bytes +=
                typeof file.size === "number" &&
                Number.isInteger(file.size)
                ? Math.max(0, file.size)
                : 0;
              continue;
            }
            if (typeof file === "string") {
              const stored = await cache.match(
                new Request(`/data-packs/${version}/${file}`)
              );
              if (stored?.ok) {
                bytes += (await stored.arrayBuffer()).byteLength;
              }
            }
          }
          return { version, bytes };
        })
      );
      return usage.filter(
        (entry): entry is { version: string; bytes: number } => entry !== null
      );
    },
    async removeVersion(version) {
      await caches.delete(versionCacheName(version));
    },
    async writeVersion(version, files) {
      const cacheName = versionCacheName(version);
      await caches.delete(cacheName);
      const cache = await caches.open(cacheName);
      for (const file of files) {
        await cache.put(
          new Request(`/data-packs/${version}/${file.path}`),
          new Response(file.bytes)
        );
      }
      await cache.put(
        completionRequest(version),
        new Response(
          JSON.stringify({
            version,
            completedAt: new Date().toISOString(),
            files: files.map((file) => ({
              path: file.path,
              size: file.bytes.byteLength
            }))
          }),
          {
            headers: { "Content-Type": "application/json" }
          }
        )
      );
    }
  };
}

export const browserDataPackService = new DataPackService({
  storage: createBrowserDataPackStorage()
});
