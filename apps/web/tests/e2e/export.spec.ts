import { expect, test } from "@playwright/test";

import { qijueFormActionLabel } from "./testProject";
import { readFile } from "node:fs/promises";

const lines = [
  "秋色满江天欲暮",
  "孤帆一片日边来",
  "长风吹起芦花雪",
  "归雁声声入客怀"
];

test("exports the current workspace project as text, JSON, and PNG", async ({
  page
}) => {
  await page.goto("/compose");
  await page.getByRole("button", { name: "跳过，按入门开始" }).click();
  await page.getByLabel("题意、笔记或已有草稿").fill(lines.join("\n"));
  await page.getByRole("button", { name: "整理为创作简报" }).click();
  await page.getByRole("button", { name: qijueFormActionLabel }).click();
  await page.getByRole("button", { name: "确认并进入工作台" }).click();
  await expect(page.getByRole("heading", { name: "创作工作台" })).toBeVisible();

  await page.getByRole("button", { name: "重命名草稿" }).click();
  await page.getByLabel("草稿标题").fill("秋江晚望");
  await page.getByRole("button", { name: "保存标题" }).click();
  await expect(page.getByRole("heading", { name: "秋江晚望" })).toBeVisible();

  await page.getByRole("button", { name: "导出作品" }).click();
  const dialog = page.getByRole("dialog", { name: "导出作品" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/来源声明/)).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "导出文本" })
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "导出完整 JSON" })
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "生成 PNG 诗笺" })
  ).toBeVisible();
  await dialog.getByLabel("匿名署名").fill("松窗");

  const textDownloadPromise = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "导出文本" }).click();
  const textDownload = await textDownloadPromise;
  expect(textDownload.suggestedFilename()).toBe("秋江晚望.txt");
  const textPath = await textDownload.path();
  expect(textPath).not.toBeNull();
  expect(await readFile(textPath!, "utf8")).toContain(lines[0]!);

  const jsonDownloadPromise = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "导出完整 JSON" }).click();
  const jsonDownload = await jsonDownloadPromise;
  expect(jsonDownload.suggestedFilename()).toBe("秋江晚望.json");
  const jsonPath = await jsonDownload.path();
  expect(jsonPath).not.toBeNull();
  const projectJson = JSON.parse(await readFile(jsonPath!, "utf8")) as {
    title: string;
    lines: Array<{ text: string }>;
  };
  expect(projectJson.title).toBe("秋江晚望");
  expect(projectJson.lines[0]?.text).toBe(lines[0]);

  const pngDownloadPromise = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "生成 PNG 诗笺" }).click();
  const pngDownload = await pngDownloadPromise;
  expect(pngDownload.suggestedFilename()).toBe("秋江晚望.png");
  const pngPath = await pngDownload.path();
  expect(pngPath).not.toBeNull();
  const bytes = await readFile(pngPath!);
  expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");

  await expect(dialog.getByText("PNG 诗笺已生成。")).toBeVisible();
});
