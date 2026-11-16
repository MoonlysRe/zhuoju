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

describe("PoemGrid", () => {
  it("renders four lines with seven visible character positions each", () => {
    const project = createQijueProject();
    render(<PoemGrid project={project} onLinesChange={vi.fn()} />);

    expect(screen.getAllByRole("textbox")).toHaveLength(4);
    expect(screen.getAllByTestId("character-slot")).toHaveLength(28);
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
});
