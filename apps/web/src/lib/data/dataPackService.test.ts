import { describe, expect, it, vi } from "vitest";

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
}

function manifest(): DataPackManifest {
  return {
    version: "2026.2",
    files: [
      {
        path: "corpus.json",
        size: 5,
        sha256: "expected-a"
      }
    ]
  };
}

describe("DataPackService", () => {
  it("rejects a hash mismatch without replacing the active pack", async () => {
    const storage = new MemoryPackStorage();
    const fetchImpl = vi.fn(async () => new Response("wrong")) as unknown as typeof fetch;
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
    const fetchImpl = vi.fn(async () => new Response("hello")) as unknown as typeof fetch;
    const service = new DataPackService({
      storage,
      fetchImpl,
      sha256: async () => "expected-a"
    });

    await service.downloadUpdate(manifest());

    expect(await storage.hasVersion("2026.2")).toBe(true);
    expect(await storage.getCurrentVersion()).toBe("2026.1");

    await service.activateUpdate(manifest());
    expect(await storage.getCurrentVersion()).toBe("2026.2");
  });
});
