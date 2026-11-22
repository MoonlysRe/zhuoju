import { afterEach, describe, expect, it, vi } from "vitest";

import {
  DataPackHashError,
  DataPackService,
  DexieDataPackReferenceStore,
  type DataPackManifest,
  type DataPackStorage
} from "./dataPackService.js";
import type { ZhuojuDatabase } from "../db/database.js";
import type { LegacyPackManifest } from "./packProtocol.js";

class MemoryPackStorage implements DataPackStorage {
  current: string | null = "2026.1";
  versions = new Map<string, Array<{ path: string; bytes: ArrayBuffer }>>();

  async getCurrentVersion(): Promise<string | null> {
    return this.current;
  }

  async setCurrentVersion(version: string): Promise<void> {
    this.current = version;
  }

  async hasVersion(version: string): Promise<boolean> {
    return this.versions.has(version);
  }

  async writeVersion(
    version: string,
    files: Array<{ path: string; bytes: ArrayBuffer }>
  ): Promise<void> {
    this.versions.set(version, files);
  }

  async listVersions(): Promise<string[]> {
    return [...this.versions.keys()];
  }

  async listVersionUsage(): Promise<
    Array<{ version: string; bytes: number }>
  > {
    return [...this.versions.entries()].map(([version, files]) => ({
      version,
      bytes: files.reduce((total, file) => total + file.bytes.byteLength, 0)
    }));
  }

  async removeVersion(version: string): Promise<void> {
    this.versions.delete(version);
  }
}

class MemoryReferenceStore {
  constructor(private readonly versions: string[] = []) {}

  async listReferencedVersions(): Promise<Set<string>> {
    return new Set(this.versions);
  }
}

const materialPayload = JSON.stringify([
  {
    id: "line-1",
    lineText: "空山新雨後",
    title: "山居秋暝",
    author: "王維",
    dynasty: "唐",
    lineLength: 5,
    sourceName: "test-pack",
    sourceTier: "secondary"
  }
]);
const materialBytes = new TextEncoder().encode(materialPayload);
const materialHash = "a".repeat(64);

function manifest(): LegacyPackManifest {
  return {
    format: "legacy-single-file",
    version: "2026.2",
    files: [
      {
        path: "materials.json",
        size: materialBytes.byteLength,
        sha256: materialHash
      }
    ]
  };
}

