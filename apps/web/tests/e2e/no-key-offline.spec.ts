import { expect, test } from "@playwright/test";

import { createQijueProject, openAiPanel } from "./testProject";

test("remains editable offline without browser credentials", async ({
  context,
  page
}) => {
  await createQijueProject(page);
  const workspaceUrl = page.url();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));

  await context.setOffline(true);
  await page.goto(workspaceUrl);
  await expect(page.getByRole("heading", { name: "创作工作台" })).toBeVisible();
  await page.getByLabel("第 1 句，七言").fill("秋色满江天欲晚");
  await openAiPanel(page, { configured: false });
  await expect(page.getByText(/AI 尚未配置/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "请求局部候选" })
  ).toBeDisabled();
  await expect(page.getByLabel("第 1 句，七言")).toHaveValue("秋色满江天欲晚");
  await page.getByRole("button", { name: "格律详情" }).click();
  await expect(page.getByRole("heading", { name: "格律与韵书" })).toBeVisible();
});
