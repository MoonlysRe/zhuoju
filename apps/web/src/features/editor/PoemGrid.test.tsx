import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createBlankProject } from "@zhuoju/poetry-core";

import { PoemGrid } from "./PoemGrid.js";

afterEach(() => {
  cleanup();
});

function createQijueProject() {
  return createBlankProject({
    id: "project-1",
    form: "qijue",
    now: "2026-11-17T00:00:00Z"
  });
}

function createQijueProjectWithText(lines: string[]) {
  const project = createQijueProject();
  return {
    ...project,
    lines: project.lines.map((line, index) => ({
      ...line,
      text: lines[index] ?? ""
    }))
  };
}

function createQilvProjectWithCoupletSkeleton() {
  const project = createBlankProject({
    id: "project-qilv",
    form: "qilv",
    now: "2026-11-17T00:00:00Z"
  });
  return {
    ...project,
    creationContext: {
      schemaVersion: 1 as const,
      stage: "skeleton" as const,
      seed: "秋夜",
      questions: [],
      directions: [],
      skeleton: ["首联", "颔联", "颈联", "尾联"].map((role, index) => ({
        id: `skeleton-${index + 1}`,
        role,
        purpose: role,
        selected: true
      })),
      references: [],
      revision: 1,
      updatedAt: "2026-11-17T00:00:00Z"
    }
  };
}

