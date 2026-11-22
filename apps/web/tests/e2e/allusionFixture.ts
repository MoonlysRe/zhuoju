import { createHash } from "node:crypto";

import type { Page } from "@playwright/test";

import { createQijueProject } from "./testProject";

export const allusionPackVersion = "2026.11.22-e2e";
export const installedPoetryVersion = "2026.11.22-poetry-e2e";
export const allusionId = "allusion-zhuangzhou-mengdie";
export const allusionShardId = "allusions-00001";
export const allusionShardPath = "allusions/shard-00001.json";

const poetryMaterial = {
  id: "e2e-autumn-line",
  lineText: "秋色满江天欲暮",
  title: "秋江",
  author: "测试作者",
  dynasty: "唐",
  lineLength: 7,
  sourceName: "确定性测试语料",
  sourceTier: "secondary"
};

const allusionCatalog = {
  records: [
    {
      id: allusionId,
      headword: "庄周梦蝶",
      aliases: ["梦蝶"],
      category: "人物",
      summary: "写梦境、变化与物我难分。",
      literalMeaning: "庄周梦中化为蝴蝶。",
      extendedMeaning: "常用来写梦境与身世之感。",
      themes: ["梦", "变化"],
      emotions: ["惘然"],
      scenes: ["夜"],
      sourceName: "庄子",
      sourceUrl:
        "https://ctext.org/zhuangzi/adjustment-of-controversies/zh",
      sourceTier: "primary",
      status: "verified",
      creationMethod: "human_verified",
      dataVersion: allusionPackVersion,
      shardId: allusionShardId
    }
  ]
};

const allusionDetail = {
  records: [
    {
      ...allusionCatalog.records[0],
      origin: {
        originalText: "昔者庄周梦为胡蝶，栩栩然胡蝶也。",
        sourceTitle: "齐物论",
        sourceName: "庄子",
        author: "庄周",
        dynasty: "先秦",
        sourceUrl:
          "https://ctext.org/zhuangzi/adjustment-of-controversies/zh",
        sourceTier: "primary",
        sourceHash: "a".repeat(64),
        verifiedAt: "2026-11-22T00:00:00Z",
        dataVersion: allusionPackVersion
      },
      examples: [
        {
          text: "庄周梦胡蝶，胡蝶为庄周。",
          title: "古风",
          author: "李白",
          dynasty: "唐",
          sourceName: "全唐诗",
          sourceUrl: "https://example.org/li-bai-gu-feng"
        }
      ],
      relatedIds: [],
      confusableIds: []
    }
  ]
};

function jsonBytes(value: unknown): Buffer {
  return Buffer.from(JSON.stringify(value));
}

function hashedEntry(path: string, bytes: Buffer) {
  return {
    path,
    size: bytes.byteLength,
    sha256: createHash("sha256").update(bytes).digest("hex")
  };
}

export async function mockAllusionFixturePack(page: Page): Promise<void> {
  const poetryBytes = jsonBytes({ records: [poetryMaterial] });
  const catalogBytes = jsonBytes(allusionCatalog);
  const detailBytes = jsonBytes(allusionDetail);
  const poetryEntry = {
    ...hashedEntry("catalogs/poetry.json", poetryBytes),
    kind: "poetry" as const,
    recordCount: 1
  };
  const allusionEntry = {
    ...hashedEntry("catalogs/allusions.json", catalogBytes),
    kind: "allusions" as const,
    recordCount: 1
  };
  const shardEntry = {
    ...hashedEntry(allusionShardPath, detailBytes),
    id: allusionShardId,
    kind: "allusions" as const,
    contentHash: createHash("sha256").update(detailBytes).digest("hex"),
    coverage: ["人物"]
  };
  const manifest = {
    format: "sharded-v1",
    schemaVersion: 2,
    version: allusionPackVersion,
    totalSize:
      poetryBytes.byteLength + catalogBytes.byteLength + detailBytes.byteLength,
    capabilities: {
      poetry: true,
      allusions: true,
      fullOfflineDownload: true
    },
    catalogs: [poetryEntry, allusionEntry],
    shards: [shardEntry]
  };

  await page.route("**/data-packs/latest.json", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(manifest)
    });
  });
  const files = [
    [poetryEntry.path, poetryBytes],
    [allusionEntry.path, catalogBytes],
    [shardEntry.path, detailBytes]
  ] as const;
  for (const [path, bytes] of files) {
    await page.route(
      `**/data-packs/${allusionPackVersion}/${path}`,
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: bytes
        });
      }
    );
  }
}

export async function primeInstalledPoetryPack(page: Page): Promise<void> {
  await page.goto("/");
  await page.evaluate(
    async ({ version, payload }) => {
      await navigator.serviceWorker.ready;
      localStorage.setItem("zhuoju.dataPack.activeVersion", version);
      const cache = await caches.open(`zhuoju-pack-${version}`);
      await cache.put(
        new Request(`/data-packs/${version}/materials.json`),
        new Response(payload, {
          headers: { "Content-Type": "application/json" }
        })
      );
    },
    {
      version: installedPoetryVersion,
      payload: JSON.stringify([poetryMaterial])
    }
  );
}

export async function prepareAllusionProject(page: Page): Promise<string> {
  await mockAllusionFixturePack(page);
  await primeInstalledPoetryPack(page);
  await createQijueProject(page);
  return page.url();
}
