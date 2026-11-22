import type { Page } from "@playwright/test";

/**
 * Deterministic sharded pack for browser tests.
 *
 * The real bundled pack is hundreds of megabytes, so asserting browser wiring
 * against it would be slow and would break on every data refresh. These stubs
 * keep the suite about behaviour; data volume is covered by the data-pipeline
 * tests and the manual acceptance runs.
 */
export const stubPackVersion = "2026.11.22-e2e";

export const stubPackMaterials = [
  {
    id: "stub-shangju",
    lineText: "空山新雨后",
    title: "山居秋暝",
    author: "王维",
    dynasty: "唐",
    lineLength: 5,
    sourceName: "确定性测试语料",
    sourceTier: "secondary",
    sourceUrl: "https://example.org/shangju-qiuming",
    searchText: "空山新雨后",
    searchTitle: "山居秋暝",
    searchAuthor: "王维"
  },
  {
    id: "stub-qiujiang",
    lineText: "秋色满江天欲暮",
    title: "秋江",
    author: "测试作者",
    dynasty: "唐",
    lineLength: 7,
    sourceName: "确定性测试语料",
    sourceTier: "secondary",
    searchText: "秋色满江天欲暮",
    searchTitle: "秋江",
    searchAuthor: "测试作者"
  },
  {
    id: "stub-guiyan",
    lineText: "长风吹起芦花雪",
    title: "秋江晚望",
    author: "测试作者",
    dynasty: "唐",
    lineLength: 7,
    sourceName: "确定性测试语料",
    sourceTier: "secondary",
    searchText: "长风吹起芦花雪",
    searchTitle: "秋江晚望",
    searchAuthor: "测试作者"
  }
];

const FAKE_HASH = "a".repeat(64);

function stubManifest() {
  return {
    format: "sharded-v1",
    schemaVersion: 2,
    version: stubPackVersion,
    totalSize: 1024,
    capabilities: {
      poetry: true,
      allusions: false,
      fullOfflineDownload: false
    },
    catalogs: [
      {
        kind: "poetry",
        path: "catalogs/poetry.json",
        size: 512,
        sha256: FAKE_HASH,
        recordCount: stubPackMaterials.length
      }
    ],
    shards: [
      {
        id: "poetry-00001",
        kind: "poetry",
        path: "poetry/shard-00001.json",
        size: 512,
        sha256: FAKE_HASH,
        contentHash: FAKE_HASH,
        coverage: ["唐"]
      }
    ]
  };
}

export async function stubBundledPack(page: Page): Promise<void> {
  await page.route("**/data-packs/latest.json", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(stubManifest())
    });
  });
  await page.route("**/data-packs/*/catalogs/poetry.json", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ records: stubPackMaterials })
    });
  });
  await page.route("**/data-packs/*/catalogs/allusions.json", async (route) => {
    await route.fulfill({
      status: 404,
      contentType: "application/json",
      body: JSON.stringify({ error: "no allusion catalog in the stub pack" })
    });
  });
}
