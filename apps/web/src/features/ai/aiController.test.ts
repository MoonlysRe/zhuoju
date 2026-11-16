import { describe, expect, it } from "vitest";

import { createBlankProject } from "@zhuoju/poetry-core";

import { adoptAiText } from "./aiController.js";

describe("adoptAiText", () => {
  it("creates an AI snapshot and source record only on adoption", () => {
    const project = createBlankProject({
      id: "project-1",
      form: "qijue",
      now: "2026-11-17T00:00:00Z"
    });

    const result = adoptAiText(project, {
      lineIndex: 0,
      text: "秋色满江天欲暮",
      mode: "adopt",
      provider: "fake",
      model: "fake-model"
    });

    expect(result.project.lines[0]?.text).toBe("秋色满江天欲暮");
    expect(result.project.snapshots.at(-1)?.reason).toBe("ai_adoption");
    expect(result.record.adoptedRange.origin).toBe("ai");
  });

  it("rejects locked changes and uses ai_edited for rewritten adoption", () => {
    const project = createBlankProject({
      id: "project-1",
      form: "qijue",
      now: "2026-11-17T00:00:00Z"
    });
    project.lines[0] = {
      ...project.lines[0]!,
      text: "秋色满江天欲暮",
      locks: [{ start: 0, end: 2, level: "word" }]
    };

    expect(() =>
      adoptAiText(project, {
        lineIndex: 0,
        text: "春色满江天欲晚",
        mode: "adopt",
        provider: "fake",
        model: "fake-model"
      })
    ).toThrow();

    const rewritten = adoptAiText(project, {
      lineIndex: 0,
      text: "秋色满江天欲晚",
      mode: "rewrite",
      provider: "fake",
      model: "fake-model"
    });
    expect(rewritten.record.adoptedRange.origin).toBe("ai_edited");
  });
});
