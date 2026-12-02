import { expect, test } from "@playwright/test";

test("carries a single starting line into the chosen poem form", async ({ page }) => {
  const firstLine = "秋色满江天欲暮";

  await page.goto("/compose");
  await page.getByRole("button", { name: "跳过，按入门开始" }).click();
  await page.getByLabel("题意、笔记或已有草稿").fill(firstLine);
  await page.getByRole("button", { name: "整理为创作简报" }).click();
  await page.getByText("编辑简报字段", { exact: true }).click();
  await page.getByLabel("诗体").selectOption("qijue");
  await page.getByRole("button", { name: "确认并进入工作台" }).click();

  await expect(page.getByRole("heading", { name: "创作工作台" })).toBeVisible();
  await expect(page.getByLabel("第 1 句，七言")).toHaveValue(firstLine);
  await expect(page.getByLabel("第 2 句，七言")).toHaveValue("");
});
