import { expect, test } from "@playwright/test";

test("finds and opens drafts beyond the three recent items", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "跳过，按入门开始" }).click();

  for (let index = 0; index < 4; index += 1) {
    if (index > 0) {
      await page.goto("/");
    }
    await page.getByRole("button", { name: "直接开始写" }).click();
    await expect(page.getByRole("heading", { name: "创作工作台" })).toBeVisible();
  }

  await page.goto("/");
  await page.getByRole("link", { name: "查看全部" }).click();
  await expect(page.getByRole("heading", { name: "草稿", exact: true })).toBeVisible();

  const draftLinks = page.locator('a[href^="/workspace/"]');
  await expect(draftLinks).toHaveCount(4);
  const fourthHref = await draftLinks.nth(3).getAttribute("href");
  expect(fourthHref).toBeTruthy();

  await draftLinks.nth(3).click();
  await expect(page.getByRole("heading", { name: "创作工作台" })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(fourthHref);
});
