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
      screen.getAllByRole("radio", { name: /等待与未归|坚守与自照|追忆与物是人非/ })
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

  it("exposes mutually exclusive question choices as radio groups", () => {
    const context = routedContext();
    render(<CreationContextPanel context={context} />);

    expect(screen.getAllByRole("radiogroup")).toHaveLength(1);
    expect(screen.getAllByRole("radio")).toHaveLength(
      context.questions[0]!.options.length
    );
  });

  it("shows a clear re-evaluate action when brief-derived context is stale", () => {
    const onReevaluate = vi.fn();
    render(
      <CreationContextPanel
        context={{ ...routedContext(), derivedStale: true }}
        onReevaluate={onReevaluate}
      />
    );

    expect(
      screen.getByText(/创作简报已修改.*方向和骨架.*过期/)
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "重新推演方向" })
    );
    expect(onReevaluate).toHaveBeenCalledOnce();
  });

  it("exposes shared context evolution controls and interpretation history", () => {
    const routed = routedContext();
    const context = selectDirection(
      routed,
      routed.directions[0]!.id,
      "qijue",
      NOW
    );
    context.interpretations = [
      {
        id: "interpretation-1",
        text: "等待的是时间本身。",
        createdAt: NOW,
        updateTargets: ["questions"],
        requestId: "request-1",
        status: "applied",
        appliedTargets: ["questions"]
      }
    ];
    const onContinueQuestions = vi.fn();
    const onRefreshDirections = vi.fn();
    const onRegenerateSkeleton = vi.fn();
    render(
      <CreationContextPanel
        context={context}
        onContinueQuestions={onContinueQuestions}
        onRefreshDirections={onRefreshDirections}
        onRegenerateSkeleton={onRegenerateSkeleton}
        onSubmitInterpretation={vi.fn().mockResolvedValue(true)}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "继续追问" }));
    fireEvent.click(screen.getByRole("button", { name: "AI 更新路线" }));
    fireEvent.click(
      screen.getByRole("button", { name: "重新生成骨架" })
    );
    expect(onContinueQuestions).toHaveBeenCalled();
    expect(onRefreshDirections).toHaveBeenCalled();
    expect(onRegenerateSkeleton).toHaveBeenCalled();
    expect(screen.getByText("补充理解记录")).toBeTruthy();
    expect(screen.getByText("等待的是时间本身。")).toBeTruthy();
    expect(screen.getByText("已应用")).toBeTruthy();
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
    const answerButton = screen.getByRole("radio", {
      name: "等待与未归"
    }) as HTMLInputElement;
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

  it("collapses completed question and direction decisions after the skeleton appears", () => {
    const routed = routedContext();
    const answered = {
      ...routed,
      questions: routed.questions.map((question) => ({
        ...question,
        status: "answered" as const,
        answer: "等待与未归",
        origin: "user" as const
      }))
    };
    const withSkeleton = selectDirection(
      answered,
      answered.directions[0]!.id,
      "qijue",
      NOW
    );
    render(<CreationContextPanel context={withSkeleton} />);

    expect(
      screen.getByText("方向问题").closest("details")?.open
    ).toBe(false);
    expect(screen.getByText("已选方向").closest("details")?.open).toBe(false);
    expect(screen.getByRole("heading", { name: "骨架预览" })).toBeTruthy();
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

  it("marks global analysis stale when the creation context revision changes", () => {
    const context = {
      ...routedContext(),
      bodyRevision: 3
    };
    const { rerender } = render(
      <CreationContextPanel
        context={{
          ...context,
          globalAnalysis: {
            basisBodyRevision: 3,
            basisContextRevision: context.revision,
            syncedAt: NOW,
            kinds: ["critique"]
          }
        }}
      />
    );

    expect(screen.getByText("正文第 3 版 · 全局理解已同步")).toBeTruthy();

    rerender(
      <CreationContextPanel
        context={{
          ...context,
          revision: context.revision + 1,
          globalAnalysis: {
            basisBodyRevision: 3,
            basisContextRevision: context.revision,
            syncedAt: NOW,
            kinds: ["critique"]
          }
        }}
      />
    );

    expect(screen.getByText("正文第 3 版 · 全局理解需要同步")).toBeTruthy();
  });

  it("opens the AI panel from the global analysis status", () => {
    const onOpenAi = vi.fn();
    const context = {
      ...routedContext(),
      bodyRevision: 3,
      globalAnalysis: {
        basisBodyRevision: 3,
        basisContextRevision: routedContext().revision,
        syncedAt: NOW,
        kinds: ["critique" as const]
      }
    };
    render(
      <CreationContextPanel context={context} onOpenAi={onOpenAi} />
    );

    fireEvent.click(
      screen.getByRole("button", { name: "在 AI 助手中查看理解" })
    );
    expect(onOpenAi).toHaveBeenCalledOnce();
  });

  it("renders as read-only when interaction is disabled", () => {
    const context = routedContext();
    render(<CreationContextPanel context={context} interactive={false} />);

    expect(
      (screen.getByRole("radio", { name: "等待与未归" }) as HTMLInputElement)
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

  it("shows a pinned verified allusion in the persisted reference list", () => {
    const routed = routedContext();
    render(
      <CreationContextPanel
        context={{
          ...routed,
          references: [
            ...routed.references,
            {
              id: "reference-allusion-1",
              kind: "verified_allusion",
              referenceId: "allusion-zhuangzhou",
              text: "庄周梦蝶",
              excerpt: "写梦境与物我难分。",
              sourceName: "庄子 · 齐物论",
              sourceUrl: "https://example.org/zhuangzi",
              sourceTier: "primary",
              status: "pinned",
              dataVersion: "test-v1"
            }
          ]
        }}
      />
    );

    expect(screen.getByRole("heading", { name: "正式典故" })).toBeTruthy();
    expect(screen.getByText("有原典")).toBeTruthy();
    expect(screen.getByText("庄周梦蝶")).toBeTruthy();
    expect(screen.getByText("庄子 · 齐物论")).toBeTruthy();
  });

  it("shows contextual allusion recommendations with pin and reject actions", () => {
    const onPinAllusion = vi.fn();
    const onRejectAllusion = vi.fn();
    render(
      <CreationContextPanel
        context={routedContext()}
        allusionRecommendations={[
          {
            allusion: {
              id: "allusion-zhuangzhou",
              headword: "庄周梦蝶",
              aliases: ["梦蝶"],
              category: "人物",
              summary: "写梦境与物我难分。",
              themes: ["梦"],
              emotions: ["惘然"],
              scenes: ["夜"],
              status: "verified",
              sourceName: "庄子 · 齐物论",
              sourceUrl: "https://example.org/zhuangzi",
              sourceTier: "primary",
              creationMethod: "human_verified",
              dataVersion: "test-v1"
            },
            score: 180,
            reason: "匹配：梦、夜"
          }
        ]}
        onPinAllusion={onPinAllusion}
        onRejectAllusion={onRejectAllusion}
      />
    );

    expect(screen.getByRole("heading", { name: "典故推荐" })).toBeTruthy();
    expect(screen.getByText("匹配：梦、夜")).toBeTruthy();
    expect(screen.getByText("有原典")).toBeTruthy();

    fireEvent.click(
      screen.getByRole("button", { name: "固定典故“庄周梦蝶”" })
    );
    fireEvent.click(
      screen.getByRole("button", { name: "拒绝典故“庄周梦蝶”" })
    );

    expect(onPinAllusion).toHaveBeenCalledWith(
      expect.objectContaining({ allusion: expect.objectContaining({ id: "allusion-zhuangzhou" }) })
    );
    expect(onRejectAllusion).toHaveBeenCalledOnce();
  });
});
