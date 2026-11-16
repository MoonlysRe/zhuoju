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
  it("offers four text-labeled lock levels for the current selection", () => {
    const onApply = vi.fn();
    render(
      <LockToolbar
        line={line}
        selection={{ start: 1, end: 3 }}
        onApply={onApply}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "锁定词" }));
    expect(onApply).toHaveBeenLastCalledWith("word", { start: 1, end: 3 });

    fireEvent.click(screen.getByRole("button", { name: "锁定句" }));
    expect(onApply).toHaveBeenLastCalledWith("line", { start: 0, end: 7 });

    fireEvent.click(screen.getByRole("button", { name: "锁定联" }));
    expect(onApply).toHaveBeenLastCalledWith("couplet", { start: 0, end: 7 });
  });

  it("locks exactly one selected character", () => {
    const onApply = vi.fn();
    render(
      <LockToolbar
        line={line}
        selection={{ start: 1, end: 2 }}
        onApply={onApply}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "锁定字" }));

    expect(onApply).toHaveBeenCalledWith("character", { start: 1, end: 2 });
  });

  it("disables character and word locking without a selection", () => {
    render(
      <LockToolbar line={line} selection={{ start: 2, end: 2 }} onApply={vi.fn()} />
    );

    expect((screen.getByRole("button", { name: "锁定字" }) as HTMLButtonElement).disabled).toBe(
      true
    );
    expect((screen.getByRole("button", { name: "锁定词" }) as HTMLButtonElement).disabled).toBe(
      true
    );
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
