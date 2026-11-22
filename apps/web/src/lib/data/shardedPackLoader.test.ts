import { describe, expect, it, vi } from "vitest";

import type { PackFileStorage } from "./packFileStorage.js";
import {
  PackIntegrityError,
  ShardedPackLoader
} from "./shardedPackLoader.js";

const catalogBody = JSON.stringify({ records: [] });
const shardBody = JSON.stringify({
  records: [{ id: "allusion-1", headword: "庄周梦蝶" }]
});
const catalogBytes = new TextEncoder().encode(catalogBody);
const shardBytes = new TextEncoder().encode(shardBody);
const hash = "a".repeat(64);

function manifestFixture() {
  return {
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
        size: catalogBytes.byteLength,
        sha256: hash,
        recordCount: 0
      }
    ],
    shards: [
      {
        id: "allusions-core-1",
        kind: "allusions",
        path: "allusions/core-1.json",
        size: shardBytes.byteLength,
        sha256: hash,
        contentHash: hash,
        coverage: ["core"]
      },
      {
        id: "poetry-tang-2",
        kind: "poetry",
        path: "poetry/tang/2.json",
        size: 2,
        sha256: hash,
        contentHash: hash,
        coverage: ["唐"]
      }
    ]
  };
}

class MemoryStorage implements PackFileStorage {
  files = new Map<string, ArrayBuffer>();

  async read(version: string, path: string): Promise<ArrayBuffer | null> {
    return this.files.get(`${version}:${path}`) ?? null;
  }

  async write(
    version: string,
    path: string,
    bytes: ArrayBuffer
  ): Promise<void> {
    this.files.set(`${version}:${path}`, bytes);
  }

  async list() {
    return [];
  }

  async markAccessed(): Promise<void> {}

  async removeVersion(version: string): Promise<void> {
    for (const key of this.files.keys()) {
      if (key.startsWith(`${version}:`)) {
        this.files.delete(key);
      }
    }
  }
}

function createLoader(
  overrides: {
    storage?: MemoryStorage;
    sha256?: (bytes: ArrayBuffer) => Promise<string>;
  } = {}
) {
  const storage = overrides.storage ?? new MemoryStorage();
  const fetchImpl = vi.fn<typeof fetch>(async (input) => {
    const url = String(input);
    if (url.endsWith("/latest.json")) {
      return Response.json(manifestFixture());
    }
    if (url.endsWith("/catalogs/allusions.json")) {
      return new Response(catalogBody);
    }
    if (url.endsWith("/allusions/core-1.json")) {
      return new Response(shardBody);
    }
    return new Response("missing", { status: 404 });
  });
  const loader = new ShardedPackLoader({
    manifestUrl: "/data-packs/latest.json",
    storage,
    fetchImpl,
    sha256: overrides.sha256 ?? (async () => hash)
  });
  return { loader, storage, fetchImpl };
}

describe("ShardedPackLoader", () => {
  it("fetches a catalog and requested shard while leaving other shards untouched", async () => {
    const { loader, storage, fetchImpl } = createLoader();

    await loader.loadManifest();
    await loader.loadCatalog("allusions");
    await loader.loadJsonShard("allusions-core-1");

    const requestedUrls = fetchImpl.mock.calls.map(([input]) => String(input));
    expect(
      requestedUrls.some((url) => url.endsWith("/poetry/tang/2.json"))
    ).toBe(false);
    expect(await storage.read("2026.12.1", "allusions/core-1.json")).not
      .toBeNull();
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it("deduplicates concurrent requests for the same shard", async () => {
    const { loader, fetchImpl } = createLoader();
    await loader.loadManifest();

    await Promise.all([
      loader.loadJsonShard("allusions-core-1"),
      loader.loadJsonShard("allusions-core-1")
    ]);

    expect(
      fetchImpl.mock.calls.filter(([input]) =>
        String(input).endsWith("/allusions/core-1.json")
      )
    ).toHaveLength(1);
  });

  it("does not cache a shard whose hash is invalid", async () => {
    const storage = new MemoryStorage();
    const { loader } = createLoader({
      storage,
      sha256: async () => "b".repeat(64)
    });
    await loader.loadManifest();

    await expect(loader.loadJsonShard("allusions-core-1")).rejects.toBeInstanceOf(
      PackIntegrityError
    );
    expect(await storage.read("2026.12.1", "allusions/core-1.json")).toBeNull();
  });

  it("reports missing shards without downloading them", async () => {
    const { loader, fetchImpl } = createLoader();
    await loader.loadManifest();

    expect(await loader.resolveMissingShards()).toEqual([
      "allusions-core-1",
      "poetry-tang-2"
    ]);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