describe("DataPackService", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("binds the global browser fetch before storing it", async () => {
    const strictFetch = vi.fn(function (this: typeof globalThis) {
      if (this !== globalThis) {
        throw new TypeError("Illegal invocation");
      }
      return Promise.resolve(
        new Response(JSON.stringify(manifest()), { status: 200 })
      );
    });
    vi.stubGlobal("fetch", strictFetch);
    const service = new DataPackService({ storage: new MemoryPackStorage() });

    await expect(service.checkForUpdate()).resolves.toMatchObject({
      available: true
    });
    expect(strictFetch).toHaveBeenCalledOnce();
  });

  it("accepts manifests whose declared total exceeds the retired 50MB limit", async () => {
    const storage = new MemoryPackStorage();
    const fetchImpl = vi.fn(async () => new Response("[]"));
    const service = new DataPackService({
      storage,
      fetchImpl,
      sha256: async () => materialHash
    });

    const largeManifest: DataPackManifest = {
      format: "legacy-single-file",
      version: "large",
      totalSize: 60 * 1024 * 1024,
      files: [
        {
          path: "materials.json",
          size: materialBytes.byteLength,
          sha256: materialHash
        }
      ]
    };

    await expect(service.checkManifest(largeManifest)).resolves.toBeUndefined();
  });

  it("downloads a sharded manifest by validating every catalog and shard", async () => {
    const storage = new MemoryPackStorage();
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/catalogs/allusions.json")) {
        return new Response(JSON.stringify({ records: [] }));
      }
      if (url.endsWith("/allusions/core-1.json")) {
        return new Response(JSON.stringify({ records: [] }));
      }
      return new Response("missing", { status: 404 });
    }) as unknown as typeof fetch;
    const service = new DataPackService({
      storage,
      fetchImpl,
      sha256: async () => materialHash
    });
    const sizes = {
      catalog: new TextEncoder().encode(
        JSON.stringify({ records: [] })
      ).byteLength,
      shard: new TextEncoder().encode(JSON.stringify({ records: [] })).byteLength
    };

    await service.downloadUpdate(
      {
        schemaVersion: 2,
        format: "sharded-v1",
        version: "2026.12.1",
        capabilities: {
          poetry: true,
          allusions: true,
          fullOfflineDownload: true
        },
        catalogs: [
          {
            kind: "allusions",
            path: "catalogs/allusions.json",
            size: sizes.catalog,
            sha256: materialHash,
            recordCount: 0
          }
        ],
        shards: [
          {
            id: "allusions-core-1",
            kind: "allusions",
            path: "allusions/core-1.json",
            size: sizes.shard,
            sha256: materialHash,
            contentHash: materialHash,
            coverage: ["core"]
          }
        ]
      },
      { fullOffline: true }
    );

    expect(await storage.hasVersion("2026.12.1")).toBe(true);
    expect(storage.versions.get("2026.12.1")?.map((file) => file.path)).toEqual([
      "catalogs/allusions.json",
      "allusions/core-1.json"
    ]);
  });

  it("rejects a hash mismatch without replacing the active pack", async () => {
    const storage = new MemoryPackStorage();
    const fetchImpl = vi.fn(
      async () => new Response(materialPayload)
    ) as unknown as typeof fetch;
    const service = new DataPackService({
      storage,
      fetchImpl,
      sha256: async () => "different"
    });

    await expect(service.downloadUpdate(manifest())).rejects.toBeInstanceOf(DataPackHashError);
    expect(await storage.getCurrentVersion()).toBe("2026.1");
    expect(await storage.hasVersion("2026.2")).toBe(false);
  });

  it("stages a valid update and activates it only on explicit confirmation", async () => {
    const storage = new MemoryPackStorage();
    const fetchImpl = vi.fn(
      async () => new Response(materialPayload)
    ) as unknown as typeof fetch;
    const service = new DataPackService({
      storage,
      fetchImpl,
      sha256: async () => materialHash
    });

    await service.downloadUpdate(manifest());

    expect(await storage.hasVersion("2026.2")).toBe(true);
    expect(await storage.getCurrentVersion()).toBe("2026.1");

    await service.activateUpdate(manifest());
    expect(await storage.getCurrentVersion()).toBe("2026.2");
  });

  it("rejects a hash-valid pack whose material content is structurally invalid", async () => {
    const storage = new MemoryPackStorage();
    const fetchImpl = vi.fn(
      async () => new Response('"bad"')
    ) as unknown as typeof fetch;
    const service = new DataPackService({
      storage,
      fetchImpl,
      sha256: async () => materialHash
    });

    await expect(
      service.downloadUpdate({
        ...manifest(),
        files: [
          {
            path: "materials.json",
            size: 5,
            sha256: materialHash
          }
        ]
      })
    ).rejects.toThrow(
      /资料格式/
    );
    expect(await storage.hasVersion("2026.2")).toBe(false);
    expect(await storage.getCurrentVersion()).toBe("2026.1");
  });

  it("recovers completed staged versions after a new service instance loads", async () => {
    const storage = new MemoryPackStorage();
    storage.versions.set("2026.2", [
      { path: "materials.json", bytes: new ArrayBuffer(1) }
    ]);
    const service = new DataPackService({ storage });

    await expect(service.listStagedVersions()).resolves.toEqual(["2026.2"]);
    await service.activateVersion("2026.2");

    expect(await storage.getCurrentVersion()).toBe("2026.2");
    await expect(service.listStagedVersions()).resolves.toEqual([]);
  });

  it("reports used and cleanable space while protecting referenced versions", async () => {
    const storage = new MemoryPackStorage();
    storage.versions.set("2026.2", [
      { path: "allusions.json", bytes: new ArrayBuffer(4) }
    ]);
    storage.versions.set("2026.3", [
      { path: "allusions.json", bytes: new ArrayBuffer(6) }
    ]);
    storage.current = "2026.3";
    const service = new DataPackService({
      storage,
      references: new MemoryReferenceStore(["2026.2"])
    });

    await expect(service.getStorageUsage()).resolves.toMatchObject({
      usedBytes: 10,
      cleanableBytes: 0
    });
    await expect(service.removeVersion("2026.2")).rejects.toThrow(
      /仍被草稿引用/
    );
    await expect(service.removeVersion("2026.3")).rejects.toThrow(
      /当前启用版本/
    );
  });

  it("removes an unreferenced old version after checking project references", async () => {
    const storage = new MemoryPackStorage();
    storage.versions.set("2026.0", [
      { path: "allusions.json", bytes: new ArrayBuffer(3) }
    ]);
    const service = new DataPackService({
      storage,
      references: new MemoryReferenceStore([])
    });

    await service.removeVersion("2026.0");

    expect(await storage.hasVersion("2026.0")).toBe(false);
  });

  it("collects data versions from active, trashed and pinned projects", async () => {
    const database = {
      projects: {
        toArray: async () => [
          {
            dataVersion: "2026.1",
            creationContext: {
              references: [{ dataVersion: "2026.0" }]
            }
          }
        ]
      },
      trashedProjects: {
        toArray: async () => [
          { project: { dataVersion: "2025.12" } }
        ]
      }
    } as unknown as ZhuojuDatabase;
    const references = new DexieDataPackReferenceStore(database);

    await expect(references.listReferencedVersions()).resolves.toEqual(
      new Set(["2026.1", "2026.0", "2025.12"])
    );
  });
});
