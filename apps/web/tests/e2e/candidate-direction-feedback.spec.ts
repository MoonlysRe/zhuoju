import { expect, test } from "@playwright/test";

import { createQijueProject, openAiPanel } from "./testProject";

test("shows immediate feedback when reducing a candidate direction", async ({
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
              text: "秋色满江天欲晚",
              route: "safe",
              reason: "稳妥候选一",
              constraintState: "valid",
              evidenceIds: [],
              isAiAssociation: false
            },
            {
              text: "秋色满江烟欲暮",
              route: "safe",
              reason: "稳妥候选二",
              constraintState: "valid",
              evidenceIds: [],
              isAiAssociation: false
            },
            {
              text: "秋色满江晚潮生",
              route: "novel",
              reason: "创新候选",
              constraintState: "valid",
              evidenceIds: [],
              isAiAssociation: true
            }
          ]
        }
      })
    });
  });

  await createQijueProject(page);
  await openAiPanel(page);
  await page.getByRole("button", { name: "请求局部候选" }).click();

  await expect(page.getByText("秋色满江天欲晚")).toBeVisible();
  await page.getByRole("button", { name: "减少此类方向" }).first().click();

  await expect(page.getByText("秋色满江天欲晚")).toBeHidden();
  await expect(page.getByText("秋色满江烟欲暮")).toBeHidden();
  await expect(page.getByText("秋色满江晚潮生")).toBeVisible();
  await expect(page.locator(".candidate-filter-feedback")).toContainText(
    "已减少“稳妥”方向，隐藏 2 条候选"
  );

  await page.getByRole("button", { name: "恢复全部方向" }).click();
  await expect(page.getByText("秋色满江天欲晚")).toBeVisible();
});
