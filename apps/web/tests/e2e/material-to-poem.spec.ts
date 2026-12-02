import { expect, test } from "@playwright/test";

import { poetryLoadedMessage } from "./packExpectations";
import { stubBundledPack, stubPackMaterials } from "./packFixture";
import { collectPageErrors, createQijueProject } from "./testProject";

test("loads local poetry materials and keeps web evidence separate", async ({
  page
}) => {
  await stubBundledPack(page);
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
    page.getByText(poetryLoadedMessage(stubPackMaterials.length), { exact: true })
  ).toBeVisible({ timeout: 30_000 });
  await expect(
    page.getByText("AI 联想不会被冒充为古籍原文", { exact: false })
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "检索本地材料" })).toBeVisible();
  await page.getByLabel("关键词").fill("深夜搬走后舍不得旧居的雨声");
  await page.getByRole("button", { name: "试搜“雨”", exact: true }).click();
  await expect(page.getByLabel("关键词")).toHaveValue("雨");
  await page.getByLabel("关键词").fill("空山新雨后");
  await expect(page.getByRole("heading", { name: "山居秋暝" })).toBeVisible();
  await page.getByRole("button", { name: /^加入《.*》$/ }).click();
  await expect(
    page.getByText(/已将“空山新雨后”加入/)
  ).toBeVisible();
  await expect(
    page.locator(".local-search-panel").getByText("空山新雨后", { exact: true })
  ).toBeVisible();
  await page.getByLabel("关键词").fill("");
  await page.getByRole("button", { name: "浏览样例" }).click();
  await expect(page.locator(".local-search-panel .material-card").first()).toBeVisible();
  await page.getByText("DeepSeek 联网搜索").click();
  await page.getByLabel("查询").fill("秋江 归雁");
  await page.getByRole("button", { name: "请求 DeepSeek 搜索" }).click();
  await expect(page.getByText("秋江古诗材料")).toBeVisible();
  await expect(
    page
      .locator(".web-evidence-dialog")
      .getByText("待核实网页线索", { exact: true })
  ).toBeVisible();
  expect(deepSeekBody).toEqual({ query: "秋江 归雁", limit: 8 });
  expect(searchKeyHeader).toBeUndefined();

  await page.goto(workspaceUrl);
  await expect(page.getByLabel("第 1 句，七言")).toHaveValue("秋色满江天欲暮");
  const disclosure = page.getByTestId("workspace-context-disclosure");
  await expect(disclosure).toHaveCount(0);
  await page.getByTestId("workspace-context-summary").click();
  await expect(disclosure).toBeVisible();
  await expect(page.getByText("空山新雨后", { exact: true })).toBeVisible();
  await expect(
    disclosure.getByRole("heading", { name: "本地古句" })
  ).toBeVisible();
  await expect(
    disclosure.getByRole("heading", { name: "AI 联想" })
  ).toBeVisible();
  await page.getByRole("button", { name: /第 1 句：试个写法/ }).click();
  const trial = page.getByRole("dialog", { name: "诗稿试读" });
  await trial.getByText("本诗收藏的材料", { exact: true }).click();
  await expect(trial.getByText("空山新雨后", { exact: true })).toBeVisible();
  await expect(trial.getByRole("link", { name: "查看来源" }))
    .toHaveAttribute("href", "https://example.org/shangju-qiuming");
  await expect(page.getByLabel("第 1 句，七言")).toHaveValue("秋色满江天欲暮");
  expect(pageErrors).toEqual([]);
});
