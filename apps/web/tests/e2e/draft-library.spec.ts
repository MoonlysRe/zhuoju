import { expect, test } from "@playwright/test";

test("finds a draft by its later verse or original idea and shows the matching text", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "开始写", exact: true }).click();
  const idea = "交还旧屋钥匙，在铁棚下站了一会儿";
  await page.getByRole("textbox", { name: "你刚才注意到了什么？" }).fill(idea);
  await page.getByRole("button", { name: "保存题意", exact: true }).click();
  await expect(page.getByText("原始题意已保存。")).toBeVisible();
  await page.getByLabel("第 1 句，七言").fill("夜雨敲棚声未歇");
  await page.getByLabel("第 3 句，七言").fill("欲去又闻檐下滴");
  await expect(page.getByText("正文已自动保存。")).toBeVisible();
  await page.getByRole("link", { name: "草稿", exact: true }).click();
  const search = page.getByRole("textbox", { name: "搜索草稿" });
  await search.fill("檐下滴");
  await expect(page.getByRole("article")).toContainText("欲去又闻檐下滴");
  await search.fill("旧屋钥匙");
  await expect(page.getByRole("article")).toContainText(idea);
});

test("finds and opens drafts beyond the three recent items", async ({ page }) => {
  await page.goto("/");

  for (let index = 0; index < 4; index += 1) {
    if (index > 0) {
      await page.goto("/");
    }
    await page.getByRole("button", { name: "开始写", exact: true }).click();
    await expect(page.getByRole("heading", { name: "创作工作台" })).toBeVisible();
  }

  await page.goto("/");
  await page.getByRole("link", { name: "草稿", exact: true }).click();
  await expect(page.getByRole("heading", { name: "草稿", exact: true })).toBeVisible();

  const draftLinks = page.locator('a[href^="/workspace/"]');
  await expect(draftLinks).toHaveCount(4);
  const fourthHref = await draftLinks.nth(3).getAttribute("href");
  expect(fourthHref).toBeTruthy();

  await draftLinks.nth(3).click();
  await expect(page.getByRole("heading", { name: "创作工作台" })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(fourthHref);
});
