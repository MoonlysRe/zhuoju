import { afterEach, describe, expect, it } from "vitest";

import {
  createPackFileStorage,
  type PackFileMetadata,
  type PackFileMetadataStore
} from "./packFileStorage.js";

class MemoryMetadataStore implements PackFileMetadataStore {
  records = new Map<string, PackFileMetadata>();

  async recordFile(record: PackFileMetadata): Promise<void> {
    this.records.set(record.key, record);
  }

  async listFiles(version: string): Promise<PackFileMetadata[]> {
    return [...this.records.values()]
      .filter((record) => record.version === version)
      .sort((left, right) => left.path.localeCompare(right.path));
  }

  async markAccessed(
    version: string,
    path: string,
    at: string
  ): Promise<void> {
    const record = this.records.get(`${version}:${path}`);
    if (record) {
      this.records.set(record.key, { ...record, lastAccessedAt: at });
    }
  }

  async removeVersion(version: string): Promise<void> {
    for (const [key, record] of this.records) {
      if (record.version === version) {
        this.records.delete(key);
      }
    }
  }
}

class MemoryCache {
  entries = new Map<string, Response>();

  async put(request: RequestInfo | URL, response: Response): Promise<void> {
    this.entries.set(String(request), response.clone());
  }

  async match(request: RequestInfo | URL): Promise<Response | undefined> {
    return this.entries.get(String(request))?.clone();
  }

  async delete(request: RequestInfo | URL): Promise<boolean> {
    return this.entries.delete(String(request));
  }
}

class MemoryCacheStorage {
  caches = new Map<string, MemoryCache>();

  async open(name: string): Promise<MemoryCache> {
    const cache = this.caches.get(name) ?? new MemoryCache();
    this.caches.set(name, cache);
    return cache;
  }

  async delete(name: string): Promise<boolean> {
    return this.caches.delete(name);
  }
}

afterEach(() => {
  // Memory stores are scoped to each test.
});

describe("pack file storage", () => {
  it("stores and reads one shard without a whole-version install", async () => {
    const metadata = new MemoryMetadataStore();
    const storage = createPackFileStorage({
      cacheStorage: new MemoryCacheStorage() as unknown as CacheStorage,
      metadata,
      now: () => "2026-11-22T00:00:00.000Z"
    });
    const bytes = new TextEncoder().encode("{}").buffer;

    await storage.write("v1", "poetry/tang/1.json", bytes);

    expect(await storage.read("v1", "poetry/tang/1.json")).toEqual(bytes);
    expect(await storage.list("v1")).toEqual([
      expect.objectContaining({
        version: "v1",
        path: "poetry/tang/1.json",
        size: 2,
        lastAccessedAt: "2026-11-22T00:00:00.000Z"
      })
    ]);
  });

  it("removes only the selected version", async () => {
    const metadata = new MemoryMetadataStore();
    const cacheStorage = new MemoryCacheStorage();
    const storage = createPackFileStorage({
      cacheStorage: cacheStorage as unknown as CacheStorage,
      metadata
    });
    await storage.write("v1", "a.json", new ArrayBuffer(1));
    await storage.write("v2", "a.json", new ArrayBuffer(1));

    await storage.removeVersion("v1");

    expect(await storage.read("v1", "a.json")).toBeNull();
    expect(await storage.read("v2", "a.json")).not.toBeNull();
    expect(await storage.list("v1")).toEqual([]);
  });

  it("rejects unsafe paths before touching cache or metadata", async () => {
    const metadata = new MemoryMetadataStore();
    const storage = createPackFileStorage({
      cacheStorage: new MemoryCacheStorage() as unknown as CacheStorage,
      metadata
    });

    await expect(
      storage.write("v1", "../outside.json", new ArrayBuffer(1))
    ).rejects.toThrow(/path/i);
    expect(metadata.records.size).toBe(0);
  });
});
