import { expect, test } from "@playwright/test";

import { createQijueProject, qijueLines } from "./testProject";

test("keeps original, exact quotation, adaptation, and AI provenance distinct", async ({
  page
}) => {
  await page.route("**/v1/similarity", async (route) => {
    const request = route.request().postDataJSON() as { text: string };
    const isSecondLine = request.text === qijueLines[1];
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        data: {
          matches: [
            {
              level: isSecondLine ? "exact" : "one_char",
              score: isSecondLine ? 1 : 0.86,
              source: {
                id: isSecondLine ? "exact-source" : "adapted-source",
                lineText: isSecondLine ? qijueLines[1] : "长风吹起芦花月",
                title: isSecondLine ? "测试集句" : "测试化用",
                author: "测试作者",
                dynasty: "唐",
                sourceName: isSecondLine ? "集句测试索引" : "化用测试索引"
              }
            }
          ]
        }
      })
    });
  });

  await page.route("**/v1/assist/candidates", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        data: {
          candidates: [
            {
              text: "风清月白一江秋",
              route: "safe",
              reason: "保留江秋意象",
              constraintState: "valid",
              evidenceIds: [],
              isAiAssociation: false
            }
          ]
        }
      })
    });
  });

  await createQijueProject(page);

  await page.getByLabel("第 2 句，七言").click();
  await page.getByRole("button", { name: "相似古句检查" }).click();
  await page.getByRole("button", { name: "标为明示集句" }).click();
  await expect(
    page.locator(".poem-line-group").nth(1).locator(".source-badge-row")
  ).toContainText("明示集句");

  await page.getByLabel("第 3 句，七言").click();
  await page.getByRole("button", { name: "相似古句检查" }).click();
  await expect(page.getByRole("button", { name: "标为明示集句" })).toBeDisabled();
  await page.getByRole("button", { name: "标为化用" }).click();
  await expect(
    page.locator(".poem-line-group").nth(2).locator(".source-badge-row")
  ).toContainText("化用");

  await page.getByLabel("Base URL").fill("https://provider.example/v1");
  await page.getByLabel("模型").fill("fake-model");
  await page.getByLabel("AI API Key").fill("one-time-key");
  await page.getByRole("button", { name: "请求局部候选" }).click();
  await page.getByRole("button", { name: "采用此候选" }).first().click();
  await expect(page.getByLabel("第 1 句，七言")).toHaveValue("风清月白一江秋");
  await expect(
    page.locator(".poem-line-group").nth(0).locator(".source-badge-row")
  ).toContainText("AI 草稿");
  await expect(
    page.locator(".poem-line-group").nth(3).locator(".source-badge-row")
  ).toHaveCount(0);
});
