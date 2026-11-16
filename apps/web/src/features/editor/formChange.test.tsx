import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createBlankProject, type PoemProject } from "@zhuoju/poetry-core";

import { FormChangeDialog } from "./FormChangeDialog.js";
import {
  applyFormChange,
  applyRhymeChange,
  changeForm,
  previewRhymeChange
} from "./formChange.js";

afterEach(() => {
  cleanup();
});

function createQijueProject(): PoemProject {
  const project = createBlankProject({
    id: "project-1",
    form: "qijue",
    now: "2026-11-17T00:00:00Z"
  });
  const texts = [
    "秋色满江天欲暮",
    "孤帆一片日边来",
    "长风吹起芦花雪",
    "归雁声声入客怀"
  ];
  return {
    ...project,
    lines: project.lines.map((line, index) => ({
      ...line,
      text: texts[index]!,
      rhymeMark: index === 1 || index === 3
    }))
  };
}

describe("form changes", () => {
  it("previews incompatible seven-character lines as dropped without mutating the project", () => {
    const project = createQijueProject();

    const preview = changeForm(project, "wujue");

    expect(preview.droppedLines).toHaveLength(4);
    expect(project.form?.type).toBe("qijue");
    expect(project.lines.map((line) => line.text)).toContain("秋色满江天欲暮");
  });

  it("requires confirmation and saves a snapshot before applying dropped lines", () => {
    const project = createQijueProject();
    const preview = changeForm(project, "wujue");

    expect(() => applyFormChange(project, preview, false)).toThrow(/确认/);

    const changed = applyFormChange(project, preview, true, {
      id: "snapshot-form",
      now: "2026-11-17T01:00:00Z"
    });

    expect(changed.form?.type).toBe("wujue");
    expect(changed.lines.every((line) => line.text === "")).toBe(true);
    expect(changed.snapshots.at(-1)).toMatchObject({
      reason: "form_change",
      project: {
        form: {
          type: "qijue"
        }
      }
    });
  });

  it("lists incompatible rhyme feet and saves a snapshot after confirmation", () => {
    const project = createQijueProject();
    const preview = previewRhymeChange(project, "xinyun");

    expect(preview.rhymeConflictLineIds).toEqual([
      project.lines[1]!.id,
      project.lines[3]!.id
    ]);

    const changed = applyRhymeChange(project, preview, preview.rhymeConflictLineIds, {
      id: "snapshot-rhyme",
      now: "2026-11-17T02:00:00Z"
    });

    expect(changed.form?.rhymeBook).toBe("xinyun");
    expect(changed.snapshots.at(-1)?.reason).toBe("rhyme_change");
  });

  it("shows kept, dropped, and rhyme-conflict information in the confirmation dialog", () => {
    const preview = changeForm(createQijueProject(), "wujue");
    const onConfirm = vi.fn();
    render(
      <FormChangeDialog preview={preview} onCancel={vi.fn()} onConfirm={onConfirm} />
    );

    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText(/将删除 4 句/)).toBeTruthy();
    expect(screen.getByText("秋色满江天欲暮")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "确认改体" }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it("requires every conflicting rhyme foot to be checked before confirming", () => {
    const preview = previewRhymeChange(createQijueProject(), "xinyun");
    const onConfirm = vi.fn();
    render(
      <FormChangeDialog preview={preview} onCancel={vi.fn()} onConfirm={onConfirm} />
    );
    const confirmButton = screen.getByRole("button", {
      name: "确认改韵"
    }) as HTMLButtonElement;

    expect(confirmButton.disabled).toBe(true);

    fireEvent.click(screen.getByLabelText("孤帆一片日边来"));
    fireEvent.click(screen.getByLabelText("归雁声声入客怀"));

    expect(confirmButton.disabled).toBe(false);
    fireEvent.click(confirmButton);
    expect(onConfirm).toHaveBeenCalledWith(preview.rhymeConflictLineIds);
  });
});
