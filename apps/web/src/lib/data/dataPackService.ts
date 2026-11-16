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
  return !path.startsWith("/") && !path.includes("..") && !path.includes("\\");
}

export class DataPackService {
  private readonly storage: DataPackStorage;
  private readonly fetchImpl: typeof fetch;
  private readonly sha256: (bytes: ArrayBuffer) => Promise<string>;

  constructor(options: DataPackServiceOptions) {
    this.storage = options.storage;
    this.fetchImpl = options.fetchImpl ?? fetch;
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

    await this.storage.writeVersion(manifest.version, files);
  }

  async activateUpdate(manifest: DataPackManifest): Promise<void> {
    if (!(await this.storage.hasVersion(manifest.version))) {
      throw new Error("待启用数据包尚未完整下载。");
    }
    await this.storage.setCurrentVersion(manifest.version);
  }
}

const ACTIVE_VERSION_KEY = "zhuoju.dataPack.activeVersion";
const CACHE_PREFIX = "zhuoju-data-";

export function createBrowserDataPackStorage(): DataPackStorage {
  return {
    async getCurrentVersion() {
      try {
        return localStorage.getItem(ACTIVE_VERSION_KEY);
      } catch {
        return null;
      }
    },
    async setCurrentVersion(version) {
      localStorage.setItem(ACTIVE_VERSION_KEY, version);
    },
    async hasVersion(version) {
      return caches.has(`${CACHE_PREFIX}${version}`);
    },
    async writeVersion(version, files) {
      const cache = await caches.open(`${CACHE_PREFIX}${version}`);
      for (const file of files) {
        await cache.put(
          new Request(`/data-packs/${version}/${file.path}`),
          new Response(file.bytes)
        );
      }
    }
  };
}

export const browserDataPackService = new DataPackService({
  storage: createBrowserDataPackStorage()
});
