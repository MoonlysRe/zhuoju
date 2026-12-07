import { readFile } from "node:fs/promises";
import { chromium, expect, test } from "@playwright/test";
import { chooseOpening } from "./testProject";

test("restores only tried versions after closing the browser and exports the adopted poem", async ({ baseURL }, info) => {
  const profile = info.outputPath("reader-profile");
  const launch = () => chromium.launchPersistentContext(profile, {
    ...info.project.use.launchOptions, baseURL, serviceWorkers: "block"
  });
  const original = "薄雪初明见履痕";
  const handwritten = "薄雪微明认旧痕";
  const proposals = Array.from("霜雪灯夜云月风雨", end => "薄雪初明一径" + end);
  let context = await launch();
  try {
    let page = await context.newPage();
    await page.goto("/");

    await chooseOpening(page, "直接写");
    await page.getByRole("button", { name: "收起引导" }).click();
    const line = page.getByLabel("第 2 句，七言");
    await line.fill(original);
    await page.getByRole("button", { name: /第 2 句：试个写法/ }).click();
    await page.getByLabel("手写备选").fill(handwritten);
    await expect(page.getByText("已存本机", {exact:true})).toBeVisible();
    await page.getByRole("button", { name: "关闭试读" }).click();
    await page.route("**/v1/assistant/config", route => route.fulfill({ json: { data: { configured: true, model: "fixture" } } }));
    await page.route("**/v1/assist/candidates", route => route.fulfill({ json: { data: { candidates:
      proposals.map(text => ({ text, route: "safe", reason: "试读", constraintState: "valid", evidenceIds: [], isAiAssociation: false }))
    } } }));
    await page.getByRole("button", { name: /第 2 句：试个写法/ }).click();
    await page.getByRole("button", { name: "请求 AI 候选" }).click();
    await page.getByRole("button", { name: "请求局部候选" }).click();
    for (const i of [0, 1, 0]) {
      await page.locator(".candidate-card").filter({hasText: proposals[i]}).getByRole("button", { name: "试读并留作备选" }).click();
      await expect(page.getByRole("dialog").getByRole("button", {name: "AI · " + proposals[i]})).toBeVisible();
      await page.getByRole("button", { name: "关闭试读" }).click();
    }
    const url = page.url();
    await context.close();
    context = await launch();
    page = await context.newPage();
    await page.goto(url);
    await expect(page.getByLabel("第 2 句，七言")).toHaveValue(original);
    await page.getByRole("button", { name: "第 2 句：试个写法，备选 3" }).click();
    await expect(page.getByRole("button", {name:"手写 · " + handwritten})).toBeVisible();
    await page.getByRole("button", {name:"AI · " + proposals[1]}).click();
    await page.getByRole("button", {name:"用这一句"}).click();
    await expect(page.getByLabel("第 2 句，七言")).toHaveValue(proposals[1]!);
    await page.getByRole("button", {name:"全部备选"}).click();
    await expect(page.getByRole("button", {name:"第 2 句 · 换下的原句 · " + original})).toBeVisible();
    await page.getByRole("button", {name:"关闭试读"}).click();
    await page.reload();
    await page.getByRole("button", {name:"回读全诗"}).click();
    const reading = page.getByRole("dialog", {name:"诗稿试读"});
    const versions = reading.getByLabel("对读版本");
    const beforeAdoption = versions.getByRole("option", {name:/采用 AI 前/});
    await versions.selectOption(await beforeAdoption.getAttribute("value") as string);
    await expect(reading.getByText(original, {exact:true})).toBeVisible();
    await versions.selectOption("current");
    await expect(reading.getByText(proposals[1]!, {exact:true})).toBeVisible();
    await reading.getByRole("button", {name:"关闭试读"}).click();
    await page.getByRole("button", {name:"导出作品"}).click();
    const file = page.waitForEvent("download");
    await page.getByRole("button", {name:"导出文本"}).click();
    const exported = await readFile((await (await file).path())!, "utf8");
    expect(exported).toContain(proposals[1]);
    expect(exported).not.toContain(handwritten);
  } finally {
    await context.close();
  }
});
