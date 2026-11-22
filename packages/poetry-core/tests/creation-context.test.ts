import { describe, expect, it } from "vitest";

import {
  PoemProjectSchema,
  createBlankProject,
  type CreationContext
} from "../src/index.js";

function context(): CreationContext {
  return {
    schemaVersion: 1,
    stage: "skeleton",
    seed: "孤灯",
    questions: [
      {
        id: "question-1",
        prompt: "这盏灯更接近哪一种情绪？",
        options: ["等待", "坚守", "追忆"],
        whyItMatters: "决定全诗的情绪方向。",
        status: "answered",
        answer: "等待",
        origin: "user",
        basisRevision: 2
      }
    ],
    directions: [
      {
        id: "direction-1",
        title: "灯在，人未归",
        structure: "起承转合",
        materialDirections: ["更漏", "窗影"],
        risk: "避免直接解释等待。",
        status: "selected",
        origin: "ai",
        basisRevision: 2
      }
    ],
    skeleton: [
      {
        id: "slot-1",
        role: "起",
        purpose: "建立孤灯与夜色",
        materialDirection: "更漏",
        selected: true
      },
      {
        id: "slot-2",
        role: "承",
        purpose: "写等待中的时间",
        materialDirection: "窗影",
        selected: true
      },
      {
        id: "slot-3",
        role: "转",
        purpose: "引出记忆中的人",
        selected: true
      },
      {
        id: "slot-4",
        role: "合",
        purpose: "回到灯与人仍未归",
        selected: true
      }
    ],
    references: [
      {
        id: "reference-1",
        kind: "corpus_line",
        text: "孤灯不明思欲绝",
        sourceName: "测试语料",
        sourceTier: "secondary",
        status: "suggested"
      },
      {
        id: "reference-2",
        kind: "ai_association",
        text: "灯花、残更、空庭",
        sourceName: "AI 联想",
        sourceTier: "ai_association",
        status: "suggested"
      }
    ],
    revision: 2,
    updatedAt: "2026-11-21T12:00:00Z"
  };
}

describe("creation context schema", () => {
  it("round-trips a structured creation context", () => {
    const project = createBlankProject({
      id: "context-project",
      form: "qijue",
      creationContext: context(),
      now: "2026-11-21T12:00:00Z"
    });

    expect(PoemProjectSchema.parse(project).creationContext).toEqual(context());
  });

  it("keeps legacy projects without context valid", () => {
    const project = createBlankProject({
      id: "legacy-project",
      now: "2026-11-21T12:00:00Z"
    });

    expect(PoemProjectSchema.parse(project)).not.toHaveProperty(
      "creationContext"
    );
  });

  it("rejects duplicate ids inside each context collection", () => {
    const project = createBlankProject({
      id: "duplicate-question-project",
      form: "qijue",
      creationContext: {
        ...context(),
        questions: [
          ...context().questions,
          {
            ...context().questions[0]!,
            prompt: "第二个问题"
          }
        ]
      }
    });

    expect(() => PoemProjectSchema.parse(project)).toThrow(/Duplicate id/);
  });

  it("allows at most one selected direction", () => {
    const project = createBlankProject({
      id: "two-directions-project",
      form: "qijue",
      creationContext: {
        ...context(),
        directions: [
          ...context().directions,
          {
            ...context().directions[0]!,
            id: "direction-2",
            title: "灯只是旧物"
          }
        ]
      }
    });

    expect(() => PoemProjectSchema.parse(project)).toThrow(
      /At most one creation direction/
    );
  });

  it("rejects non-http reference URLs", () => {
    const project = createBlankProject({
      id: "bad-url-project",
      form: "qijue",
      creationContext: {
        ...context(),
        references: [
          {
            ...context().references[0]!,
            sourceUrl: "ftp://example.com/poem"
          }
        ]
      }
    });

    expect(() => PoemProjectSchema.parse(project)).toThrow(/HTTP or HTTPS/);
  });

  it("does not allow AI associations to be promoted to historical evidence", () => {
    const project = createBlankProject({
      id: "promoted-ai-reference",
      form: "qijue",
      creationContext: {
        ...context(),
        references: [
          {
            ...context().references[1]!,
            sourceTier: "secondary"
          }
        ]
      }
    });

    expect(() => PoemProjectSchema.parse(project)).toThrow(
      /AI associations must remain AI associations/
    );
  });

  it("deep-copies mutable context collections", () => {
    const source = context();
    const project = createBlankProject({
      id: "copy-project",
      form: "qijue",
      creationContext: source,
      now: "2026-11-21T12:00:00Z"
    });

    source.questions[0]!.options.push("新的选项");
    source.directions[0]!.materialDirections.push("新的材料");
    source.skeleton[0]!.purpose = "被外部修改";
    source.references[0]!.text = "被外部修改";

    expect(project.creationContext?.questions[0]?.options).toEqual([
      "等待",
      "坚守",
      "追忆"
    ]);
    expect(project.creationContext?.directions[0]?.materialDirections).toEqual([
      "更漏",
      "窗影"
    ]);
    expect(project.creationContext?.skeleton[0]?.purpose).toBe(
      "建立孤灯与夜色"
    );
    expect(project.creationContext?.references[0]?.text).toBe(
      "孤灯不明思欲绝"
    );
  });
});
