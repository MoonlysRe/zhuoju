import { expect, test } from "@playwright/test";

import { collectPageErrors, mockBriefApi } from "./testProject";

test("turns a theme brief into an editable seven-character poem", async ({ page }) => {
  const pageErrors = collectPageErrors(page);
  const idea = "深秋傍晚，在江边送别故人。想写得克制、清冷，避免口号。";

  await mockBriefApi(page, "qijue");
  await page.goto("/compose");
  await page.getByRole("button", { name: "跳过，按入门开始" }).click();
  await page.getByLabel("题意、笔记或已有草稿").fill(idea);
  await page.getByRole("button", { name: "整理为创作简报" }).click();
  await expect(page.getByRole("heading", { name: "确认创作简报" })).toBeVisible();
  await page.getByText("编辑简报字段", { exact: true }).click();
  await page.getByLabel("诗体").selectOption("qijue");
  await page.getByRole("button", { name: "确认并进入工作台" }).click();

  await expect(page.getByRole("heading", { name: "创作工作台" })).toBeVisible();
  await page.getByRole("button", { name: "题意", exact: true }).click();
  const originalInput = page.getByText("原始输入", { exact: true });
  const originalNote = page.getByTestId("workspace-context-scroll").locator(".brief-source-note");
  await expect(originalNote).toBeHidden();
  await originalInput.click();
  await expect(originalNote).toBeVisible();
  await expect(originalNote).toHaveText(idea);
  await expect(page.getByLabel("第 1 句，七言")).toBeEditable();
  await expect(page.getByLabel("第 4 句，七言")).toBeEditable();
  expect(pageErrors).toEqual([]);
});
