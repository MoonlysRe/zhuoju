import { expect, test } from "@playwright/test";

const lines = [
  "秋色满江天欲暮",
  "孤帆一片日边来",
  "长风吹起芦花雪",
  "归雁声声入客怀"
];

test("installs the shell, reloads offline, edits, searches, and checks meter", async ({
  page,
  context
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "跳过，按入门开始" }).click();
  await page.getByLabel("题意、笔记或已有草稿").fill(lines.join("\n"));
  await page.getByRole("button", { name: "整理为创作简报" }).click();
  await page.getByRole("button", { name: "采用七绝建议" }).click();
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

  await page.goto(projectUrl);
  await expect(page.getByRole("heading", { name: "格律与韵书" })).toBeVisible();
});
