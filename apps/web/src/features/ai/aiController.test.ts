import { describe, expect, it } from "vitest";

import { createBlankProject } from "@zhuoju/poetry-core";

import { adoptAiText } from "./aiController.js";
import { hashProject } from "../editor/snapshots.js";

const auditPromptSnapshot = {
  schemaVersion: 1 as const,
  revision: 0,
  seedHash: "fnv1a64:cbf29ce484222325",
  briefTheme: ""
};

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
      model: "fake-model",
      promptSnapshot: auditPromptSnapshot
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
        model: "fake-model",
        promptSnapshot: auditPromptSnapshot
      })
    ).toThrow();

    const rewritten = adoptAiText(project, {
      lineIndex: 0,
      text: "秋色满江天欲晚",
      mode: "rewrite",
      provider: "fake",
      model: "fake-model",
      promptSnapshot: auditPromptSnapshot
    });
    expect(rewritten.record.adoptedRange.origin).toBe("ai_edited");
  });

  it("replaces only the selected range and records exact partial provenance", () => {
    const project = createBlankProject({
      id: "project-partial",
      form: "qijue",
      now: "2026-11-22T00:00:00Z"
    });
    project.lines[0] = {
      ...project.lines[0]!,
      text: "春风又绿江南岸"
    };

    const result = adoptAiText(project, {
      lineIndex: 0,
      text: "入青山",
      start: 2,
      end: 5,
      mode: "adopt",
      provider: "fake",
      model: "fake-model",
      promptSnapshot: auditPromptSnapshot,
      now: "2026-11-22T01:00:00Z"
    });

    expect(result.project.lines[0]?.text).toBe("春风入青山南岸");
    expect(result.project.lines[0]?.spans).toEqual([
      {
        start: 2,
        end: 5,
        origin: "ai",
        aiRecordId: result.record.id
      }
    ]);
    expect(result.record.adoptedText).toBe("入青山");
    expect(result.record.adoptedRange).toEqual({
      start: 2,
      end: 5,
      origin: "ai",
      aiRecordId: result.record.id
    });
  });

  it("removes intersecting provenance and shifts later spans by the length delta", () => {
    const project = createBlankProject({
      id: "project-provenance",
      form: "qijue",
      now: "2026-11-22T00:00:00Z"
    });
    project.lines[0] = {
      ...project.lines[0]!,
      text: "春风又绿江南",
      spans: [
        { start: 0, end: 2, origin: "user" },
        { start: 3, end: 5, origin: "user" },
        { start: 5, end: 6, origin: "user" }
      ]
    };

    const result = adoptAiText(project, {
      lineIndex: 0,
      text: "入青山青",
      start: 2,
      end: 5,
      mode: "adopt",
      provider: "fake",
      model: "fake-model",
      promptSnapshot: auditPromptSnapshot,
      now: "2026-11-22T01:00:00Z"
    });

    expect(result.project.lines[0]?.text).toBe("春风入青山青南");
    expect(result.project.lines[0]?.spans).toEqual([
      { start: 0, end: 2, origin: "user" },
      {
        start: 2,
        end: 6,
        origin: "ai",
        aiRecordId: result.record.id
      },
      { start: 6, end: 7, origin: "user" }
    ]);
  });

  it("rejects a partial adoption that changes a locked character", () => {
    const project = createBlankProject({
      id: "project-locked-selection",
      form: "qijue",
      now: "2026-11-22T00:00:00Z"
    });
    project.lines[0] = {
      ...project.lines[0]!,
      text: "春风又绿江南岸",
      locks: [{ start: 3, end: 4, level: "character" }]
    };

    expect(() =>
      adoptAiText(project, {
        lineIndex: 0,
        text: "入山青",
        start: 2,
        end: 5,
        mode: "adopt",
        provider: "fake",
        model: "fake-model",
        promptSnapshot: auditPromptSnapshot
      })
    ).toThrow(/锁定/);
  });

  it("records the model, evidence ids, and prompt audit snapshot", () => {
    const project = createBlankProject({
      id: "project-audit",
      form: "qijue",
      now: "2026-11-22T00:00:00Z"
    });
    project.sourcesUsed = [
      {
        id: "s1",
        originalText: "月落乌啼霜满天",
        sourceName: "维基文库",
        sourceTier: "web",
        isAiSummary: false
      }
    ];
    const promptSnapshot = {
      schemaVersion: 1 as const,
      revision: 7,
      seedHash: "fnv1a64:e5bb90319d587bda",
      briefTheme: "孤灯待归"
    };

    const result = adoptAiText(project, {
      lineIndex: 0,
      text: "月落乌啼霜满天",
      mode: "adopt",
      provider: "deepseek",
      model: "deepseek-v4-pro",
      evidenceIds: ["s1"],
      promptSnapshot,
      now: "2026-11-22T01:00:00Z"
    });

    expect(result.record).toMatchObject({
      model: "deepseek-v4-pro",
      evidenceIds: ["s1"],
      promptSnapshot
    });
    expect(result.project.snapshots.at(-1)?.projectHash).toBe(
      hashProject(project)
    );
  });
});
