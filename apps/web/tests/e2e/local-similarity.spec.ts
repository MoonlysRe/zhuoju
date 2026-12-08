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

  // The result must carry attribution, not just the line. These four values are
  // the fixture pack's contract, so the test proves the API returned pack data
  // rather than falling back to a placeholder.
  const sourceLine = dialog.locator(".material-card-heading p").first();
  await expect(sourceLine).toContainText("唐");
  await expect(sourceLine).toContainText("賀知章");
  await expect(sourceLine).toContainText("詠柳");
  await expect(sourceLine).toContainText("palemoky/chinese-poetry@a905560");

  // A 503 from a missing index would surface as "不可用" guidance; the whole
  // point of running the real API is that this text never appears.
  await expect(dialog).not.toContainText("不可用");
  await expect(
    page.getByRole("status").filter({ hasText: "不可用" })
  ).toHaveCount(0);
});
