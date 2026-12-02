import { mkdir } from "node:fs/promises";
import path from "node:path";

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { createQijueProject } from "../e2e/testProject";

async function expectNoSeriousAccessibilityIssues(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations
    .filter((violation) => violation.impact === "critical" || violation.impact === "serious")
    .map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      nodes: violation.nodes.map((node) => node.target)
    }));
  expect(serious).toEqual([]);
}

test("home page has no critical or serious accessibility violations", async ({
  page
}) => {
  await page.goto("/");
  await expectNoSeriousAccessibilityIssues(page);
});

test("workspace has no critical or serious accessibility violations", async ({
  page
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await createQijueProject(page);
  await expectNoSeriousAccessibilityIssues(page);
});

test("centers the poem and opens context beside it only when requested", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await createQijueProject(page);
  const context = page.getByTestId("workspace-context-slot");
  const editor = page.getByTestId("workspace-editor-slot");
  const toggle = page.getByRole("button", { name: "题意", exact: true });
  const firstLine = page.getByLabel("第 1 句，七言");

  await expect(context).toHaveCount(0);
  await expect(firstLine).toBeInViewport();
  await expect(page.getByLabel("第 4 句，七言")).toBeInViewport();
  const bounds = (await editor.boundingBox())!;
  expect(Math.abs(bounds.x + bounds.width / 2 - 720)).toBeLessThan(20);

  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  for (const width of [1440, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    const side = (await context.boundingBox())!;
    const draft = (await editor.boundingBox())!;
    expect(draft.x + draft.width).toBeLessThanOrEqual(side.x);
    expect(Math.abs(draft.y - side.y)).toBeLessThan(2);
  }
  await expectNoSeriousAccessibilityIssues(page);

  await page.setViewportSize({ width: 1100, height: 768 });
  const side = (await context.boundingBox())!;
  const draft = (await editor.boundingBox())!;
  expect(Math.abs(draft.x - side.x)).toBeLessThan(2);
  expect(draft.y + draft.height).toBeLessThanOrEqual(side.y);
  await toggle.click();
  await expect(context).toHaveCount(0);
  await expect(firstLine).toBeVisible();
});

test("keeps the same draft editable across desktop and phone widths", async ({ page }) => {
  const screenshotDirectory = path.resolve("artifacts", "visual");
  await mkdir(screenshotDirectory, { recursive: true });

  await page.setViewportSize({ width: 1440, height: 900 });
  await createQijueProject(page);
  const workspaceUrl = page.url();
  await expect(page.getByLabel("第 1 句，七言")).toBeEditable();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
  ).toBe(true);
  await page.screenshot({
    path: path.join(screenshotDirectory, "workspace-1440x900.png")
  });

  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(page.getByLabel("第 1 句，七言")).toBeEditable();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
  ).toBe(true);
  await page.screenshot({
    path: path.join(screenshotDirectory, "workspace-1024x768.png")
  });

  await page.setViewportSize({ width: 390, height: 844 });
  const firstLine = page.getByLabel("第 1 句，七言");
  await expect(firstLine).toBeEditable();
  await expect(firstLine).toHaveValue("秋色满江天欲暮");
  await firstLine.fill("秋风满江天欲暮");
  await expect(page.getByText("已保存到本地", { exact: true })).toBeVisible();
  for (const width of [320, 959, 960]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(firstLine).toHaveValue("秋风满江天欲暮");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: path.join(screenshotDirectory, "workspace-390x844.png")
  });

  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(page).toHaveURL(workspaceUrl);
  await expect(firstLine).toHaveValue("秋风满江天欲暮");
});
