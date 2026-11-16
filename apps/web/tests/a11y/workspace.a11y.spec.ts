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
  await createQijueProject(page);
  await expectNoSeriousAccessibilityIssues(page);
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
  await expect(page.getByLabel("第 1 句，七言")).toHaveCount(0);
  await page.screenshot({
    path: path.join(screenshotDirectory, "workspace-390x844.png")
  });

  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto(workspaceUrl);
  await expect(page.getByLabel("第 1 句，七言")).toBeEditable();
});