describe("PoemGrid", () => {
  it("renders four lines with seven visible character positions each", () => {
    const project = createQijueProject();
    render(<PoemGrid project={project} onLinesChange={vi.fn()} />);

    expect(screen.getAllByRole("textbox")).toHaveLength(4);
    expect(screen.getAllByTestId("character-slot")).toHaveLength(28);
    for (const role of ["起", "承", "转", "合"]) {
      expect(screen.getByText(role)).toBeTruthy();
    }
  });

  it("labels both lines of each couplet in a seven-character regulated verse", () => {
    const project = createQilvProjectWithCoupletSkeleton();
    render(<PoemGrid project={project} onLinesChange={vi.fn()} />);

    expect(screen.getByText("首联·出句")).toBeTruthy();
    expect(screen.getByText("首联·对句")).toBeTruthy();
    expect(screen.getByText("颔联·出句")).toBeTruthy();
    expect(screen.getByText("颔联·对句")).toBeTruthy();
    expect(screen.getByText("颈联·出句")).toBeTruthy();
    expect(screen.getByText("颈联·对句")).toBeTruthy();
    expect(screen.getByText("尾联·出句")).toBeTruthy();
    expect(screen.getByText("尾联·对句")).toBeTruthy();
  });

  it("does not commit text during IME composition and resumes normal edits afterward", async () => {
    const onLinesChange = vi.fn();
    const project = createQijueProject();
    render(<PoemGrid project={project} onLinesChange={onLinesChange} />);
    const firstLine = screen.getByLabelText("第 1 句，七言");

    fireEvent.compositionStart(firstLine);
    fireEvent.change(firstLine, { target: { value: "长" } });

    expect(onLinesChange).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).toBeNull();

    fireEvent.compositionEnd(firstLine, { data: "长" });

    expect(onLinesChange).toHaveBeenCalledWith([
      { lineId: project.lines[0]!.id, text: "长" }
    ]);

    await Promise.resolve();
    fireEvent.change(firstLine, { target: { value: "长天" } });

    expect(onLinesChange).toHaveBeenLastCalledWith([
      { lineId: project.lines[0]!.id, text: "长天" }
    ]);
  });

  it("pastes four seven-character lines into the grid and warns about extra lines", () => {
    const onLinesChange = vi.fn();
    const project = createQijueProject();
    render(<PoemGrid project={project} onLinesChange={onLinesChange} />);
    const firstLine = screen.getByLabelText("第 1 句，七言");

    fireEvent.paste(firstLine, {
      clipboardData: {
        getData: () =>
          [
            "秋色满江天欲暮",
            "孤帆一片日边来",
            "长风吹起芦花雪",
            "归雁声声入客怀",
            "多余的一句不接收"
          ].join("\n")
      }
    });

    expect(onLinesChange).toHaveBeenCalledWith(
      project.lines.map((line, index) => ({
        lineId: line.id,
        text: [
          "秋色满江天欲暮",
          "孤帆一片日边来",
          "长风吹起芦花雪",
          "归雁声声入客怀"
        ][index]
      }))
    );
    expect(screen.getByRole("status").textContent).toMatch(/只接收前 4 句/);
  });

  it("blocks characters beyond the form limit and explains why", () => {
    const onLinesChange = vi.fn();
    const project = createQijueProject();
    render(<PoemGrid project={project} onLinesChange={onLinesChange} />);
    const firstLine = screen.getByLabelText("第 1 句，七言");

    fireEvent.change(firstLine, {
      target: { value: "秋色满江天欲暮多" }
    });

    expect(onLinesChange).toHaveBeenCalledWith([
      { lineId: project.lines[0]!.id, text: "秋色满江天欲暮" }
    ]);
    expect(screen.getByRole("status").textContent).toMatch(/最多 7 字/);
  });

  it("uses Enter, arrows, and line-start Backspace to move between lines", () => {
    const project = createQijueProject();
    render(<PoemGrid project={project} onLinesChange={vi.fn()} />);
    const firstLine = screen.getByLabelText("第 1 句，七言") as HTMLInputElement;
    const secondLine = screen.getByLabelText("第 2 句，七言") as HTMLInputElement;

    fireEvent.keyDown(firstLine, { key: "Enter" });
    expect(document.activeElement).toBe(secondLine);

    fireEvent.keyDown(secondLine, { key: "ArrowUp" });
    expect(document.activeElement).toBe(firstLine);

    fireEvent.keyDown(firstLine, { key: "ArrowDown" });
    expect(document.activeElement).toBe(secondLine);

    secondLine.setSelectionRange(0, 0);
    fireEvent.keyDown(secondLine, { key: "Backspace" });
    expect(document.activeElement).toBe(firstLine);
  });

  it("selects directly clickable character cells and shows the selected text", () => {
    const project = createQijueProjectWithText([
      "秋色满江天欲暮",
      "孤帆一片日边来",
      "长风吹起芦花雪",
      "归雁声声入客怀"
    ]);
    render(<PoemGrid project={project} onLinesChange={vi.fn()} />);

    const firstCharacter = screen.getByRole("button", {
      name: "第 2 句第 1 字“孤”"
    });
    fireEvent.click(firstCharacter);

    expect(firstCharacter.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText("已选“孤” · 第 1–1 字")).toBeTruthy();
  });

  it("extends the character range with Shift-click and drag", () => {
    const project = createQijueProjectWithText([
      "秋色满江天欲暮",
      "孤帆一片日边来",
      "长风吹起芦花雪",
      "归雁声声入客怀"
    ]);
    render(<PoemGrid project={project} onLinesChange={vi.fn()} />);

    const firstCharacter = screen.getByRole("button", {
      name: "第 2 句第 1 字“孤”"
    });
    const thirdCharacter = screen.getByRole("button", {
      name: "第 2 句第 3 字“一”"
    });

    fireEvent.click(firstCharacter);
    fireEvent.click(thirdCharacter, { shiftKey: true });
    expect(screen.getByText(/已选/).textContent).toBe(
      "已选“孤帆一” · 第 1–3 字"
    );

    fireEvent.pointerDown(firstCharacter, { button: 0, buttons: 1 });
    fireEvent.pointerEnter(thirdCharacter, { buttons: 1 });
    fireEvent.pointerUp(window);
    expect(screen.getByText(/已选/).textContent).toBe(
      "已选“孤帆一” · 第 1–3 字"
    );
  });

  it("reports the real character range when extending with Shift+Right", () => {
    const project = createQijueProjectWithText([
      "秋色满江天欲暮",
      "孤帆一片日边来",
      "长风吹起芦花雪",
      "归雁声声入客怀"
    ]);
    const onSelectionChange = vi.fn();
    render(
      <PoemGrid
        project={project}
        onLinesChange={vi.fn()}
        onSelectionChange={onSelectionChange}
      />
    );

    const secondCharacter = screen.getByRole("button", {
      name: "第 2 句第 2 字“帆”"
    });
    secondCharacter.focus();
    fireEvent.keyDown(secondCharacter, {
      key: "ArrowRight",
      shiftKey: true
    });

    expect(onSelectionChange).toHaveBeenLastCalledWith(1, {
      start: 1,
      end: 3
    });
  });

  it("uses roving character focus with arrow navigation and keyboard locking", () => {
    const project = createQijueProjectWithText([
      "秋色满江天欲暮",
      "孤帆一片日边来",
      "长风吹起芦花雪",
      "归雁声声入客怀"
    ]);
    const onLockChanges = vi.fn();
    render(
      <PoemGrid
        project={project}
        onLinesChange={vi.fn()}
        onLockChanges={onLockChanges}
      />
    );

    expect(
      screen
        .getAllByTestId("character-slot")
        .filter((button) => button.getAttribute("tabindex") === "0")
    ).toHaveLength(4);

    const firstCharacter = screen.getByRole("button", {
      name: "第 2 句第 1 字“孤”"
    });
    const secondCharacter = screen.getByRole("button", {
      name: "第 2 句第 2 字“帆”"
    });
    const thirdCharacter = screen.getByRole("button", {
      name: "第 2 句第 3 字“一”"
    });

    firstCharacter.focus();
    fireEvent.keyDown(firstCharacter, { key: "ArrowRight" });
    expect(document.activeElement).toBe(secondCharacter);

    fireEvent.keyDown(secondCharacter, { key: "ArrowLeft" });
    expect(document.activeElement).toBe(firstCharacter);

    fireEvent.keyDown(firstCharacter, {
      key: "ArrowRight",
      shiftKey: true
    });
    fireEvent.keyDown(secondCharacter, {
      key: "ArrowRight",
      shiftKey: true
    });
    expect(document.activeElement).toBe(thirdCharacter);
    expect(screen.getByText(/已选/).textContent).toBe(
      "已选“孤帆一” · 第 1–3 字"
    );

    fireEvent.keyDown(thirdCharacter, { key: "Enter" });
    expect(onLockChanges).toHaveBeenCalledWith([
      {
        lineId: project.lines[1]!.id,
        locks: [{ start: 0, end: 3, level: "word" }]
      }
    ]);
  });

  it("marks locked character cells and unlocks a saved range", () => {
    const project = createQijueProjectWithText([
      "秋色满江天欲暮",
      "孤帆一片日边来",
      "长风吹起芦花雪",
      "归雁声声入客怀"
    ]);
    const lockedProject = {
      ...project,
      lines: project.lines.map((line, index) =>
        index === 1
          ? {
              ...line,
              locks: [{ start: 0, end: 2, level: "word" as const }]
            }
          : line
      )
    };
    const onLockChanges = vi.fn();
    render(
      <PoemGrid
        project={lockedProject}
        onLinesChange={vi.fn()}
        onLockChanges={onLockChanges}
      />
    );

    expect(
      screen.getByRole("button", { name: "第 2 句第 1 字“孤”，已锁定" })
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "第 2 句第 1 字“孤”，已锁定" })
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: "解除第 2 句第 1–2 字的锁定"
      })
    );

    expect(onLockChanges).toHaveBeenCalledWith([
      { lineId: lockedProject.lines[1]!.id, locks: [] }
    ]);
  });
});
