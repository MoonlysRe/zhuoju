import { expect, test } from "@playwright/test";

import { createQijueProject } from "./testProject";

test("remains editable offline and sends no BYOK request without a key", async ({
  context,
  page
}) => {
  let assistRequests = 0;
  page.on("request", (request) => {
    if (request.url().includes("/v1/assist/")) {
      assistRequests += 1;
    }
  });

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
  await page.getByRole("button", { name: "请求局部候选" }).click();

  await expect(
    page.getByRole("alert").getByText("请填写当前页面的模型 Key，并确认诗体。")
  ).toBeVisible();
  expect(assistRequests).toBe(0);
  await expect(page.getByLabel("第 1 句，七言")).toHaveValue("秋色满江天欲晚");
  await expect(page.getByRole("heading", { name: "格律与韵书" })).toBeVisible();
});
