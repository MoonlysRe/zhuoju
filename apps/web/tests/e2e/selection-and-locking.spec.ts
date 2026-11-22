import { expect, test } from "@playwright/test";

import { createQijueProject } from "./testProject";

test("selects a phrase from character cells, persists its lock, and unlocks it", async ({
  page
}) => {
  await createQijueProject(page);

  await page
    .getByRole("button", { name: "第 2 句第 1 字“孤”" })
    .click();
  await page
    .getByRole("button", { name: "第 2 句第 5 字“日”" })
    .click({ modifiers: ["Shift"] });

  await expect(
    page.getByText("已选“孤帆一片日” · 第 1–5 字")
  ).toBeVisible();
  await page.getByRole("button", { name: "锁定短语" }).click();

  await expect(
    page.getByRole("button", {
      name: "解除第 2 句第 1–5 字的锁定"
    })
  ).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "第 2 句第 1 字“孤”，已锁定"
    })
  ).toBeVisible();
  await expect(page.getByText("锁定范围已保存。")).toBeVisible();

  await page.reload();
  await expect(
    page.getByRole("button", {
      name: "第 2 句第 1 字“孤”，已锁定"
    })
  ).toBeVisible();

  await page
    .getByRole("button", { name: "第 2 句第 1 字“孤”，已锁定" })
    .click();
  await page
    .getByRole("button", {
      name: "解除第 2 句第 1–5 字的锁定"
    })
    .click();
  await expect(page.getByText("锁定范围已保存。")).toBeVisible();

  await page.reload();
  await expect(
    page.getByRole("button", { name: "第 2 句第 1 字“孤”" })
  ).toBeVisible();
});
