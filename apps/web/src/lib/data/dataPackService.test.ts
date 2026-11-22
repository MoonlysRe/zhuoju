import { afterEach, describe, expect, it, vi } from "vitest";

import {
  DataPackHashError,
  DataPackService,
  type DataPackManifest,
  type DataPackStorage
} from "./dataPackService.js";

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

function manifest(): DataPackManifest {
  return {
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
});
