import { expect, test } from "@playwright/test";

test("checks similarity against the bundled local poetry corpus", async ({
  page
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "跳过，按入门开始" }).click();
  await page.getByRole("button", { name: "直接开始写" }).click();
  await expect(page.getByRole("heading", { name: "创作工作台" })).toBeVisible();

  await page.getByLabel("第 1 句，七言").fill("二月春风似剪刀");
  await page.getByRole("button", { name: "相似古句检查" }).click();

  const dialog = page.locator(".similarity-dialog");
  await expect(dialog).toBeVisible({ timeout: 30_000 });
  await expect(dialog).toContainText("二月春風何處好");
  await expect(dialog).toContainText("送前南昌崔令替任映攝新城縣");
});
