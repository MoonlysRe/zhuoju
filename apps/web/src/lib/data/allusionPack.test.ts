import { describe, expect, it, vi } from "vitest";

import type { PackFileStorage } from "./packFileStorage.js";
import { loadBundledAllusions } from "./allusionPack.js";

const hash = "a".repeat(64);
const catalogBody = JSON.stringify({
  records: [
    {
      id: "allusion-1",
      headword: "庄周梦蝶",
      aliases: ["梦蝶"],
      summary: "写梦与物我难分。",
      themes: ["梦"],
      emotions: ["惘然"],
      scenes: ["夜"],
      status: "verified",
      creationMethod: "human_verified",
      dataVersion: "test-v1",
      shardId: "allusions-00001"
    }
  ]
});
const shardBody = JSON.stringify({
  records: [
    {
      id: "allusion-1",
      headword: "庄周梦蝶",
      aliases: ["梦蝶"],
      summary: "写梦与物我难分。",
      themes: ["梦"],
      emotions: ["惘然"],
      scenes: ["夜"],
      status: "verified",
      creationMethod: "human_verified",
      dataVersion: "test-v1",
      shardId: "allusions-00001",
      origin: {
        originalText: "庄周梦为胡蝶。",
        sourceName: "庄子",
        sourceUrl: "https://example.org/zhuangzi",
        sourceTier: "primary",
        sourceHash: hash,
        verifiedAt: "2026-11-22T00:00:00Z",
        dataVersion: "test-v1"
      },
      examples: [{ text: "庄周梦胡蝶。" }]
    }
  ]
});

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

function shardedFetch() {
  return vi.fn<typeof fetch>(async (input) => {
    const url = String(input);
    if (url.endsWith("/data-packs/latest.json")) {
      return Response.json({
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
            size: new TextEncoder().encode(catalogBody).byteLength,
            sha256: hash,
            recordCount: 1
          }
        ],
        shards: [
          {
            id: "allusions-00001",
            kind: "allusions",
            path: "allusions/shard-00001.json",
            size: new TextEncoder().encode(shardBody).byteLength,
            sha256: hash,
            contentHash: hash,
            coverage: ["人物"]
          }
        ]
      });
    }
    if (url.endsWith("/catalogs/allusions.json")) {
      return new Response(catalogBody);
    }
    if (url.endsWith("/allusions/shard-00001.json")) {
      return new Response(shardBody);
    }
    return new Response("missing", { status: 404 });
  });
}

describe("loadBundledAllusions", () => {
  it("loads the allusion catalog and hydrates detail only on demand", async () => {
    const fetchImpl = shardedFetch();
    const pack = await loadBundledAllusions({
      fetchImpl,
      storage: new MemoryStorage(),
      sha256: async () => hash
    });

    expect(pack.records).toHaveLength(1);
    expect(
      fetchImpl.mock.calls.some(([input]) =>
        String(input).endsWith("/allusions/shard-00001.json")
      )
    ).toBe(false);

    await expect(pack.loadDetails("allusion-1")).resolves.toMatchObject({
      origin: { sourceName: "庄子" }
    });
  });

  it("reuses the cached manifest and catalog when the network is unavailable", async () => {
    localStorage.clear();
    const storage = new MemoryStorage();
    await loadBundledAllusions({
      fetchImpl: shardedFetch(),
      storage,
      sha256: async () => hash
    });

    const offlineFetch = vi.fn<typeof fetch>(async () => {
      throw new TypeError("offline");
    });
    const cached = await loadBundledAllusions({
      fetchImpl: offlineFetch,
      storage,
      sha256: async () => hash
    });

    expect(cached.records).toHaveLength(1);
    expect(cached.records[0]?.headword).toBe("庄周梦蝶");
  });

  it("returns an empty allusion set for a legacy pack", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      Response.json({
        version: "legacy",
        files: [{ path: "materials.json", size: 2, sha256: hash }]
      })
    );

    const pack = await loadBundledAllusions({
      fetchImpl,
      storage: new MemoryStorage(),
      sha256: async () => hash
    });

    expect(pack.records).toEqual([]);
    await expect(pack.loadDetails("missing")).rejects.toThrow(/未找到/);
  });
});
