import { expect, test } from "@playwright/test";

const originalLines = [
  "秋色满江天欲暮",
  "孤帆一片日边来",
  "长风吹起芦花雪",
  "归雁声声入客怀"
];

const candidateTexts = [
  "秋色满江天欲晚",
  "秋色满江烟欲暮",
  "秋色满江云欲暮",
  "秋色满江天未暮",
  "暮色满江秋欲晚",
  "一江秋色送归舟",
  "江天秋色入孤帆",
  "归雁声中江色暮"
];

test("uses BYOK candidates and drafts only after explicit actions", async ({ page }) => {
  let candidateRequests = 0;
  let draftRequests = 0;
  let critiqueRequests = 0;

  await page.route("**/v1/assist/candidates", async (route) => {
    candidateRequests += 1;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        data: {
          candidates: candidateTexts.map((text, index) => ({
            text,
            route: index < 4 ? "safe" : index < 6 ? "novel" : "contrarian",
            reason: `理由 ${index + 1}`,
            constraintState: "valid",
            evidenceIds: [],
            isAiAssociation: index >= 4
          }))
        }
      })
    });
  });

  await page.route("**/v1/assist/drafts", async (route) => {
    draftRequests += 1;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        data: {
          variants: [
            {
              kind: "safe",
              lines: ["甲甲甲甲甲甲甲", "乙乙乙乙乙乙乙", "丙丙丙丙丙丙丙", "丁丁丁丁丁丁丁"],
              rationale: "稳妥"
            },
            {
              kind: "novel",
              lines: ["戊戊戊戊戊戊戊", "己己己己己己己", "庚庚庚庚庚庚庚", "辛辛辛辛辛辛辛"],
              rationale: "创新"
            },
            {
              kind: "contrarian",
              lines: ["壬壬壬壬壬壬壬", "癸癸癸癸癸癸癸", "子子子子子子子", "丑丑丑丑丑丑丑"],
              rationale: "反向"
            }
          ]
        }
      })
    });
  });

  await page.route("**/v1/assist/critique", async (route) => {
    critiqueRequests += 1;
    await route.fulfill({ status: 500, body: "bad" });
  });

  await page.goto("/");
  await page.getByRole("button", { name: "跳过，按入门开始" }).click();
  await page.getByLabel("题意、笔记或已有草稿").fill(originalLines.join("\n"));
  await page.getByRole("button", { name: "整理为创作简报" }).click();
  await page.getByRole("button", { name: "采用七绝建议" }).click();
  await page.getByRole("button", { name: "确认并进入工作台" }).click();
  await expect(page.getByRole("heading", { name: "创作工作台" })).toBeVisible();

  expect(candidateRequests).toBe(0);
  expect(draftRequests).toBe(0);
  expect(critiqueRequests).toBe(0);

  await page.getByLabel("Base URL").fill("https://provider.example/v1");
  await page.getByLabel("模型").fill("fake-model");
  await page.getByLabel("AI API Key").fill("one-time-key");
  await page.getByRole("button", { name: "请求局部候选" }).click();
  await expect(page.getByText(candidateTexts[0]!)).toBeVisible();
  expect(candidateRequests).toBe(1);

  await page.getByRole("button", { name: "采用此候选" }).first().click();
  await expect(page.getByLabel("第 1 句，七言")).toHaveValue(candidateTexts[0]);
  await expect(page.getByText("AI 草稿").first()).toBeVisible();

  const beforeDrafts = await page.getByLabel("第 1 句，七言").inputValue();
  await page.getByLabel("AI API Key").fill("one-time-key");
  await page.getByRole("button", { name: "生成三份初稿" }).click();
  await expect(page.getByRole("tab", { name: "稳妥稿" })).toBeVisible();
  expect(await page.getByLabel("第 1 句，七言").inputValue()).toBe(beforeDrafts);

  await page.getByRole("button", { name: "采用此句" }).first().click();
  await expect(page.getByLabel("第 1 句，七言")).toHaveValue("甲甲甲甲甲甲甲");

  const beforeFailure = await page.getByLabel("第 1 句，七言").inputValue();
  await page.getByLabel("AI API Key").fill("one-time-key");
  await page.getByRole("button", { name: "整体鉴赏" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  expect(await page.getByLabel("第 1 句，七言").inputValue()).toBe(beforeFailure);
});
