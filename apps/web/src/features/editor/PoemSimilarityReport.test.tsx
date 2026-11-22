import {
  cleanup,
  fireEvent,
  render,
  screen,
  within
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { SimilarityMatch } from "./SimilarityDialog.js";
import { PoemSimilarityReport } from "./PoemSimilarityReport.js";
import type { SimilarityLineResult } from "./useSimilarityCheck.js";

afterEach(() => {
  cleanup();
});

const firstTarget = {
  lineId: "line-1",
  lineNumber: 1,
  text: "山色空蒙雨亦奇"
};
const secondTarget = {
  lineId: "line-2",
  lineNumber: 2,
  text: "孤帆一片日边来"
};

const firstMatch: SimilarityMatch = {
  level: "one_char",
  score: 0.92,
  source: {
    id: "poem-1",
    lineText: "山色空蒙雨亦晴",
    title: "山行",
    author: "张三",
    dynasty: "宋",
    sourceName: "宋诗钞"
  }
};
const secondMatch: SimilarityMatch = {
  level: "exact",
  score: 1,
  source: {
    id: "poem-2",
    lineText: "孤帆一片日边来",
    title: "望天门山",
    author: "李白",
    dynasty: "唐",
    sourceName: "全唐诗"
  }
};
const lineResults: SimilarityLineResult[] = [
  { target: firstTarget, matches: [firstMatch] },
  { target: secondTarget, matches: [secondMatch] }
];

describe("PoemSimilarityReport", () => {
  it("groups results by line and labels an exact match", () => {
    render(
      <PoemSimilarityReport
        lineResults={lineResults}
        onKeepOriginal={vi.fn()}
        onMarkQuote={vi.fn()}
        onMarkAdaptation={vi.fn()}
        onContinueEditing={vi.fn()}
        onClose={vi.fn()}
      />
    );

    expect(
      screen.getByRole("heading", {
        name: "第 1 句：“山色空蒙雨亦奇”"
      })
    ).toBeTruthy();
    expect(
      screen.getByRole("heading", {
        name: "第 2 句：“孤帆一片日边来”"
      })
    ).toBeTruthy();
    expect(screen.getAllByText("完全一致")).toHaveLength(1);
  });

  it.each([
    ["保留原创", "onKeepOriginal"],
    ["标为明示集句", "onMarkQuote"],
    ["标为化用", "onMarkAdaptation"],
    ["继续修改", "onContinueEditing"]
  ] as const)(
    "passes group 2's target to %s",
    (actionLabel, callbackName) => {
      const callbacks = {
        onKeepOriginal: vi.fn(),
        onMarkQuote: vi.fn(),
        onMarkAdaptation: vi.fn(),
        onContinueEditing: vi.fn(),
        onClose: vi.fn()
      };
      render(
        <PoemSimilarityReport
          lineResults={lineResults}
          {...callbacks}
        />
      );

      const secondGroup = screen.getByRole("region", {
        name: "第 2 句：“孤帆一片日边来”"
      });
      fireEvent.click(
        within(secondGroup).getByRole("button", { name: actionLabel })
      );

      expect(callbacks[callbackName]).toHaveBeenCalledWith({
        match: secondMatch,
        target: secondTarget
      });
    }
  );

  it("marks only changed lines as expired while keeping their results", () => {
    render(
      <PoemSimilarityReport
        expiredLineIds={[firstTarget.lineId]}
        lineResults={lineResults}
        onKeepOriginal={vi.fn()}
        onMarkQuote={vi.fn()}
        onMarkAdaptation={vi.fn()}
        onContinueEditing={vi.fn()}
        onClose={vi.fn()}
      />
    );

    const firstGroup = screen.getByRole("region", {
      name: "第 1 句：“山色空蒙雨亦奇”"
    });
    const secondGroup = screen.getByRole("region", {
      name: "第 2 句：“孤帆一片日边来”"
    });

    expect(
      within(firstGroup).getByText("当前句已变化，结果已过期")
    ).toBeTruthy();
    expect(within(firstGroup).getByText("只改一到两个字")).toBeTruthy();
    expect(
      within(secondGroup).queryByText("当前句已变化，结果已过期")
    ).toBeNull();
  });

  it("lets the reader close the whole-poem report", () => {
    const onClose = vi.fn();
    render(
      <PoemSimilarityReport
        lineResults={lineResults}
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
});
