import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SimilarityDialog, similarityGradeLabel } from "./SimilarityDialog.js";

afterEach(() => {
  cleanup();
});

const match = {
  level: "exact" as const,
  score: 1,
  source: {
    id: "poem-1",
    lineText: "秋色满江天欲暮",
    title: "秋江",
    author: "佚名",
    dynasty: "宋",
    sourceName: "宋诗钞",
    sourceUrl: "https://example.org/song"
  }
};

describe("SimilarityDialog", () => {
  it("offers user-controlled actions without applying one automatically", () => {
    const onMarkQuote = vi.fn();
    render(
      <SimilarityDialog
        matches={[match]}
        target={{
          lineId: "line-1",
          lineNumber: 1,
          text: "秋色满江天欲暮"
        }}
        onKeepOriginal={vi.fn()}
        onMarkQuote={onMarkQuote}
        onMarkAdaptation={vi.fn()}
        onContinueEditing={vi.fn()}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByText("完全一致")).toBeTruthy();
    expect(screen.getByText(/宋 · 佚名 · 秋江 · 宋诗钞/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "标为明示集句" }));
    expect(onMarkQuote).toHaveBeenCalledWith(match);
  });

  it("explains when a modified quote must be marked as adaptation", () => {
    render(
      <SimilarityDialog
        matches={[
          {
            ...match,
            level: "one_char",
            score: 0.92,
            source: { ...match.source, lineText: "秋色满江天欲晓" }
          }
        ]}
        target={{
          lineId: "line-1",
          lineNumber: 1,
          text: "秋色满江天欲暮"
        }}
        onKeepOriginal={vi.fn()}
        onMarkQuote={vi.fn()}
        onMarkAdaptation={vi.fn()}
        onContinueEditing={vi.fn()}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByText(/原文不完全一致/)).toBeTruthy();
    expect(
      (screen.getByRole("button", { name: "标为明示集句" }) as HTMLButtonElement).disabled
    ).toBe(true);
  });

  it("lets the reader close the whole result list", () => {
    const onClose = vi.fn();
    render(
      <SimilarityDialog
        matches={[match]}
        target={{
          lineId: "line-1",
          lineNumber: 1,
          text: "秋色满江天欲暮"
        }}
        onKeepOriginal={vi.fn()}
        onMarkQuote={vi.fn()}
        onMarkAdaptation={vi.fn()}
        onContinueEditing={vi.fn()}
        onClose={onClose}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "关闭检查结果" }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("labels each similarity level by what it actually claims", () => {
    const base = { ...match.source };

    expect(
      similarityGradeLabel(
        { level: "exact", score: 1, source: base },
        "秋色满江天欲暮"
      )
    ).toBe("逐字一致");
    expect(
      similarityGradeLabel(
        { level: "one_char", score: 1 - 3 / 7, source: base },
        "秋色满江天欲暮"
      )
    ).toBe("差 3 字");
    expect(
      similarityGradeLabel(
        { level: "thematic", score: 0.6, source: base },
        "秋色满江天欲暮"
      )
    ).toBe("题材相关");
    expect(
      similarityGradeLabel(
        { level: "high", score: 0.86, source: base },
        "秋色满江天欲暮"
      )
    ).toBe("86%");
  });

  it("counts characters without punctuation when reporting a difference", () => {
    expect(
      similarityGradeLabel(
        { level: "one_char", score: 1 - 1 / 5, source: match.source },
        "空山，新雨后"
      )
    ).toBe("差 1 字");
  });
});
