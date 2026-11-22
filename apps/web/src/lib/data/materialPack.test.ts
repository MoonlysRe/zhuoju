import { afterEach, describe, expect, it, vi } from "vitest";

import {
  loadBundledMaterials,
  resolveMaterialDataVersion
} from "./materialPack.js";

const legacyHash = "a".repeat(64);

describe("loadBundledMaterials", () => {
  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  it("uses the activated data-pack version for new projects", async () => {
    localStorage.setItem("zhuoju.dataPack.activeVersion", "offline-v2");
    const fetchImpl = vi.fn<typeof fetch>();

    await expect(resolveMaterialDataVersion(fetchImpl)).resolves.toBe(
      "offline-v2"
    );
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("loads a legacy materials.json through the existing adapter", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.endsWith("/data-packs/2026.11.21.2/materials.json")) {
        return new Response(
          JSON.stringify([
            {
              id: "legacy-line",
              lineText: "空山新雨後",
              title: "山居秋暝",
              author: "王維",
              dynasty: "唐",
              lineLength: 5,
              sourceName: "legacy",
              sourceTier: "secondary"
            }
          ])
        );
      }
      return new Response("missing", { status: 404 });
    });

    const pack = await loadBundledMaterials({
      fetchImpl,
      preferredVersion: "2026.11.21.2"
    });

    expect(pack.format).toBe("legacy-single-file");
    expect(pack.materials[0]?.id).toBe("legacy-line");
  });

  it("loads a sharded poetry catalog without requesting every shard", async () => {
    const hash = "a".repeat(64);
    const catalog = JSON.stringify({
      records: [
        {
          id: "catalog-line",
          lineText: "二月春風似剪刀",
          searchText: "二月春风似剪刀",
          title: "詠柳",
          author: "賀知章",
          dynasty: "唐",
          lineLength: 7,
          sourceName: "sharded",
          sourceTier: "secondary"
        }
      ]
    });
    const fetchImpl = vi.fn<typeof fetch>(async (input) => {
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
              kind: "poetry",
              path: "catalogs/poetry.json",
              size: new TextEncoder().encode(catalog).byteLength,
              sha256: hash,
              recordCount: 1
            }
          ],
          shards: [
            {
              id: "poetry-tang-1",
              kind: "poetry",
              path: "poetry/tang/1.json",
              size: 2,
              sha256: hash,
              contentHash: hash,
              coverage: ["唐"]
            }
          ]
        });
      }
      if (url.endsWith("/data-packs/2026.12.1/catalogs/poetry.json")) {
        return new Response(catalog);
      }
      return new Response("missing", { status: 404 });
    });

    const pack = await loadBundledMaterials({ fetchImpl });

    expect(pack.format).toBe("sharded-v1");
    expect(pack.materials[0]?.id).toBe("catalog-line");
    expect(
      fetchImpl.mock.calls.some(([input]) =>
        String(input).endsWith("/poetry/tang/1.json")
      )
    ).toBe(false);
  });

  it("falls back to the bundled manifest version and then none", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      new Response(
        JSON.stringify({
          version: "bundled-v3",
          files: []
        }),
        { status: 200 }
      )
    );

    await expect(resolveMaterialDataVersion(fetchImpl)).resolves.toBe(
      "bundled-v3"
    );

    fetchImpl.mockRejectedValueOnce(new Error("offline"));
    await expect(resolveMaterialDataVersion(fetchImpl)).resolves.toBe("none");
  });

  it("does not probe the network for a version while offline", async () => {
    const descriptor = Object.getOwnPropertyDescriptor(
      globalThis.navigator,
      "onLine"
    );
    Object.defineProperty(globalThis.navigator, "onLine", {
      configurable: true,
      value: false
    });
    const fetchImpl = vi.fn<typeof fetch>();

    try {
      await expect(resolveMaterialDataVersion(fetchImpl)).resolves.toBe("none");
      expect(fetchImpl).not.toHaveBeenCalled();
    } finally {
      if (descriptor) {
        Object.defineProperty(globalThis.navigator, "onLine", descriptor);
      }
    }
  });

  it("binds the global browser fetch before loading the bundled pack", async () => {
    const strictFetch = vi.fn(function (
      this: typeof globalThis,
      input: RequestInfo | URL
    ) {
      if (this !== globalThis) {
        throw new TypeError("Illegal invocation");
      }
      const url = String(input);
      if (url.endsWith("/data-packs/latest.json")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              version: "2026.11.21",
              files: [
                { path: "materials.json", size: 1, sha256: legacyHash }
              ]
            })
          )
        );
      }
      return Promise.resolve(
        new Response(
          JSON.stringify([
            {
              id: "line-1",
              lineText: "空山新雨後",
              title: "山居秋暝",
              author: "王維",
              dynasty: "唐",
              lineLength: 5,
              sourceName: "test",
              sourceTier: "secondary"
            }
          ])
        )
      );
    });
    vi.stubGlobal("fetch", strictFetch);

    const pack = await loadBundledMaterials();

    expect(pack.materials).toHaveLength(1);
    expect(strictFetch).toHaveBeenCalledTimes(2);
  });

  it("loads the published material file and preserves secondary source tiers", async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/data-packs/latest.json")) {
        return new Response(
          JSON.stringify({
            version: "2026.11.21",
            files: [
              {
                path: "materials.json",
                size: 20,
                sha256: legacyHash
              }
            ]
          }),
          { status: 200 }
        );
      }
      if (url.endsWith("/data-packs/2026.11.21/materials.json")) {
        return new Response(
          JSON.stringify([
            {
              id: "line-1",
              lineText: "二月春風似剪刀",
              searchText: "二月春风似剪刀",
              title: "詠柳",
              author: "賀知章",
              dynasty: "唐",
              lineLength: 7,
              sourceName: "palemoky/chinese-poetry@fixed",
              sourceTier: "secondary"
            }
          ]),
          { status: 200 }
        );
      }
      return new Response("missing", { status: 404 });
    }) as unknown as typeof fetch;

    const pack = await loadBundledMaterials({ fetchImpl });

    expect(pack.version).toBe("2026.11.21");
    expect(pack.materials).toHaveLength(1);
    expect(pack.materials[0]).toMatchObject({
      lineText: "二月春風似剪刀",
      searchText: "二月春风似剪刀",
      sourceTier: "secondary"
    });
  });

  it("prefers an activated offline pack over a network request", async () => {
    localStorage.setItem("zhuoju.dataPack.activeVersion", "offline-v1");
    const originalCaches = globalThis.caches;
    Object.defineProperty(globalThis, "caches", {
      configurable: true,
      value: {
        match: vi.fn(async () =>
          new Response(
            JSON.stringify([
              {
                id: "cached-line",
                lineText: "空山新雨後",
                searchText: "空山新雨后",
                title: "山居秋暝",
                author: "王維",
                dynasty: "唐",
                lineLength: 5,
                sourceName: "paletted/offline",
                sourceTier: "secondary"
              }
            ]),
            { status: 200 }
          )
        )
      }
    });
    const fetchImpl = vi.fn<typeof fetch>();

    try {
      const pack = await loadBundledMaterials({ fetchImpl });

      expect(pack.version).toBe("offline-v1");
      expect(pack.materials[0]?.id).toBe("cached-line");
      expect(fetchImpl).not.toHaveBeenCalled();
    } finally {
      localStorage.removeItem("zhuoju.dataPack.activeVersion");
      Object.defineProperty(globalThis, "caches", {
        configurable: true,
        value: originalCaches
      });
    }
  });

  it("loads a cached sharded poetry catalog without a network request", async () => {
    localStorage.setItem("zhuoju.dataPack.activeVersion", "2026.11.22");
    const originalCaches = globalThis.caches;
    const cachedCatalog = {
      records: [
        {
          id: "cached-sharded-line",
          lineText: "空山新雨後",
          searchText: "空山新雨后",
          title: "山居秋暝",
          author: "王維",
          dynasty: "唐",
          lineLength: 5,
          sourceName: "sharded-cache",
          sourceTier: "secondary"
        }
      ]
    };
    Object.defineProperty(globalThis, "caches", {
      configurable: true,
      value: {
        match: vi.fn(async (input: RequestInfo | URL) => {
          const url = String(input);
          return url.endsWith(
            "/data-packs/2026.11.22/catalogs/poetry.json"
          )
            ? Response.json(cachedCatalog)
            : undefined;
        })
      }
    });
    const fetchImpl = vi.fn<typeof fetch>();

    try {
      const pack = await loadBundledMaterials({ fetchImpl });

      expect(pack.format).toBe("sharded-v1");
      expect(pack.version).toBe("2026.11.22");
      expect(pack.availability).toMatchObject({
        kind: "installed",
        offlineReady: true
      });
      expect(pack.materials[0]?.id).toBe("cached-sharded-line");
      expect(fetchImpl).not.toHaveBeenCalled();
    } finally {
      localStorage.removeItem("zhuoju.dataPack.activeVersion");
      Object.defineProperty(globalThis, "caches", {
        configurable: true,
        value: originalCaches
      });
    }
  });

  it("loads the data version recorded by the current project", async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/data-packs/2026.11.21/materials.json")) {
        return new Response(
          JSON.stringify([
            {
              id: "project-old-line",
              lineText: "旧時月色",
              searchText: "旧时月色",
              title: "舊題",
              author: "測試",
              dynasty: "宋",
              lineLength: 5,
              sourceName: "project-version-pack",
              sourceTier: "secondary"
            }
          ]),
          { status: 200 }
        );
      }
      return new Response("missing", { status: 404 });
    }) as unknown as typeof fetch;

    const pack = await loadBundledMaterials({
      preferredVersion: "2026.11.21",
      fetchImpl
    });

    expect(pack.version).toBe("2026.11.21");
    expect(pack.requestedVersion).toBe("2026.11.21");
    expect(pack.materials[0]?.id).toBe("project-old-line");
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("falls back explicitly when a project data version is unavailable", async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/data-packs/2026.10/materials.json")) {
        return new Response("missing", { status: 404 });
      }
      if (url.endsWith("/data-packs/latest.json")) {
        return new Response(
          JSON.stringify({
            version: "2026.11.21.2",
            files: [
              {
                path: "materials.json",
                size: 1,
                sha256: legacyHash
              }
            ]
          }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify([
          {
            id: "current-line",
            lineText: "空山新雨後",
            title: "山居秋暝",
            author: "王維",
            dynasty: "唐",
            lineLength: 5,
            sourceName: "current-pack",
            sourceTier: "secondary"
          }
        ]),
        { status: 200 }
      );
    }) as unknown as typeof fetch;

    const pack = await loadBundledMaterials({
      preferredVersion: "2026.10",
      fetchImpl
    });

    expect(pack.version).toBe("2026.11.21.2");
    expect(pack.requestedVersion).toBe("2026.10");
    expect(pack.fallbackReason).toMatch(/2026\.10/);
    expect(pack.materials[0]?.id).toBe("current-line");
  });
});
