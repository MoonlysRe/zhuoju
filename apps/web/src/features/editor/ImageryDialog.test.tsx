import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  ImageryDialog,
  type ImageryMatch,
  type ImageryTarget
} from "./ImageryDialog.js";

afterEach(() => {
  cleanup();
});

const target: ImageryTarget = {
  lineId: "line-1",
  lineNumber: 1,
  text: "江天暮雪压孤篷"
};

const match: ImageryMatch = {
  score: 0.72,
  sharedTerms: ["雪", "孤舟", "寒江"],
  sharedCategories: ["天象", "山水"],
  moods: ["孤寂"],
  source: {
    id: "jiangxue-1",
    lineText: "孤舟蓑笠翁",
    title: "江雪",
    author: "柳宗元",
    dynasty: "唐",
    sourceName: "全唐诗",
    sourceUrl: "https://example.org/jiangxue"
  }
};

function renderDialog(overrides: Partial<Parameters<typeof ImageryDialog>[0]> = {}) {
  const props = {
    target,
    queryTerms: [
      { term: "雪", category: "天象" },
      { term: "孤舟", category: "人事" }
    ],
    queryMoods: ["孤寂", "羁旅"],
    matches: [match],
    ai: { status: "disabled" as const },
    aiConfigured: false,
    onRequestAiReview: vi.fn(),
    onClose: vi.fn(),
    ...overrides
  };
  render(<ImageryDialog {...props} />);
  return props;
}

describe("ImageryDialog", () => {
  it("shows the recognized terms, moods and shared-imagery cards", () => {
    renderDialog();

    expect(screen.getByRole("heading", { name: "意象相近" })).toBeTruthy();
    expect(screen.getByText(/正在处理第 1 句：“江天暮雪压孤篷”/)).toBeTruthy();
    expect(screen.getByText("雪·天象")).toBeTruthy();
    expect(screen.getByText("孤舟·人事")).toBeTruthy();
    expect(screen.getByText("意境基调：孤寂·羁旅")).toBeTruthy();

    // The provenance line is the contract: dynasty · author · title · source.
    expect(screen.getByText(/唐 · 柳宗元 · 《江雪》 · 全唐诗/)).toBeTruthy();
    expect(screen.getByText("孤舟蓑笠翁", { selector: "blockquote" })).toBeTruthy();
    expect(screen.getByText("72%")).toBeTruthy();
    expect(screen.getByLabelText("共同意象")).toBeTruthy();
    expect(screen.getAllByText("雪").length).toBeGreaterThan(0);
    expect(screen.getAllByText("孤舟").length).toBeGreaterThan(0);
    expect(
      screen.getByText(
        "按意象词表匹配，不是文献命中；结果只作参考，正文不会自动变化。"
      )
    ).toBeTruthy();
  });

  it("never offers to mark an imagery match as a quotation", () => {
    renderDialog();

    expect(
      screen.queryByRole("button", { name: "标为明示集句" })
    ).toBeNull();
    expect(screen.queryByRole("button", { name: "标为化用" })).toBeNull();
  });

  it("says plainly when the vocabulary recognised nothing", () => {
    renderDialog({
      queryTerms: [],
      queryMoods: [],
      matches: [],
      ai: { status: "disabled" }
    });

    expect(screen.getByText("词表没有识别到这句里的意象。")).toBeTruthy();
    expect(
      screen.getByText("词表没有找到写同类意象的前人句子。")
    ).toBeTruthy();
  });

  it("labels an AI verdict and keeps its reason next to the card", () => {
    renderDialog({
      matches: [
        {
          ...match,
          ai: { level: "same_imagery", reason: "同写江雪孤舟的寒寂意境。" }
        }
      ],
      ai: { status: "applied" }
    });

    expect(screen.getByText("AI 判断")).toBeTruthy();
    expect(screen.getByText("同一意象")).toBeTruthy();
    expect(screen.getByText("同写江雪孤舟的寒寂意境。")).toBeTruthy();
    expect(screen.getByText(/AI 已复核/)).toBeTruthy();
  });

  it("offers the AI review only when the backend is configured", () => {
    const onRequestAiReview = vi.fn();
    const { unmount } = render(
      <ImageryDialog
        ai={{ status: "disabled" }}
        aiConfigured
        matches={[match]}
        onClose={vi.fn()}
        onRequestAiReview={onRequestAiReview}
        queryMoods={[]}
        queryTerms={[{ term: "雪", category: "天象" }]}
        target={target}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "让 AI 复核意境" }));
    expect(onRequestAiReview).toHaveBeenCalledTimes(1);
    unmount();

    renderDialog({ aiConfigured: false });
    expect(
      screen.queryByRole("button", { name: "让 AI 复核意境" })
    ).toBeNull();
  });

  it("reports an AI failure without hiding the vocabulary results", () => {
    renderDialog({ ai: { status: "failed" } });

    expect(screen.getByRole("status").textContent).toContain("AI 复核没有完成");
    expect(screen.getByText("孤舟蓑笠翁", { selector: "blockquote" })).toBeTruthy();
  });

  it("does not offer an AI review when there are no candidate lines", () => {
    renderDialog({
      queryTerms: [{ term: "雪", category: "天象" }],
      queryMoods: [],
      matches: [],
      aiConfigured: true
    });

    expect(screen.queryByRole("button", { name: "让 AI 复核意境" })).toBeNull();
    expect(
      screen.getByText("词表没有找到写同类意象的前人句子。")
    ).toBeTruthy();
  });

  it("lets the reader close the imagery panel", () => {
    const onClose = vi.fn();
    renderDialog({ onClose });

    fireEvent.click(screen.getByRole("button", { name: "关闭意象结果" }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
