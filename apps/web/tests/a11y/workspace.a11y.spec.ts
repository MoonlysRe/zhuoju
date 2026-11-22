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

test("workspace keeps the editor in view at 1440 and 1280 and stacks at 1100", async ({
  page
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await createQijueProject(page);

  const contextSlot = page.getByTestId("workspace-context-slot");
  const editorSlot = page.getByTestId("workspace-editor-slot");
  const disclosure = page.getByTestId("workspace-context-disclosure");
  const firstLine = page.getByLabel("第 1 句，七言");

  await expect(disclosure).not.toHaveAttribute("open", "");
  await expect(firstLine).toBeInViewport();

  const wideContextBox = await contextSlot.boundingBox();
  const wideEditorBox = await editorSlot.boundingBox();
  expect(wideContextBox).not.toBeNull();
  expect(wideEditorBox).not.toBeNull();
  expect(wideContextBox!.x + wideContextBox!.width).toBeLessThanOrEqual(
    wideEditorBox!.x
  );
  expect(Math.abs(wideContextBox!.y - wideEditorBox!.y)).toBeLessThan(2);

  const summary = page.getByTestId("workspace-context-summary");
  await summary.focus();
  await page.keyboard.press("Enter");
  await expect(disclosure).toHaveAttribute("open", "");
  await expectNoSeriousAccessibilityIssues(page);
  await page.keyboard.press("Enter");
  await expect(disclosure).not.toHaveAttribute("open", "");

  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(firstLine).toBeInViewport();
  const laptopContextBox = await contextSlot.boundingBox();
  const laptopEditorBox = await editorSlot.boundingBox();
  expect(laptopContextBox).not.toBeNull();
  expect(laptopEditorBox).not.toBeNull();
  expect(laptopContextBox!.x + laptopContextBox!.width).toBeLessThanOrEqual(
    laptopEditorBox!.x
  );
  expect(Math.abs(laptopContextBox!.y - laptopEditorBox!.y)).toBeLessThan(2);
  await expectNoSeriousAccessibilityIssues(page);

  await page.setViewportSize({ width: 1100, height: 768 });
  const stackedContextBox = await contextSlot.boundingBox();
  const stackedEditorBox = await editorSlot.boundingBox();
  expect(stackedContextBox).not.toBeNull();
  expect(stackedEditorBox).not.toBeNull();
  expect(Math.abs(stackedContextBox!.x - stackedEditorBox!.x)).toBeLessThan(2);
  expect(stackedContextBox!.y + stackedContextBox!.height).toBeLessThanOrEqual(
    stackedEditorBox!.y
  );
  await expect(firstLine).toBeVisible();
});

test("supports desktop widths and becomes read-only below 960px", async ({ page }) => {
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
  await expect(page.getByRole("heading", { name: "只读查看" })).toBeVisible();
  const poemLines = page.getByRole("list", { name: "诗句正文" });
  await expect(poemLines.getByText("秋色满江天欲暮", { exact: true })).toBeVisible();
  await expect(poemLines.getByText("归雁声声入客怀", { exact: true })).toBeVisible();
  await expect(page.getByLabel("第 1 句，七言")).toHaveCount(0);
  await page.screenshot({
    path: path.join(screenshotDirectory, "workspace-390x844.png")
  });

  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto(workspaceUrl);
  await expect(page.getByLabel("第 1 句，七言")).toBeEditable();
});
