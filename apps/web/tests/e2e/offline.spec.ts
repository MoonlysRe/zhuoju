import { expect, test } from "@playwright/test";

import { qijueFormActionLabel } from "./testProject";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

import { prepareAllusionProject } from "./allusionFixture";
import { expectedPackVersion } from "./packExpectations";

const lines = [
  "秋色满江天欲暮",
  "孤帆一片日边来",
  "长风吹起芦花雪",
  "归雁声声入客怀"
];

test("reloads from a first-install shell without an extra online refresh", async ({
  page,
  context
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "琢句" })).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });

  await context.setOffline(true);
  await page.reload();

  await expect(page.getByRole("heading", { name: "琢句" })).toBeVisible();
  await page.getByRole("button", { name: "开始写", exact: true }).click();
  await expect(page.getByLabel("第 1 句，七言")).toBeEditable();
});

test("installs the shell, reloads offline, edits, searches, and checks meter", async ({
  page,
  context
}) => {
  await page.goto("/compose");
  await page.getByRole("button", { name: "跳过，按入门开始" }).click();
  await page.getByLabel("题意、笔记或已有草稿").fill(lines.join("\n"));
  await page.getByRole("button", { name: "整理为创作简报" }).click();
  await page.getByRole("button", { name: qijueFormActionLabel }).click();
  await page.getByRole("button", { name: "确认并进入工作台" }).click();
  await expect(page.getByRole("heading", { name: "创作工作台" })).toBeVisible();
  const projectUrl = page.url();

  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));

  await page.getByRole("link", { name: "资料库" }).click();
  await expect(page.getByRole("heading", { name: "资料库" })).toBeVisible();
  await page.waitForTimeout(100);
  await page.getByRole("link", { name: "创作首页" }).click();
  await expect(page.getByRole("heading", { name: "琢句" })).toBeVisible();

  await context.setOffline(true);
  await page.goto(projectUrl);
  await expect(page.getByRole("heading", { name: "创作工作台" })).toBeVisible();
  await page.getByLabel("第 1 句，七言").fill("秋色满江天欲暮");
  await expect(page.getByLabel("第 1 句，七言")).toHaveValue("秋色满江天欲暮");

  await page.goto("/library");
  await expect(page.getByRole("heading", { name: "资料库" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "检索本地材料" })).toBeVisible();

  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "离线数据更新" })).toBeVisible();
  await expect(page.getByRole("button", { name: "导出文本" })).toBeVisible();

  const textDownloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "导出文本" }).click();
  const textDownload = await textDownloadPromise;
  const textPath = await textDownload.path();
  expect(textPath).not.toBeNull();
  expect(await readFile(textPath!, "utf8")).toContain(lines[0]);

  const jsonDownloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "导出 JSON" }).click();
  const jsonDownload = await jsonDownloadPromise;
  const jsonPath = await jsonDownload.path();
  expect(jsonPath).not.toBeNull();
  const exportedProject = JSON.parse(await readFile(jsonPath!, "utf8")) as {
    lines: Array<{ text: string }>;
    dataVersion: string;
  };
  expect(exportedProject.lines[0]?.text).toBe(lines[0]);
  expect(exportedProject.dataVersion).toBe(expectedPackVersion);

  await page.goto(projectUrl);
  await page.getByRole("button", { name: "格律详情" }).click();
  await expect(page.getByRole("heading", { name: "格律与韵书" })).toBeVisible();
});

test("checks, downloads, and activates a governed data-pack update", async ({
  page
}) => {
  const payload = JSON.stringify([
    {
      id: "mock-update-line",
      lineText: "空山新雨後",
      title: "山居秋暝",
      author: "王維",
      dynasty: "唐",
      lineLength: 5,
      sourceName: "test-pack",
      sourceTier: "secondary"
    }
  ]);
  const bytes = Buffer.from(payload);
  const manifest = {
    version: "test-pack-2026.11",
    files: [
      {
        path: "materials.json",
        size: bytes.byteLength,
        sha256: createHash("sha256").update(bytes).digest("hex")
      }
    ]
  };

  await page.route("**/data-packs/latest.json", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(manifest)
    });
  });
  await page.route("**/data-packs/test-pack-2026.11/materials.json", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: payload
    });
  });

  await page.goto("/settings");
  await page.getByRole("button", { name: "检查数据更新" }).click();
  await expect(page.getByText(/发现数据版本 test-pack-2026\.11/)).toBeVisible();

  await page.getByRole("button", { name: "下载并校验" }).click();
  await expect(
    page.getByText("数据包已下载并通过哈希校验，等待你启用。")
  ).toBeVisible();

  await page.getByRole("button", { name: "启用新数据" }).click();
  await expect(page.getByText("当前版本：test-pack-2026.11")).toBeVisible();
});

test("keeps cached allusion search and details usable offline", async ({
  page,
  context
}) => {
  await prepareAllusionProject(page);
  await page.getByRole("link", { name: "资料库" }).click();
  await page.getByRole("tab", { name: "典故" }).click();
  await page.getByLabel("检索典故").fill("庄周梦蝶");
  await page.getByRole("button", { name: "展开详情" }).click();
  await expect(page.getByText("庄子 · 齐物论", { exact: true })).toBeVisible();

  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await context.setOffline(true);

  await page.goto("/library");
  await expect(page.getByRole("heading", { name: "资料库" })).toBeVisible();
  await page.getByRole("tab", { name: "典故" }).click();
  await page.getByLabel("检索典故").fill("庄周梦蝶");
  await expect(page.getByText("有原典", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "展开详情" }).click();
  await expect(page.getByText("庄子 · 齐物论", { exact: true })).toBeVisible();
});
