import { expect, test } from "@playwright/test";

import { collectPageErrors, createQijueProject } from "./testProject";

test("shows the formal corpus blocker without fabricating material cards", async ({
  page
}) => {
  let deepSeekBody: Record<string, unknown> | null = null;
  let searchKeyHeader: string | undefined;
  await page.route("**/v1/evidence", async (route) => {
    deepSeekBody = route.request().postDataJSON() as Record<string, unknown>;
    searchKeyHeader = route.request().headers()["x-search-key"];
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        data: {
          provider: "deepseek",
          mode: "web_search",
          items: [
            {
              title: "秋江古诗材料",
              excerpt: "页面整理了秋江、归舟和归雁的传统意象。",
              url: "https://example.org/autumn-river",
              retrievedAt: "2026-11-17T00:00:00Z",
              domain: "example.org",
              sourceTier: "web",
              siteName: "测试资料站",
              authority: 3,
              relevanceScore: 2.4
            }
          ]
        }
      })
    });
  });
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
  await page.getByText("DeepSeek 联网搜索").click();
  await page.getByLabel("查询").fill("秋江 归雁");
  await page.getByRole("button", { name: "请求 DeepSeek 搜索" }).click();
  await expect(page.getByText("秋江古诗材料")).toBeVisible();
  await expect(page.getByText("待核实网页线索", { exact: true })).toBeVisible();
  expect(deepSeekBody).toEqual({ query: "秋江 归雁", limit: 8 });
  expect(searchKeyHeader).toBeUndefined();

  await page.goto(workspaceUrl);
  await expect(page.getByLabel("第 1 句，七言")).toHaveValue("秋色满江天欲暮");
  expect(pageErrors).toEqual([]);
});
