import { expect, test } from "@playwright/test";
import { chooseOpening } from "./testProject";

async function startDraft(page: import("@playwright/test").Page) {
  await page.goto("/");

  await chooseOpening(page, "直接写");
  await page.getByRole("button", { name: "收起引导" }).click();
  await expect(page.getByLabel("第 1 句，七言")).toBeVisible();
}

test("jumps from a rhyme warning to its exact character and shows both rhyme groups", async ({ page }) => {
  await startDraft(page);
  const lines = ["夜雨敲棚声未歇", "还匙之后立阶前", "欲去又闻檐下滴", "一街灯火到门东"];
  for (const [index, text] of lines.entries()) {
    await page.getByLabel(`第 ${index + 1} 句，七言`).fill(text);
  }
  await page.getByRole("button", { name: "格律详情" }).click();
  await page.getByRole("button", { name: /定位第 4 句第 7 字.*东/ }).click();
  await expect(page.getByRole("button", { name: "第 4 句第 7 字“东”", exact: true })).toBeFocused();
  const inspector = page.getByRole("region", { name: "逐字音韵面板" });
  await expect(inspector).toContainText("当前字：东");
  await expect(inspector).toContainText("字的韵部：一东");
  await expect(inspector).toContainText("全诗所押：一先");
  await inspector.getByRole("button", { name: "试写第 4 句" }).click();
  await expect(page.getByRole("dialog").getByRole("heading", { name: "第 4 句 · 试个写法" })).toBeVisible();
});

test("warns before a trial rhyme change makes a different line fall out of rhyme", async ({ page }) => {
  await startDraft(page);
  const lines = ["夜雨敲棚声未歇", "还匙之后立阶前", "欲去又闻檐下滴", "一街灯火到阶边"];
  for (const [index, text] of lines.entries()) {
    await page.getByLabel(`第 ${index + 1} 句，七言`).fill(text);
  }
  await page.getByRole("button", { name: /第 2 句：试个写法/ }).click();
  await page.getByLabel("手写备选").fill("还了门匙仍倚门");
  const impact = page.getByRole("region", { name: "对全诗的影响" });
  await expect(impact).toContainText(/边.*落韵/);
  await impact.getByRole("button", { name: "去第 4 句" }).click();
  await expect(page.getByLabel("第 4 句，七言")).toBeFocused();
  await expect(page.getByLabel("第 2 句，七言")).toHaveValue(lines[1]!);
});

test("shows the target and rhyme impact, adopts only that line, and undoes it", async ({ page }) => {
  await startDraft(page);
  const lines = ["书罢推扉夜已昏", "薄雪初明见履痕", "灯前欲去还回首", "且任橙光铺到门"];
  for (const [index, text] of lines.entries()) {
    await page.getByLabel(`第 ${index + 1} 句，七言`).fill(text);
  }
  await page.route("**/v1/assistant/config", route =>
    route.fulfill({ json: { data: { configured: true, model: "test" } } }));
  await page.route("**/v1/assist/candidates", route => {
    expect(route.request().postDataJSON().lineIndex).toBe(1);
    return route.fulfill({ json: { data: { candidates: [{
      text: "薄雪初明一径霜", route: "safe", reason: "写雪后小径",
      constraintState: "valid", evidenceIds: [], isAiAssociation: false
    }] } } });
  });
  await page.getByRole("button", { name: /第 2 句：试个写法/ }).click();
  await page.getByRole("button", { name: "请求 AI 候选" }).click();
  await page.getByRole("button", { name: "请求局部候选" }).click();
  await expect(page.locator(".candidate-card")).toContainText(/押韵|韵部|韵脚|出韵/);
  await page.getByRole("button", { name: "采用到第 2 句" }).click();
  await expect(page.getByLabel("第 2 句，七言")).toHaveValue("薄雪初明一径霜");
  await expect(page.getByLabel("第 4 句，七言")).toHaveValue(lines[3]!);
  await page.getByRole("button", { name: "撤销本次采用" }).click();
  await expect(page.getByLabel("第 2 句，七言")).toHaveValue(lines[1]!);
  await expect(page.getByText("已撤销上一次修改。")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("第 2 句，七言")).toHaveValue(lines[1]!);
});

test("preserves both versions after two tabs edit the same draft", async ({ page, context }) => {
  await startDraft(page);
  const second = await context.newPage();
  await second.goto(page.url());
  await expect(second.getByLabel("第 1 句，七言")).toBeVisible();
  await page.getByLabel("第 1 句，七言").fill("书罢推扉夜已昏");
  await expect(page.getByText("正文已自动保存。")).toBeVisible();
  await second.getByLabel("第 2 句，七言").fill("薄雪初明见履痕");
  await expect(second.getByText("草稿版本冲突", { exact: true })).toBeVisible();
  await second.getByRole("button", { name: "查看两个版本" }).click();
  await expect(second.getByLabel("已保存的版本")).toContainText("书罢推扉夜已昏");
  await expect(second.getByLabel("本窗口的版本")).toContainText("薄雪初明见履痕");
  await second.getByRole("button", { name: "将我的修改另存为副本" }).click();
  await expect(second).not.toHaveURL(page.url());
  await second.reload();
  await expect(second.getByLabel("第 2 句，七言")).toHaveValue("薄雪初明见履痕");
  await page.reload();
  await expect(page.getByLabel("第 1 句，七言")).toHaveValue("书罢推扉夜已昏");
  await expect(page.getByLabel("第 2 句，七言")).toHaveValue("");
});
