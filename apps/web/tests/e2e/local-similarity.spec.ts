import { expect, test } from "@playwright/test";
import { chooseOpening } from "./testProject";

test("checks similarity against the installed local poetry corpus", async ({
  page
}) => {
  await page.goto("/");

  await chooseOpening(page, "直接写");
  await page.getByRole("button", { name: "收起引导" }).click();
  await expect(page.getByRole("heading", { name: "创作工作台" })).toBeVisible();

  await page.getByLabel("第 1 句，七言").fill("二月春风似剪刀");
  await page.getByRole("button", { name: "相似古句检查" }).click();

  const dialog = page.locator(".similarity-dialog");
  await expect(dialog).toBeVisible({ timeout: 30_000 });
  await expect(dialog).toContainText("二月春風似剪刀");
  await expect(dialog).toContainText("詠柳");
});
