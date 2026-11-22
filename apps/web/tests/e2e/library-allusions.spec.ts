import { expect, test } from "@playwright/test";

import {
  allusionPackVersion,
  allusionShardPath,
  prepareAllusionProject
} from "./allusionFixture";
import { collectPageErrors } from "./testProject";

test("searches an allusion, adds it to context, and restores it after reload", async ({
  page
}) => {
  const pageErrors = collectPageErrors(page);
  const workspaceUrl = await prepareAllusionProject(page);

  await page.getByRole("link", { name: "资料库" }).click();
  await expect(page.getByRole("heading", { name: "资料库" })).toBeVisible();
  await page.getByRole("tab", { name: "典故" }).click();
  await page.getByLabel("检索典故").fill("庄周梦蝶");
  await expect(page.getByText("有原典", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "展开详情" }).click();
  await expect(page.getByText("庄子 · 齐物论", { exact: true })).toBeVisible();
  await expect(
    page.getByText("昔者庄周梦为胡蝶，栩栩然胡蝶也。", { exact: true })
  ).toBeVisible();
  await expect(page.getByText("庄周梦胡蝶，胡蝶为庄周。")).toBeVisible();

  await page.getByRole("button", { name: "加入参考资料" }).click();
  await expect(
    page.getByText(/已将“庄周梦蝶”加入/)
  ).toBeVisible();

  await page.goto(workspaceUrl);
  const disclosure = page.getByTestId("workspace-context-disclosure");
  await page.getByTestId("workspace-context-summary").click();
  await expect(
    disclosure.getByText("庄周梦蝶", { exact: true })
  ).toBeVisible();

  await page.reload();
  const restored = page.getByTestId("workspace-context-disclosure");
  await page.getByTestId("workspace-context-summary").click();
  await expect(
    restored.getByText("庄周梦蝶", { exact: true })
  ).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test("keeps the search result usable when detail loading fails", async ({
  page
}) => {
  await prepareAllusionProject(page);
  await page.getByRole("link", { name: "资料库" }).click();
  await page.getByRole("tab", { name: "典故" }).click();
  await page.getByLabel("检索典故").fill("庄周梦蝶");
  await page.unroute(
    `**/data-packs/${allusionPackVersion}/${allusionShardPath}`
  );

  await page.getByRole("button", { name: "展开详情" }).click();
  await expect(
    page.getByText("详情暂时不可用；当前可用于检索和识别的信息不受影响。")
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "庄周梦蝶" })
  ).toBeVisible();
  await expect(page.getByText("有原典", { exact: true })).toBeVisible();
});
