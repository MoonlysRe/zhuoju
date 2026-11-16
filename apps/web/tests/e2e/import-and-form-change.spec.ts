import { expect, test } from "@playwright/test";

import { createQijueProject, qijueLines } from "./testProject";

test("imports a complete draft and applies a confirmed form change", async ({
  page
}) => {
  await createQijueProject(page);

  for (const [index, line] of qijueLines.entries()) {
    await expect(page.getByLabel(`第 ${index + 1} 句，七言`)).toHaveValue(line);
  }

  await page.getByLabel("目标诗体").selectOption("qilv");
  await page.getByRole("button", { name: "预览改体" }).click();
  const dialog = page.getByRole("dialog", { name: "确认改体" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("七言律诗");
  await expect(dialog).toContainText("保留 4 句");
  await dialog.getByRole("button", { name: "确认改体" }).click();

  await expect(page.getByText("诗体已切换并保存快照。")).toBeVisible();
  await expect(page.getByLabel("第 1 句，七言")).toHaveValue(qijueLines[0]);
  await expect(page.getByLabel("第 8 句，七言")).toHaveValue("");
});
