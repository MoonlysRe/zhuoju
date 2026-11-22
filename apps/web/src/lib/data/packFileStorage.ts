import { ZhuojuDatabase, type StoredPackFile } from "../db/database.js";
import { isSafePackPath } from "./packProtocol.js";

const PACK_VERSION_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const CACHE_PREFIX = "zhuoju-pack-";

export type PackFileMetadata = StoredPackFile;

export interface PackFileStorage {
  read(version: string, path: string): Promise<ArrayBuffer | null>;
  write(version: string, path: string, bytes: ArrayBuffer): Promise<void>;
  list(version: string): Promise<PackFileMetadata[]>;
  markAccessed(version: string, path: string, at: string): Promise<void>;
  removeVersion(version: string): Promise<void>;
}

export interface PackFileMetadataStore {
  recordFile(record: PackFileMetadata): Promise<void>;
  listFiles(version: string): Promise<PackFileMetadata[]>;
  markAccessed(version: string, path: string, at: string): Promise<void>;
  removeVersion(version: string): Promise<void>;
}

interface PackFileStorageOptions {
  cacheStorage?: CacheStorage;
  metadata?: PackFileMetadataStore;
  now?: () => string;
}

function validateTarget(version: string, path: string): void {
  if (!PACK_VERSION_PATTERN.test(version)) {
    throw new Error("Pack version is unsafe.");
  }
  if (!isSafePackPath(path)) {
    throw new Error(`Pack path is unsafe: ${path}`);
  }
}

function cacheName(version: string): string {
  return `${CACHE_PREFIX}${version}`;
}

function fileRequest(version: string, path: string): Request {
  const origin = globalThis.location?.origin ?? "http://localhost";
  return new Request(new URL(`/data-packs/${version}/${path}`, origin));
}

export class DexiePackFileMetadataStore implements PackFileMetadataStore {
  constructor(private readonly database = new ZhuojuDatabase()) {}

  async recordFile(record: PackFileMetadata): Promise<void> {
    await this.database.packFiles.put(record);
  }

  listFiles(version: string): Promise<PackFileMetadata[]> {
    return this.database.packFiles
      .where("version")
      .equals(version)
      .sortBy("path");
  }

  async markAccessed(
    version: string,
    path: string,
    at: string
  ): Promise<void> {
    await this.database.packFiles.update(`${version}\u0000${path}`, {
      lastAccessedAt: at
    });
  }

  async removeVersion(version: string): Promise<void> {
    await this.database.transaction(
      "rw",
      this.database.packFiles,
      this.database.packVersions,
      async () => {
        await this.database.packFiles
          .where("version")
          .equals(version)
          .delete();
        await this.database.packVersions.delete(version);
      }
    );
  }
}

export function createPackFileStorage(
  options: PackFileStorageOptions = {}
): PackFileStorage {
  const metadata =
    options.metadata ?? new DexiePackFileMetadataStore();
  const now = options.now ?? (() => new Date().toISOString());

  function requireCaches(): CacheStorage {
    const cacheStorage = options.cacheStorage ?? globalThis.caches;
    if (!cacheStorage) {
      throw new Error("浏览器缓存不可用，无法保存离线分片。");
    }
    return cacheStorage;
  }

  return {
    async read(version, path) {
      validateTarget(version, path);
      const cache = await requireCaches().open(cacheName(version));
      const response = await cache.match(fileRequest(version, path));
      if (!response?.ok) {
        return null;
      }
      const bytes = await response.arrayBuffer();
      await metadata.markAccessed(version, path, now());
      return bytes;
    },

    async write(version, path, bytes) {
      validateTarget(version, path);
      const cacheStorage = requireCaches();
      const cache = await cacheStorage.open(cacheName(version));
      const request = fileRequest(version, path);
      await cache.put(request, new Response(bytes));
      const timestamp = now();
      try {
        await metadata.recordFile({
          key: `${version}\u0000${path}`,
          version,
          path,
          size: bytes.byteLength,
          sha256: "",
          installedAt: timestamp,
          lastAccessedAt: timestamp
        });
      } catch (error) {
        await cache.delete(request);
        throw error;
      }
    },

    async list(version) {
      validateTarget(version, "manifest.json");
      return metadata.listFiles(version);
    },

    async markAccessed(version, path, at) {
      validateTarget(version, path);
      await metadata.markAccessed(version, path, at);
    },

    async removeVersion(version) {
      validateTarget(version, "manifest.json");
      await Promise.all([
        requireCaches().delete(cacheName(version)),
        metadata.removeVersion(version)
      ]);
    }
  };
}

export const browserPackFileStorage = createPackFileStorage();
