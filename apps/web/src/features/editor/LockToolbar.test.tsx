import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { PoemLine } from "@zhuoju/poetry-core";

import { LockToolbar } from "./LockToolbar.js";
import { SourceBadge } from "./SourceBadge.js";

const line: PoemLine = {
  id: "line-1",
  text: "一二三四五六七",
  locks: [],
  spans: [],
  tonePattern: Array<"ping" | "ze" | "free">(7).fill("free"),
  rhymeMark: false
};

afterEach(() => {
  cleanup();
});

describe("LockToolbar", () => {
  it("shows the selected text and offers a phrase lock for a multi-character range", () => {
    const onApply = vi.fn();
    render(
      <LockToolbar
        line={line}
        lineIndex={0}
        selection={{ start: 1, end: 3 }}
        onApply={onApply}
      />
    );

    expect(screen.getByText("已选“二三” · 第 2–3 字")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "锁定此字" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "锁定短语" }));
    expect(onApply).toHaveBeenLastCalledWith("word", { start: 1, end: 3 });

    fireEvent.click(screen.getByRole("button", { name: "锁定整句" }));
    expect(onApply).toHaveBeenLastCalledWith("line", { start: 0, end: 7 });

    fireEvent.click(screen.getByRole("button", { name: "锁定整联" }));
    expect(onApply).toHaveBeenLastCalledWith("couplet", { start: 0, end: 7 });
  });

  it("locks exactly one selected character", () => {
    const onApply = vi.fn();
    render(
      <LockToolbar
        line={line}
        lineIndex={0}
        selection={{ start: 1, end: 2 }}
        onApply={onApply}
      />
    );

    expect(screen.getByText("已选“二” · 第 2–2 字")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "锁定短语" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "锁定此字" }));

    expect(onApply).toHaveBeenCalledWith("character", { start: 1, end: 2 });
  });

  it("disables character and phrase locking without a selection", () => {
    render(
      <LockToolbar
        line={line}
        lineIndex={0}
        selection={{ start: 2, end: 2 }}
        onApply={vi.fn()}
      />
    );

    expect(
      (screen.getByRole("button", { name: "锁定此字" }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
    expect(
      (screen.getByRole("button", { name: "锁定短语" }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
  });

  it("shows existing lock ranges and requests removal of a specific range", () => {
    const onRemoveLock = vi.fn();
    const lockedLine: PoemLine = {
      ...line,
      locks: [{ start: 0, end: 2, level: "word" }]
    };
    render(
      <LockToolbar
        line={lockedLine}
        lineIndex={1}
        selection={{ start: 0, end: 0 }}
        onApply={vi.fn()}
        onRemoveLock={onRemoveLock}
      />
    );

    expect(screen.getByText("1–2 字“一二” · 短语")).toBeTruthy();
    expect(
      screen.getByText("锁定只限制 AI 和建议，手动解除后仍可继续编辑。")
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", {
        name: "解除第 2 句第 1–2 字的锁定"
      })
    );
    expect(onRemoveLock).toHaveBeenCalledWith({
      start: 0,
      end: 2,
      level: "word"
    });
  });
});

describe("SourceBadge", () => {
  it("always renders provenance as text, not color alone", () => {
    const { rerender } = render(<SourceBadge sourceTier="primary" />);
    expect(screen.getByText("古籍可核实")).toBeTruthy();

    rerender(<SourceBadge sourceTier="ai_association" />);
    expect(screen.getByText("AI 联想")).toBeTruthy();

    rerender(<SourceBadge origin="exact_quote" />);
    expect(screen.getByText("明示集句")).toBeTruthy();

    rerender(<SourceBadge origin="adaptation" />);
    expect(screen.getByText("化用")).toBeTruthy();
  });
});
