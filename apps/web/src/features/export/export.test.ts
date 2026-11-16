import { describe, expect, it } from "vitest";

import { createBlankProject, type PoemProject } from "@zhuoju/poetry-core";

import {
  ProjectImportError,
  importProjectJson,
  recoverProjectFromRaw,
  toProjectJson,
  toText
} from "./exportProject.js";

function sampleProject(): PoemProject {
  const project = createBlankProject({
    id: "project-internal-id",
    title: "秋江晚望",
    form: "qijue",
    now: "2026-11-17T00:00:00Z"
  });
  return {
    ...project,
    dataVersion: "2026.11.17",
    lines: project.lines.map((line, index) => ({
      ...line,
      text: ["秋色满江天欲暮", "孤帆一片日边来", "长风吹起芦花雪", "归雁声声入客怀"][
        index
      ]!,
      locks: index === 0 ? [{ start: 0, end: 2, level: "word" }] : []
    }))
  };
}

describe("project text export", () => {
  it("exports readable poetry without internal IDs or snapshot internals", () => {
    const text = toText(sampleProject());

    expect(text).toContain("# 秋江晚望");
    expect(text).toContain("秋色满江天欲暮");
    expect(text).not.toContain("project-internal-id");
    expect(text).not.toContain("projectHash");
    expect(text).not.toContain("schemaVersion");
  });
});

describe("project JSON transfer", () => {
  it("round-trips a strict project with locks and version metadata", () => {
    const project = sampleProject();
    const json = toProjectJson(project);
    const imported = importProjectJson(json);

    expect(imported).toEqual(project);
    expect(imported.dataVersion).toBe("2026.11.17");
    expect(imported.lines[0]?.locks).toHaveLength(1);
  });

  it("returns field-level errors for corrupt JSON without mutating anything", () => {
    expect(() => importProjectJson("{bad json")).toThrow(ProjectImportError);

    const invalid = { ...sampleProject(), schemaVersion: 2 };
    try {
      importProjectJson(JSON.stringify(invalid));
      throw new Error("expected import to fail");
    } catch (error) {
      expect(error).toBeInstanceOf(ProjectImportError);
      expect((error as ProjectImportError).issues.some((issue) => issue.path.includes("schemaVersion"))).toBe(
        true
      );
    }
  });

  it("can recover a valid project from an imported raw object", () => {
    const project = sampleProject();

    expect(recoverProjectFromRaw(project)).toEqual(project);
    expect(() => recoverProjectFromRaw({ broken: true })).toThrow(ProjectImportError);
  });
});
