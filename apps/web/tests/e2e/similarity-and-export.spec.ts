import { expect, test } from "@playwright/test";

import { createQijueProject, qijueFormActionLabel } from "./testProject";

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
    const request = route.request().postDataJSON() as {
      text: string;
      limit: number;
    };
    if (request.limit !== 8) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ data: { matches: [] } })
      });
      return;
    }
    similarityRequests += 1;
    expect(request).toEqual({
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

  await page.goto("/compose");
  await page.getByRole("button", { name: "跳过，按入门开始" }).click();
  await page.getByLabel("题意、笔记或已有草稿").fill(lines.join("\n"));
  await page.getByRole("button", { name: "整理为创作简报" }).click();
  await page.getByRole("button", { name: qijueFormActionLabel }).click();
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

  await page.getByRole("button", { name: "导出作品" }).click();
  const exportDialog = page.getByRole("dialog", { name: "导出作品" });
  await expect(exportDialog).toContainText("公开测试索引");
  await expect(exportDialog).toContainText("明示集句");
});

test("retargets similarity only after a fresh request", async ({ page }) => {
  const checkedTexts: string[] = [];

  await page.route("**/v1/similarity", async (route) => {
    const request = route.request().postDataJSON() as {
      text: string;
      limit: number;
    };
    if (request.limit === 8) {
      checkedTexts.push(request.text);
    }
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
                  id: `source-${checkedTexts.length}-${request.text}`,
                  lineText: request.text,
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

  await createQijueProject(page);
  await page.getByRole("button", { name: "相似古句检查" }).click();
  await expect(page.getByText(/正在处理第 1 句/)).toBeVisible();

  await page.getByLabel("第 2 句，七言").focus();
  await expect(
    page.getByRole("heading", { name: "相似古句检查" })
  ).toBeHidden();

  await page.getByRole("button", { name: "相似古句检查" }).click();
  await expect(page.getByText(/正在处理第 2 句/)).toBeVisible();
  expect(checkedTexts).toEqual([lines[0], lines[1]]);
});
