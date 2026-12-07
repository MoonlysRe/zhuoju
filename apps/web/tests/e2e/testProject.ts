import { expect, type Page } from "@playwright/test";

import { formSuggestionPrimaryAction } from "../../src/features/brief/creationComposerModel";

export async function chooseOpening(page: Page, mode: string): Promise<void> {
  await page.getByRole("button", { name: "开始写", exact: true }).click();
  await page.getByRole("button", { name: new RegExp(`^${mode}`) }).click();
}

export const qijueFormActionLabel = formSuggestionPrimaryAction("qijue");

export const qijueLines = [
  "秋色满江天欲暮",
  "孤帆一片日边来",
  "长风吹起芦花雪",
  "归雁声声入客怀"
];

export async function mockBriefApi(
  page: Page,
  suggestedForm: "wujue" | "qijue" | null = "qijue"
): Promise<void> {
  await page.route("**/v1/assistant/config", route => route.fulfill({
    json: { data: { configured: true, model: "test-deepseek" } }
  }));
  await page.route("**/v1/brief", async (route) => {
    const body = route.request().postDataJSON() as { input?: string };
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        data: {
          brief: {
            rawInputs: [body.input ?? ""],
            theme: body.input ?? "",
            scene: body.input ?? "",
            emotion: null,
            audience: null,
            season: null,
            mustInclude: [],
            forbidden: [],
            notes: ""
          },
          suggestedForm,
          formReason: suggestedForm ? "测试建议诗体" : "先保留为草稿",
          questions: [],
          routes: [
            {
              kind: "safe",
              title: "稳妥起笔",
              structure: "起景，承情，转折，收束",
              materialDirections: ["秋江"],
              risk: "避免常见意象堆叠"
            },
            {
              kind: "novel",
              title: "换一个观察角度",
              structure: "从一处小动作进入",
              materialDirections: ["灯影"],
              risk: "细节需要真实"
            },
            {
              kind: "contrarian",
              title: "反向收束",
              structure: "先立预期，再反转",
              materialDirections: ["归舟"],
              risk: "避免说理"
            }
          ],
          evidenceIds: []
        }
      })
    });
  });
}

export async function createQijueProject(
  page: Page,
  lines: string[] = qijueLines
): Promise<void> {
  await mockBriefApi(page, "qijue");
  await page.goto("/compose");
  await page.getByRole("button", { name: "跳过，按入门开始" }).click();
  await page.getByLabel("题意、笔记或已有草稿").fill(lines.join("\n"));
  const briefResponse = page.waitForResponse(response => response.url().endsWith("/v1/brief") && response.ok());
  await page.getByRole("button", { name: "整理为创作简报" }).click();
  await briefResponse;
  await expect(page.getByText("正在补充 AI 理解与方向…")).toBeHidden();
  await page.getByRole("button", { name: qijueFormActionLabel }).click();
  await page.getByRole("button", { name: "确认并进入工作台" }).click();
  await expect(page.getByRole("heading", { name: "创作工作台" })).toBeVisible();
}

export async function openAiPanel(
  page: Page,
  options: { configured?: boolean } = { configured: true }
): Promise<void> {
  await page.route("**/v1/assistant/config", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        data: {
          configured: options.configured ?? true,
          model: "deepseek-v4-pro"
        }
      })
    });
  });
  await page.getByText("工具", { exact: true }).click();
  await page.getByRole("button", { name: "AI 助手" }).click();
  await expect(page.getByRole("heading", { name: "材料与 AI" })).toBeVisible();
}

export function collectPageErrors(page: Page): Error[] {
  const errors: Error[] = [];
  page.on("pageerror", (error) => {
    errors.push(error);
  });
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(new Error(message.text()));
    }
  });
  return errors;
}
