import { expect, test } from "@playwright/test";

import { createQijueProject, openAiPanel } from "./testProject";

test("keeps an adopted AI line editable when text is added or removed", async ({
  page
}) => {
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
              reason: "测试 AI 初稿",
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
  await openAiPanel(page);
  await page.getByRole("button", { name: "请求局部候选" }).click();
  await page.getByRole("button", { name: /采用到第 \d+ 句/ }).click();

  const line = page.getByLabel("第 1 句，七言");
  await expect(line).toHaveValue("风清月白一江秋");
  await line.fill("风清月白一江");
  await expect(line).toHaveValue("风清月白一江");
  await expect(
    page.locator(".poem-line-group").nth(0).locator(".source-badge-row")
  ).toContainText("AI 后改写");
});
