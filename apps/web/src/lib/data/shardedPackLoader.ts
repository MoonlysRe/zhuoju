import type { PackFileStorage } from "./packFileStorage.js";
import {
  parsePackManifest,
  shardedFileEntries,
  type PackCatalog,
  type PackFileEntry,
  type PackManifestV2,
  type PackShard
} from "./packProtocol.js";

export class PackIntegrityError extends Error {
  constructor(readonly path: string, reason: string) {
    super(`Pack integrity check failed for ${path}: ${reason}`);
    this.name = "PackIntegrityError";
  }
}

interface ShardedPackLoaderOptions {
  manifestUrl?: string;
  storage: PackFileStorage;
  fetchImpl?: typeof fetch;
  sha256?: (bytes: ArrayBuffer) => Promise<string>;
  initialManifest?: PackManifestV2;
}

async function webCryptoSha256(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
}

function absoluteUrl(value: string): string {
  const origin = globalThis.location?.origin ?? "http://localhost";
  return new URL(value, origin).toString();
}

function decodeJson<T>(bytes: ArrayBuffer, path: string): T {
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as T;
  } catch (error) {
    throw new PackIntegrityError(
      path,
      error instanceof Error ? error.message : "invalid JSON"
    );
  }
}

export class ShardedPackLoader {
  private readonly manifestUrl: string;
  private readonly storage: PackFileStorage;
  private readonly fetchImpl: typeof fetch;
  private readonly sha256: (bytes: ArrayBuffer) => Promise<string>;
  private readonly inFlight = new Map<string, Promise<ArrayBuffer>>();
  private manifest: PackManifestV2 | null = null;

  constructor(options: ShardedPackLoaderOptions) {
    this.manifestUrl = options.manifestUrl ?? "/data-packs/latest.json";
    this.storage = options.storage;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
    this.sha256 = options.sha256 ?? webCryptoSha256;
    this.manifest = options.initialManifest ?? null;
  }

  async loadManifest(): Promise<PackManifestV2> {
    const response = await this.fetchImpl(absoluteUrl(this.manifestUrl), {
      headers: { Accept: "application/json" }
    });
    if (!response.ok) {
      throw new Error(`数据包清单不可用（${response.status}）。`);
    }
    const manifest = parsePackManifest(await response.json());
    if (manifest.format !== "sharded-v1") {
      throw new Error("当前数据包不是分片格式。");
    }
    this.manifest = manifest;
    return manifest;
  }

  async loadCatalog<T = unknown>(kind: PackCatalog["kind"]): Promise<T> {
    const manifest = await this.requireManifest();
    const catalog = manifest.catalogs.find((entry) => entry.kind === kind);
    if (!catalog) {
      throw new Error(`数据包缺少 ${kind} 目录。`);
    }
    return decodeJson<T>(await this.loadFile(manifest, catalog), catalog.path);
  }

  async loadJsonShard<T = unknown>(shardId: string): Promise<T> {
    const manifest = await this.requireManifest();
    const shard = manifest.shards.find((entry) => entry.id === shardId);
    if (!shard) {
      throw new Error(`数据包缺少分片 ${shardId}。`);
    }
    return decodeJson<T>(await this.loadFile(manifest, shard), shard.path);
  }

  async installAll(
    onProgress?: (completed: number, total: number) => void
  ): Promise<void> {
    const manifest = await this.requireManifest();
    const files = shardedFileEntries(manifest);
    for (const [index, file] of files.entries()) {
      await this.loadFile(manifest, file);
      onProgress?.(index + 1, files.length);
    }
  }

  async resolveMissingShards(): Promise<string[]> {
    const manifest = await this.requireManifest();
    const missing: string[] = [];
    for (const shard of manifest.shards) {
      const bytes = await this.storage.read(manifest.version, shard.path);
      if (!bytes || !(await this.matchesEntry(bytes, shard))) {
        missing.push(shard.id);
      }
    }
    return missing;
  }

  private async requireManifest(): Promise<PackManifestV2> {
    return this.manifest ?? this.loadManifest();
  }

  private packUrl(manifest: PackManifestV2, path: string): string {
    return absoluteUrl(`/data-packs/${manifest.version}/${path}`);
  }

  private async matchesEntry(
    bytes: ArrayBuffer,
    entry: PackFileEntry
  ): Promise<boolean> {
    return (
      bytes.byteLength === entry.size &&
      (await this.sha256(bytes)) === entry.sha256.toLowerCase()
    );
  }

  private async loadFile(
    manifest: PackManifestV2,
    entry: PackFileEntry | PackShard
  ): Promise<ArrayBuffer> {
    const key = `${manifest.version}:${entry.path}`;
    const existing = this.inFlight.get(key);
    if (existing) {
      return existing;
    }

    const loading = this.loadFileOnce(manifest, entry).finally(() => {
      this.inFlight.delete(key);
    });
    this.inFlight.set(key, loading);
    return loading;
  }

  private async loadFileOnce(
    manifest: PackManifestV2,
    entry: PackFileEntry | PackShard
  ): Promise<ArrayBuffer> {
    const cached = await this.storage.read(manifest.version, entry.path);
    if (cached && (await this.matchesEntry(cached, entry))) {
      return cached;
    }

    const response = await this.fetchImpl(this.packUrl(manifest, entry.path));
    if (!response.ok) {
      throw new Error(`数据分片读取失败：${entry.path}`);
    }
    const bytes = await response.arrayBuffer();
    if (bytes.byteLength !== entry.size) {
      throw new PackIntegrityError(entry.path, "size mismatch");
    }
    if (!(await this.matchesEntry(bytes, entry))) {
      throw new PackIntegrityError(entry.path, "SHA-256 mismatch");
    }
    await this.storage.write(manifest.version, entry.path, bytes);
    return bytes;
  }
}
