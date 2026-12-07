import { expect, test } from "@playwright/test";
import { chooseOpening } from "./testProject";

test("chooses a homepage color scheme in settings and restores it after reload", async ({ page }) => {
  await page.goto("/");
  const hero = page.getByRole("region", { name: "琢句" });
  const artwork = await hero.getAttribute("data-artwork");
  await expect(hero).toHaveCSS("background-color", "rgb(16, 40, 36)");

  await page.getByRole("link", { name: "设置", exact: true }).click();
  const header = page.getByRole("banner");
  const settingsColor = await header.evaluate((element) => getComputedStyle(element).backgroundColor);
  const schemes = page.getByRole("group", { name: "首页色系" });
  await expect(schemes.getByRole("radio", { name: "松烟绿" })).toBeChecked();
  await schemes.getByRole("radio", { name: "月白" }).check();
  await expect(header).toHaveCSS("background-color", settingsColor);

  await page.getByRole("link", { name: "创作首页" }).click();
  await expect(hero).toHaveAttribute("data-artwork", artwork!);
  await expect(hero).toHaveCSS("background-color", "rgb(241, 238, 226)");
  await page.reload();
  await expect(hero).toHaveCSS("background-color", "rgb(241, 238, 226)");
  await page.getByRole("link", { name: "设置", exact: true }).click();
  await expect(schemes.getByRole("radio", { name: "月白" })).toBeChecked();
});

test("rotates the opening artwork on reload but keeps it through navigation", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const hero = page.getByRole("region", { name: "琢句" });
  const first = await hero.getAttribute("data-artwork");
  await expect(hero.locator("img")).toHaveCSS("animation-name", "none");
  await page.getByRole("link", { name: "草稿", exact: true }).click();
  await page.getByRole("link", { name: "创作首页" }).click();
  await expect(hero).toHaveAttribute("data-artwork", first!);
  await page.reload();
  await expect(hero).not.toHaveAttribute("data-artwork", first!);
  await expect(hero.locator("img")).toHaveCSS("object-fit", "contain");
  await expect(hero.locator("figcaption a")).toHaveAttribute("href", /metmuseum\.org\/art\/collection\/search\//);
  expect(await hero.locator("img").evaluate((image: HTMLImageElement) => image.decode().then(() => image.naturalWidth))).toBeGreaterThan(0);
});

test("chooses an opening, writes alongside guidance, and restores the chosen step", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "开始写", exact: true }).click();
  const choices = page.getByRole("region", { name: "从哪里起笔？" });
  await expect(choices.getByRole("button")).toHaveCount(5);
  await choices.getByRole("button", { name: /^直接写/ }).click();
  const first = page.getByLabel("第 1 句，七言");
  const second = page.getByLabel("第 2 句，七言");
  const meter = page.getByRole("button", { name: "格律详情", exact: true });
  await expect(first).toBeInViewport();
  await expect(second).toBeVisible();
  await expect(meter).toBeHidden();
  const guide = page.getByRole("region", { name: "创作引导" });
  await expect(guide.getByRole("textbox")).toBeVisible();
  await guide.getByRole("button", { name: "跳过这一步" }).click();
  await expect(guide.getByText("落笔", { exact: true })).toHaveAttribute("aria-current", "step");
  await first.fill("夜雨敲棚声未歇");
  await expect(first).toBeFocused();
  await expect(second).toBeVisible();
  await expect(meter).toBeHidden();
  await expect(page.getByRole("button", { name: /第 1 句第 1 字/ })).toBeHidden();
  await second.fill("还匙之后立阶前");
  await expect(meter).toBeHidden();
  await guide.getByRole("button", { name: "收起引导" }).click();
  await expect(meter).toBeVisible();
  await page.reload();
  await expect(second).toHaveValue("还匙之后立阶前");
  await expect(meter).toBeVisible();
  await guide.getByRole("button", { name: "继续引导" }).click();
  await expect(guide.getByText("落笔", { exact: true })).toHaveAttribute("aria-current", "step");
  await expect(second).toBeVisible();
});

test("starts and restores a phone draft with a guided question and an offline artwork export", async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let requests = 0;
  await page.route("**/v1/context/evolve", async (route) => {
    requests++;
    const body = route.request().postDataJSON();
    expect(body.targets).toEqual(["questions"]);
    expect(body.note).toContain("雨停");
    expect(body.questionPromptView).toEqual(expect.arrayContaining([
      expect.objectContaining({ answer: expect.stringContaining("雨停"), status: "answered" })
    ]));
    await route.fulfill({ json: { data: {
      requestId: body.requestId, revision: body.contextRevision + 1, appliedTargets: ["questions"],
      questions: [{ prompt: "雨停下来后，哪样东西留住了你的目光？",
        options: ["路上的光", "树叶上的雨"], whyItMatters: "确定开篇的具体画面。" }]
    } } });
  });
  await page.goto("/");
  await chooseOpening(page, "有个念头");
  const firstLine = page.getByLabel("第 1 句，七言");
  await expect(firstLine).toBeEditable();
  await expect(firstLine).toBeInViewport();
  const thought = page.getByRole("textbox", { name: "那个画面里，什么最让你舍不得移开目光？" });
  await expect(thought).toBeVisible();
  expect(requests).toBe(0);
  await thought.fill("雨停之后，小路上只剩一盏灯");
  await page.getByRole("button", { name: "下一步" }).click();
  await expect(page.getByRole("heading", { name: "雨停下来后，哪样东西留住了你的目光？" })).toBeVisible();
  await page.getByRole("button", { name: "路上的光" }).click();
  await firstLine.fill("雨后空街灯一盏");
  await page.getByRole("button", { name: "收起引导" }).click();
  await page.getByText("选字锁定", { exact: true }).click();
  await page.getByLabel("结束字").selectOption("1");
  await page.getByRole("button", { name: "锁定范围" }).click();
  await expect(page.getByRole("status").filter({ hasText: "已锁定第 1 句第 1–2 字" })).toBeVisible();
  await expect(page.getByText("已保存到本地", { exact: true })).toBeVisible();
  await page.reload();
  await expect(firstLine).toHaveValue("雨后空街灯一盏");
  await page.getByRole("button", { name: "导出作品" }).click();
  const card = page.getByTestId("poem-card");
  await expect(card).not.toHaveClass(/has-artwork/);
  await page.getByText("配图", { exact: true }).click();
  await page.getByRole("button", { name: "月下赏梅图", exact: true }).click();
  await expect(card).toHaveClass(/has-artwork/);
  await expect(card.getByRole("link", { name: "《月下赏梅图》" })).toHaveAttribute("href", /44638$/);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  const image = card.locator("img");
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await context.setOffline(true);
  const png = page.waitForEvent("download");
  await page.getByRole("button", { name: "生成 PNG 诗笺" }).click();
  expect((await png).suggestedFilename()).toMatch(/\.png$/);
  await page.getByRole("button", { name: "纯排版", exact: true }).click();
  await expect(card).not.toHaveClass(/has-artwork/);
});
