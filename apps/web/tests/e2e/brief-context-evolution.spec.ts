import { expect, test } from "@playwright/test";

import { createQijueProject } from "./testProject";

test.use({ viewport: { width: 1440, height: 1_000 } });

test("saves the original idea and offers a local start when AI is unavailable", async ({ page }) => {
  const thought = "钥匙已经交还，但我还站在楼下听铁棚上的雨。";
  await page.route("**/v1/context/evolve", async (route) => {
    expect(route.request().postDataJSON().brief.rawInputs).toContain(thought);
    await route.fulfill({ status: 503, json: { detail: "AI 暂不可用" } });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "开始写", exact: true }).click();
  await page.getByRole("textbox", { name: "你刚才注意到了什么？" }).fill(thought);
  await page.getByRole("button", { name: "帮我理理思路" }).click();
  await expect(page.getByText("先写你看到或听到的一个细节。")).toBeVisible();
  await page.getByRole("button", { name: "直接写第一句" }).click();
  await expect(page.getByLabel("第 1 句，七言")).toBeFocused();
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
