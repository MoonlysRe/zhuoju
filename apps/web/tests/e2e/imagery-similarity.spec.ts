import { expect, test } from "@playwright/test";
import { chooseOpening } from "./testProject";

test("recalls predecessors that share the same imagery", async ({ page }) => {
  await page.goto("/");

  await chooseOpening(page, "直接写");
  await page.getByRole("button", { name: "收起引导" }).click();
  await expect(page.getByRole("heading", { name: "创作工作台" })).toBeVisible();

  await page.getByLabel("第 1 句，七言").fill("江天暮雪压孤篷");
  await page.getByRole("button", { name: /意象相近/ }).click();

  const dialog = page.locator(".imagery-dialog");
  await expect(dialog).toBeVisible({ timeout: 30_000 });

  // The fixture pack ships 《江雪》 with 孤舟蓑笠翁 / 独钓寒江雪, so a real
  // imagery-index answer must name the poem and show the shared terms.
  await expect(dialog).toContainText("江雪");
  await expect(dialog).toContainText("孤舟蓑笠翁");
  await expect(
    dialog.locator(".imagery-term").filter({ hasText: "雪" }).first()
  ).toBeVisible();
  await expect(
    dialog.locator(".imagery-term").filter({ hasText: "孤舟" }).first()
  ).toBeVisible();

  // "按意象词表匹配，不是文献命中" means this panel must never offer the
  // quotation action that the literal-similarity panel has.
  await expect(
    page.getByRole("button", { name: "标为明示集句" })
  ).toHaveCount(0);
  await expect(dialog).toContainText("按意象词表匹配，不是文献命中");
});
