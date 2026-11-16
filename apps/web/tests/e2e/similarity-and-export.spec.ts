import { expect, test } from "@playwright/test";

const lines = [
  "秋色满江天欲暮",
  "孤帆一片日边来",
  "长风吹起芦花雪",
  "归雁声声入客怀"
];

test("checks similarity only on request and records an exact quotation", async ({
  page
}) => {
  let similarityRequests = 0;

  await page.route("**/v1/similarity", async (route) => {
    similarityRequests += 1;
    expect(route.request().postDataJSON()).toEqual({
      text: lines[0],
      limit: 8
    });
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        data: {
          matches: [
            {
              level: "exact",
              score: 1,
              source: {
                id: "similarity-source-1",
                lineText: lines[0],
                title: "测试来源",
                author: "测试作者",
                dynasty: "唐",
                sourceName: "公开测试索引",
                sourceUrl: null
              }
            }
          ]
        }
      })
    });
  });

  await page.goto("/");
  await page.getByRole("button", { name: "跳过，按入门开始" }).click();
  await page.getByLabel("题意、笔记或已有草稿").fill(lines.join("\n"));
  await page.getByRole("button", { name: "整理为创作简报" }).click();
  await page.getByRole("button", { name: "采用七绝建议" }).click();
  await page.getByRole("button", { name: "确认并进入工作台" }).click();
  await expect(page.getByRole("heading", { name: "创作工作台" })).toBeVisible();

  expect(similarityRequests).toBe(0);
  await page.getByRole("button", { name: "相似古句检查" }).click();
  await expect(page.getByRole("heading", { name: "相似古句检查" })).toBeVisible();
  expect(similarityRequests).toBe(1);

  await page.getByRole("button", { name: "标为明示集句" }).click();
  await expect(page.getByLabel("当前句来源")).toContainText("明示集句");
  await expect(page.getByLabel("当前句来源")).toContainText("公开测试索引");
  await expect(page.getByLabel("第 1 句，七言")).toHaveValue(lines[0]);

  await page.getByRole("button", { name: "PNG 诗笺" }).click();
  const exportDialog = page.getByRole("dialog", { name: "PNG 诗笺" });
  await expect(exportDialog).toContainText("公开测试索引");
  await expect(exportDialog).toContainText("明示集句");
});
