import { describe, expect, it } from "vitest";

import { FORM_LAYOUTS, createBlankProject } from "../src/forms.js";

describe("form layouts", () => {
  it.each([
    ["wujue", 4, 5],
    ["qijue", 4, 7],
    ["wulv", 8, 5],
    ["qilv", 8, 7]
  ] as const)("lays out %s as %i lines of %i characters", (form, lineCount, lineLength) => {
    expect(FORM_LAYOUTS[form]).toMatchObject({ lineCount, charactersPerLine: lineLength });
  });
});

describe("createBlankProject", () => {
  it.each([
    ["wujue", 4, 5],
    ["qijue", 4, 7],
    ["wulv", 8, 5],
    ["qilv", 8, 7]
  ] as const)("creates a scratch %s with neutral tone placeholders", (form, lineCount, length) => {
    const project = createBlankProject({
      id: "project-1",
      now: "2026-11-17T00:00:00Z",
      form
    });

    expect(project.status).toBe("scratch");
    expect(project.form).toMatchObject({ type: form, rhymeBook: "pingshui" });
    expect(project.lines).toHaveLength(lineCount);
    expect(project.lines.every((line) => line.text === "")).toBe(true);
    expect(project.lines.every((line) => line.tonePattern.length === length)).toBe(true);
    expect(
      project.lines.every((line) => line.tonePattern.every((tone) => tone === "free"))
    ).toBe(true);
  });

  it("creates an unformed scratch project without invented poem lines", () => {
    const project = createBlankProject({
      id: "project-2",
      now: "2026-11-17T00:00:00Z"
    });

    expect(project.form).toBeNull();
    expect(project.lines).toEqual([]);
    expect(project.brief.rawInputs).toEqual([]);
  });

  it("gives each project independent brief arrays", () => {
    const first = createBlankProject({ id: "project-1", now: "2026-11-17T00:00:00Z" });
    const second = createBlankProject({ id: "project-2", now: "2026-11-17T00:00:00Z" });

    first.brief.rawInputs.push("只属于第一份草稿");

    expect(second.brief.rawInputs).toEqual([]);
  });

  it("copies caller-provided brief arrays", () => {
    const rawInputs = ["原始输入"];
    const project = createBlankProject({
      id: "project-1",
      now: "2026-11-17T00:00:00Z",
      brief: {
        rawInputs,
        mustInclude: ["秋"],
        forbidden: [],
        notes: "保留意脉"
      }
    });

    rawInputs.push("调用方后续修改");

    expect(project.brief.rawInputs).toEqual(["原始输入"]);
  });
});
