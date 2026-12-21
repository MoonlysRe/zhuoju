import { expect, test, type Page } from "@playwright/test";

import { chooseOpening, createQijueProject } from "./testProject";

test.use({ viewport: { width: 1440, height: 1_000 } });

async function expectDialogAboveUnderlyingUi(page: Page): Promise<void> {
  const obstruction = await page.evaluate(() => {
    const dialog = document.querySelector<HTMLElement>(".context-dialog");
    if (!dialog) {
      return { x: 0, y: 0, html: "missing dialog" };
    }
    const rect = dialog.getBoundingClientRect();
    // The context dialog sits inside a sticky sidebar, which is its own
    // stacking context. Sample the visible dialog area: if the z-indexed
    // poem frame paints above it, elementFromPoint returns something outside
    // the dialog.
    for (let y = rect.top + 4; y < rect.bottom - 4; y += 24) {
      for (let x = rect.left + 4; x < rect.right - 4; x += 24) {
        const top = document.elementFromPoint(x, y);
        if (top && top !== dialog && !dialog.contains(top)) {
          return { x, y, html: top.outerHTML.slice(0, 160) };
        }
      }
    }
    return null;
  });

  expect(
    obstruction,
    "the context dialog must paint above the sticky workspace column"
  ).toBeNull();
}

test("saves the original idea and offers a local start when AI is unavailable", async ({ page }) => {
  const thought = "钥匙已经交还，但我还站在楼下听铁棚上的雨。";
  await page.route("**/v1/context/evolve", async (route) => {
    expect(route.request().postDataJSON().brief.rawInputs).toContain(thought);
    await route.fulfill({ status: 503, json: { detail: "AI 暂不可用" } });
  });
  await page.goto("/");
  await chooseOpening(page, "有个念头");
  await page.getByRole("textbox", { name: "那个画面里，什么最让你舍不得移开目光？" }).fill(thought);
  await page.getByRole("button", { name: "下一步" }).click();
  await expect(page.getByText("AI 暂时无法追问。可以按眼前的提示继续写。")).toBeVisible();
  await expect(page.getByLabel("第 1 句，七言")).toBeEditable();
  await page.reload();
  await page.getByRole("button", { name: "题意", exact: true }).click();
  await page.getByText("原始输入", { exact: true }).click();
  await expect(page.locator(".brief-source-note")).toHaveText(thought);
});

test("updates selected context targets and restores the result after reload", async ({
  page
}) => {
  let lastEvolutionRequest: {
    requestId: string;
    contextRevision: number;
    targets: Array<"directions" | "questions" | "skeleton">;
  } | null = null;

  await page.route("**/v1/context/evolve", async (route) => {
    const request = route.request().postDataJSON() as {
      requestId: string;
      contextRevision: number;
      targets: Array<"directions" | "questions" | "skeleton">;
    };
    lastEvolutionRequest = request;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        data: {
          requestId: request.requestId,
          revision: request.contextRevision + 1,
          appliedTargets: request.targets,
          directions: [
            {
              kind: "safe",
              title: "稳妥新路线",
              structure: "先写送别，再以归帆收束",
              materialDirections: ["江天"],
              risk: "避免重复首句意象"
            },
            {
              kind: "novel",
              title: "换视角路线",
              structure: "从归帆反看送别人",
              materialDirections: ["归帆"],
              risk: "视角转换要清楚"
            },
            {
              kind: "contrarian",
              title: "反向新路线",
              structure: "先写归来，再揭示仍在等待",
              materialDirections: ["客怀"],
              risk: "结尾不要说破"
            }
          ],
          questions: [
            {
              prompt: "等待究竟发生在送别之前，还是目送之后？",
              options: ["送别之前", "目送之后"],
              whyItMatters: "决定全诗的时间重心。"
            }
          ]
        }
      })
    });
  });

  await createQijueProject(page);
  await page.getByTestId("workspace-context-summary").click();
  await page.getByText("选择创作方向", { exact: true }).click();
  await page.getByRole("button", { name: "稳妥起笔" }).click();
  await page.getByRole("button", { name: "补充理解并更新" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expectDialogAboveUnderlyingUi(page);

  const note = "等待不是挽留，而是目送归帆之后仍不肯离开。";
  await page.getByLabel("这次想补充或修正什么？").fill(note);
  await page.getByRole("checkbox", { name: /方向路线/ }).check();
  await page.getByRole("checkbox", { name: /递进问题/ }).check();
  await page
    .getByRole("button", { name: "保存并更新所选内容" })
    .click();

  const contextPanel = page.getByTestId("workspace-context-scroll");
  await expect(
    contextPanel.getByText("创作上下文已更新。")
  ).toBeVisible();
  await page.getByText("已选方向", { exact: true }).click();
  await page.getByText("方向问题", { exact: true }).click();
  await page.getByText(/补充理解记录/).click();
  await expect(page.getByText(note)).toBeVisible();
  await expect(page.getByText("已应用")).toBeVisible();
  await expect(page.getByText("稳妥新路线")).toBeVisible();
  await expect(
    page.getByText("等待究竟发生在送别之前，还是目送之后？")
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "稳妥起笔" })
  ).toHaveAttribute("aria-pressed", "true");
  expect(lastEvolutionRequest?.targets).toEqual(["directions", "questions"]);

  await page.reload();

  await page.getByTestId("workspace-context-summary").click();
  await page.getByText("已选方向", { exact: true }).click();
  await page.getByText("方向问题", { exact: true }).click();
  await page.getByText(/补充理解记录/).click();
  await expect(page.getByText(note)).toBeVisible();
  await expect(page.getByText("已应用")).toBeVisible();
  await expect(page.getByText("稳妥新路线")).toBeVisible();
  await expect(
    page.getByText("等待究竟发生在送别之前，还是目送之后？")
  ).toBeVisible();
});
