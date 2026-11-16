import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

const lines = [
  "秋色满江天欲暮",
  "孤帆一片日边来",
  "长风吹起芦花雪",
  "归雁声声入客怀"
];

test("exports an annotated PNG poem card", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "跳过，按入门开始" }).click();
  await page.getByLabel("题意、笔记或已有草稿").fill(lines.join("\n"));
  await page.getByRole("button", { name: "整理为创作简报" }).click();
  await page.getByRole("button", { name: "采用七绝建议" }).click();
  await page.getByRole("button", { name: "确认并进入工作台" }).click();
  await expect(page.getByRole("heading", { name: "创作工作台" })).toBeVisible();

  await page.getByRole("button", { name: "PNG 诗笺" }).click();
  const dialog = page.getByRole("dialog", { name: "PNG 诗笺" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/来源声明/)).toBeVisible();
  await dialog.getByLabel("匿名署名").fill("松窗");

  const downloadPromise = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "下载 PNG" }).click();
  const download = await downloadPromise;
  const path = await download.path();
  expect(path).not.toBeNull();
  const bytes = await readFile(path!);
  expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
});
