import { expect, test } from "@playwright/test";

import { collectPageErrors, createQijueProject } from "./testProject";

test("shows the formal corpus blocker without fabricating material cards", async ({
  page
}) => {
  const pageErrors = collectPageErrors(page);
  await createQijueProject(page);
  const workspaceUrl = page.url();

  await page.getByRole("link", { name: "资料库" }).click();
  await expect(page.getByRole("heading", { name: "资料库" })).toBeVisible();
  await expect(
    page.getByText("正式离线数据包仍被数据来源与核验任务阻塞", { exact: false })
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "检索本地材料" })).toBeVisible();
  await expect(page.locator(".material-card")).toHaveCount(0);

  await page.goto(workspaceUrl);
  await expect(page.getByLabel("第 1 句，七言")).toHaveValue("秋色满江天欲暮");
  expect(pageErrors).toEqual([]);
});
