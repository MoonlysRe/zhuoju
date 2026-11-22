import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  addCorpusReferences,
  applyBriefRoutes,
  createSeedContext,
  selectDirection
} from "./creationContext.js";
import { CreationContextPanel } from "./CreationContextPanel.js";

const NOW = "2026-11-21T12:00:00.000Z";

afterEach(cleanup);

function routedContext() {
  return applyBriefRoutes(
    createSeedContext("孤灯", NOW),
    [
      {
        kind: "safe",
        title: "灯在，人未归",
        structure: "起灯，承夜，转人，合未归",
        materialDirections: ["门扉", "更漏"],
        risk: "容易落入常见等待意象。"
      },
      {
        kind: "novel",
        title: "灯为旧证",
        structure: "起灯，承旧物，转时间，合现实",
        materialDirections: ["灯花", "窗纸"],
        risk: "象征不能过重。"
      },
      {
        kind: "contrarian",
        title: "并非为人守灯",
        structure: "起守候，承反转，转自守，合灯明",
        materialDirections: ["灯油", "空屋"],
        risk: "不要滑向说理。"
      }
    ],
    NOW
  );
}

describe("CreationContextPanel", () => {
  it("keeps the seed, key question, and three directions visible together", () => {
    const context = routedContext();
    render(<CreationContextPanel context={context} />);

    expect(
      screen.getByRole("heading", { name: "我正在理解你的种子" })
    ).toBeTruthy();
    expect(screen.getByText("“孤灯”")).toBeTruthy();
    expect(screen.getByText(/更想让这个念头/)).toBeTruthy();
    expect(
      screen.getAllByRole("button", { name: /等待与未归|坚守与自照|追忆与物是人非/ })
    ).toHaveLength(3);
    for (const title of ["灯在，人未归", "灯为旧证", "并非为人守灯"]) {
      expect(screen.getByRole("button", { name: new RegExp(title) })).toBeTruthy();
    }
    expect(screen.getAllByText("AI 路线")).toHaveLength(3);
  });

  it("labels deterministic fallback content as local rather than AI", () => {
    render(<CreationContextPanel context={createSeedContext("孤灯", NOW)} />);

    expect(screen.getByText(/本地引导/)).toBeTruthy();
    expect(screen.getAllByText("本地模板")).toHaveLength(3);
  });

  it("reports a selected answer and a selected direction", () => {
    const onAnswerQuestion = vi.fn();
    const onSelectDirection = vi.fn();
    const context = routedContext();
    render(
      <CreationContextPanel
        context={context}
        onAnswerQuestion={onAnswerQuestion}
        onSelectDirection={onSelectDirection}
      />
    );

    const answerButton = screen.getByRole("button", {
      name: "等待与未归"
    }) as HTMLButtonElement;
    const directionButton = screen.getByRole("button", {
      name: /灯为旧证/
    }) as HTMLButtonElement;

    expect(answerButton.disabled).toBe(false);
    expect(directionButton.disabled).toBe(false);

    fireEvent.click(answerButton);
    fireEvent.click(directionButton);

    expect(onAnswerQuestion).toHaveBeenCalledWith(
      context.questions[0]?.id,
      "等待与未归"
    );
    expect(onSelectDirection).toHaveBeenCalledWith(context.directions[1]?.id);
  });

  it("shows a skeleton after a direction is selected", () => {
    const context = routedContext();
    const withSkeleton = selectDirection(
      context,
      context.directions[0]!.id,
      "qijue",
      NOW
    );
    render(<CreationContextPanel context={withSkeleton} />);

    expect(screen.getByRole("heading", { name: "骨架预览" })).toBeTruthy();
    for (const role of ["起", "承", "转", "合"]) {
      expect(screen.getByText(role)).toBeTruthy();
    }
    expect(screen.getByText("起灯", { selector: "ol span" })).toBeTruthy();
  });

  it("shows the body version and whether global analysis is current", () => {
    const context = {
      ...routedContext(),
      bodyRevision: 3
    };
    const { rerender } = render(
      <CreationContextPanel context={context} />
    );

    expect(screen.getByText("正文第 3 版 · 尚未生成全局理解")).toBeTruthy();

    rerender(
      <CreationContextPanel
        context={{
          ...context,
          bodyRevision: 4,
          globalAnalysis: {
            basisBodyRevision: 3,
            syncedAt: NOW,
            kinds: ["critique"]
          }
        }}
      />
    );

    expect(screen.getByText("正文第 4 版 · 全局理解需要同步")).toBeTruthy();
  });

  it("renders as read-only when interaction is disabled", () => {
    const context = routedContext();
    render(<CreationContextPanel context={context} interactive={false} />);

    expect(
      (screen.getByRole("button", { name: "等待与未归" }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
    expect(
      (screen.getByRole("button", { name: /灯在，人未归/ }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
  });

  it("describes the context as a completed whole-poem view at the full stage", () => {
    render(
      <CreationContextPanel
        context={{ ...routedContext(), stage: "full" }}
        interactive={false}
      />
    );

    expect(
      screen.getByRole("heading", { name: "全篇创作上下文" })
    ).toBeTruthy();
    expect(screen.getByText("当前阶段 · 全篇")).toBeTruthy();
  });

  it("keeps local corpus and AI associations visibly separate", () => {
    const routed = routedContext();
    const context = addCorpusReferences(
      routed,
      "孤灯不明思欲绝",
      [
        {
          source: {
            id: "source-1",
            lineText: "孤灯不明思欲绝",
            title: "《孤灯》",
            author: "李白",
            dynasty: "唐",
            sourceName: "本地诗词语料",
            sourceUrl: "https://example.com/poem"
          }
        }
      ],
      NOW
    );

    render(<CreationContextPanel context={context} />);

    expect(screen.getByRole("heading", { name: "本地古句" })).toBeTruthy();
    expect(screen.getByText("二手材料")).toBeTruthy();
    expect(screen.getByText("孤灯不明思欲绝")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "AI 联想" })).toBeTruthy();
    expect(screen.getByText("非历史证据")).toBeTruthy();
  });
});
