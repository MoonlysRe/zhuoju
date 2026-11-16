import { expect, type Page } from "@playwright/test";

export const qijueLines = [
  "秋色满江天欲暮",
  "孤帆一片日边来",
  "长风吹起芦花雪",
  "归雁声声入客怀"
];

export async function createQijueProject(
  page: Page,
  lines: string[] = qijueLines
): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name: "跳过，按入门开始" }).click();
  await page.getByLabel("题意、笔记或已有草稿").fill(lines.join("\n"));
  await page.getByRole("button", { name: "整理为创作简报" }).click();
  await page.getByLabel("诗体").selectOption("qijue");
  await page.getByRole("button", { name: "确认并进入工作台" }).click();
  await expect(page.getByRole("heading", { name: "创作工作台" })).toBeVisible();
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
