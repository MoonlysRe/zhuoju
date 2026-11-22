import {
  STORAGE_KEYS,
  readStorage,
  writeStorage
} from "../storage/browserStorage.js";

export interface DataPackFile {
  path: string;
  size: number;
  sha256: string;
}

export interface DataPackManifest {
  version: string;
  files: DataPackFile[];
  source?: string | undefined;
  releasedAt?: string | undefined;
}

export interface DataPackStorage {
  getCurrentVersion(): Promise<string | null>;
  setCurrentVersion(version: string): Promise<void>;
  hasVersion(version: string): Promise<boolean>;
  listVersions(): Promise<string[]>;
  writeVersion(
    version: string,
    files: Array<{ path: string; bytes: ArrayBuffer }>
  ): Promise<void>;
}

interface DataPackServiceOptions {
  storage: DataPackStorage;
  fetchImpl?: typeof fetch;
  sha256?: (bytes: ArrayBuffer) => Promise<string>;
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

function validateManifest(manifest: DataPackManifest): void {
  if (!manifest || typeof manifest.version !== "string") {
    throw new Error("数据更新清单格式不正确。");
  }
  if (!safeVersion(manifest.version)) {
    throw new Error("数据版本名称不安全。");
  }
  if (!Array.isArray(manifest.files) || manifest.files.length === 0) {
    throw new Error("数据更新清单没有文件。");
  }
  const paths = new Set<string>();
  for (const file of manifest.files) {
    if (
      !file ||
      typeof file.path !== "string" ||
      !safeRelativePath(file.path) ||
      !Number.isInteger(file.size) ||
      file.size < 0 ||
      typeof file.sha256 !== "string" ||
      !/^[a-f0-9]{64}$/i.test(file.sha256)
    ) {
      throw new Error("数据更新清单包含无效文件。");
    }
    if (paths.has(file.path)) {
      throw new Error(`数据更新清单重复文件：${file.path}`);
    }
    paths.add(file.path);
  }
  if (!paths.has("materials.json")) {
    throw new Error("数据更新清单缺少 materials.json。");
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

export class DataPackService {
  private readonly storage: DataPackStorage;
  private readonly fetchImpl: typeof fetch;
  private readonly sha256: (bytes: ArrayBuffer) => Promise<string>;

  constructor(options: DataPackServiceOptions) {
    this.storage = options.storage;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
    this.sha256 = options.sha256 ?? webCryptoSha256;
  }

  getCurrentVersion(): Promise<string | null> {
    return this.storage.getCurrentVersion();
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
    const manifest = (await response.json()) as DataPackManifest;
    validateManifest(manifest);
    const current = await this.storage.getCurrentVersion();
    return {
      available: manifest.version !== current,
      manifest
    };
  }

  async downloadUpdate(
    manifest: DataPackManifest,
    onProgress?: (completed: number, total: number) => void
  ): Promise<void> {
    validateManifest(manifest);
    const files: Array<{ path: string; bytes: ArrayBuffer }> = [];
    let totalBytes = 0;

    for (const [index, file] of manifest.files.entries()) {
      if (!safeRelativePath(file.path)) {
        throw new Error(`Unsafe data-pack path: ${file.path}`);
      }
      const response = await this.fetchImpl(`/data-packs/${manifest.version}/${file.path}`);
      if (!response.ok) {
        throw new Error(`材料文件下载失败：${file.path}`);
      }
      const bytes = await response.arrayBuffer();
      totalBytes += bytes.byteLength;
      if (totalBytes > 50 * 1024 * 1024) {
        throw new Error("离线数据包超过 50MB，已中止下载。");
      }
      if (bytes.byteLength !== file.size) {
        throw new Error(`材料文件大小不匹配：${file.path}`);
      }
      if ((await this.sha256(bytes)) !== file.sha256) {
        throw new DataPackHashError(file.path);
      }
      files.push({ path: file.path, bytes });
      onProgress?.(index + 1, manifest.files.length);
    }

    validateMaterialContents(files);
    await this.storage.writeVersion(manifest.version, files);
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
            files: files.map((file) => file.path)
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
