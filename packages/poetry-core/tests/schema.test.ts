import { describe, expect, it } from "vitest";

import {
  CreationContextSchema,
  CreationReferenceSchema,
  PoemProjectSchema
} from "../src/schema.js";
import type { PoemProject } from "../src/types.js";

function makeProject(): PoemProject {
  return {
    schemaVersion: 1,
    id: "project-1",
    title: "秋日测试",
    status: "scratch",
    skillLevel: "beginner",
    brief: {
      rawInputs: ["写一首秋日晚归"],
      theme: "秋日",
      mustInclude: [],
      forbidden: [],
      notes: ""
    },
    form: {
      type: "qijue",
      rhymeBook: "pingshui",
      firstLineRhymes: true
    },
    lines: Array.from({ length: 4 }, (_, index) => ({
      id: `line-${index + 1}`,
      text: "",
      locks: [],
      spans: [],
      tonePattern: Array<"ping" | "ze" | "free">(7).fill("free"),
      rhymeMark: index === 1 || index === 3
    })),
    sourcesUsed: [],
    snapshots: [],
    adoptedAiRecords: [],
    dataVersion: "2026.11.17",
    coreVersion: "1.0.0",
    createdAt: "2026-11-17T00:00:00Z",
    updatedAt: "2026-11-17T00:00:00Z"
  };
}

describe("PoemProjectSchema", () => {
  it("accepts a strict valid project", () => {
    expect(PoemProjectSchema.safeParse(makeProject()).success).toBe(true);
  });

  it("rejects an unknown schema version", () => {
    const project = { ...makeProject(), schemaVersion: 2 };

    expect(PoemProjectSchema.safeParse(project).success).toBe(false);
  });

  it("rejects missing required fields", () => {
    const project = makeProject();
    Reflect.deleteProperty(project, "brief");

    expect(PoemProjectSchema.safeParse(project).success).toBe(false);
  });

  it("rejects undeclared fields", () => {
    const project = { ...makeProject(), unexpected: true };

    expect(PoemProjectSchema.safeParse(project).success).toBe(false);
  });

  it("rejects a span outside the line text", () => {
    const project = makeProject();
    project.lines[0] = {
      ...project.lines[0]!,
      text: "一二三四五六七",
      spans: [{ start: 0, end: 8, origin: "user" }]
    };

    expect(PoemProjectSchema.safeParse(project).success).toBe(false);
  });

  it("rejects overlapping spans", () => {
    const project = makeProject();
    project.lines[0] = {
      ...project.lines[0]!,
      text: "一二三四五六七",
      spans: [
        { start: 0, end: 3, origin: "user" },
        { start: 2, end: 5, origin: "user" }
      ]
    };

    expect(PoemProjectSchema.safeParse(project).success).toBe(false);
  });

  it("rejects an out-of-bounds lock", () => {
    const project = makeProject();
    project.lines[0] = {
      ...project.lines[0]!,
      text: "一二三",
      locks: [{ start: 2, end: 4, level: "word" }]
    };

    expect(PoemProjectSchema.safeParse(project).success).toBe(false);
  });

  it("requires sourceId for exact quotes and adaptations", () => {
    const project = makeProject();
    project.lines[0] = {
      ...project.lines[0]!,
      text: "一二三四五六七",
      spans: [{ start: 0, end: 7, origin: "exact_quote" }]
    };

    expect(PoemProjectSchema.safeParse(project).success).toBe(false);
  });

  it("requires aiRecordId for AI-origin spans", () => {
    const project = makeProject();
    project.lines[0] = {
      ...project.lines[0]!,
      text: "一二三四五六七",
      spans: [{ start: 0, end: 7, origin: "ai" }]
    };

    expect(PoemProjectSchema.safeParse(project).success).toBe(false);
  });

  it("requires span references to exist in the project", () => {
    const project = makeProject();
    project.lines[0] = {
      ...project.lines[0]!,
      text: "一二三四五六七",
      spans: [{ start: 0, end: 7, origin: "exact_quote", sourceId: "missing-source" }]
    };

    expect(PoemProjectSchema.safeParse(project).success).toBe(false);
  });

  it("rejects form line-count mismatches", () => {
    const project = makeProject();
    project.lines = project.lines.slice(0, 3);

    expect(PoemProjectSchema.safeParse(project).success).toBe(false);
  });

  it("rejects tone placeholder counts that do not match the form", () => {
    const project = makeProject();
    project.lines[0] = {
      ...project.lines[0]!,
      tonePattern: ["free"]
    };

    expect(PoemProjectSchema.safeParse(project).success).toBe(false);
  });

  it("rejects non-http evidence URLs", () => {
    const project = makeProject();
    project.sourcesUsed = [
      {
        id: "source-1",
        originalText: "原文",
        sourceName: "不可执行来源",
        sourceUrl: "javascript:alert(1)",
        sourceTier: "primary",
        isAiSummary: false
      }
    ];

    expect(PoemProjectSchema.safeParse(project).success).toBe(false);
  });

  it("requires adopted AI records to target an existing line", () => {
    const project = makeProject();
    project.adoptedAiRecords = [
      {
        id: "ai-1",
        provider: "fake",
        model: "fake-model",
        promptSnapshot: "test prompt",
        generatedAt: "2026-11-17T00:00:00Z",
        adoptedText: "一二三四五六七",
        adoptedLineId: "missing-line",
        adoptedRange: { start: 0, end: 7, origin: "ai", aiRecordId: "ai-1" }
      }
    ];

    expect(PoemProjectSchema.safeParse(project).success).toBe(false);
  });

  it("keeps legacy AI prompt snapshots valid without evidence ids", () => {
    const project = makeProject();
    project.adoptedAiRecords = [
      {
        id: "ai-legacy",
        provider: "fake",
        model: "fake-model",
        promptSnapshot: "legacy prompt",
        generatedAt: "2026-11-17T00:00:00Z",
        adoptedText: "一二三四五六七",
        adoptedLineId: "line-1",
        adoptedRange: {
          start: 0,
          end: 7,
          origin: "ai",
          aiRecordId: "ai-legacy"
        }
      }
    ];

    expect(PoemProjectSchema.safeParse(project).success).toBe(true);
  });

  it("accepts audited AI prompt snapshots and evidence ids", () => {
    const project = makeProject();
    project.sourcesUsed = [
      {
        id: "source-1",
        originalText: "月落乌啼霜满天",
        sourceName: "维基文库",
        sourceTier: "web",
        isAiSummary: false
      }
    ];
    project.adoptedAiRecords = [
      {
        id: "ai-audited",
        provider: "deepseek",
        model: "deepseek-v4-pro",
        promptSnapshot: {
          schemaVersion: 1,
          revision: 7,
          seedHash: "fnv1a64:e5bb90319d587bda",
          briefTheme: "孤灯待归"
        },
        evidenceIds: ["source-1"],
        generatedAt: "2026-11-17T00:00:00Z",
        adoptedText: "一二三四五六七",
        adoptedLineId: "line-1",
        adoptedRange: {
          start: 0,
          end: 7,
          origin: "ai",
          aiRecordId: "ai-audited"
        }
      }
    ];

    expect(PoemProjectSchema.safeParse(project).success).toBe(true);
  });
});

describe("CreationContextSchema", () => {
  const context = {
    schemaVersion: 1,
    stage: "skeleton",
    seed: "秋夜",
    questions: [],
    directions: [],
    skeleton: [],
    references: [],
    revision: 2,
    updatedAt: "2026-11-22T00:00:00.000Z"
  } as const;

  it("keeps legacy contexts without interpretations valid", () => {
    expect(CreationContextSchema.safeParse(context).success).toBe(true);
  });

  it("validates interpretation status and applied targets", () => {
    const parsed = CreationContextSchema.safeParse({
      ...context,
      interpretations: [
        {
          id: "interpretation-1",
          text: "后来觉得等待是时间本身。",
          createdAt: "2026-11-22T00:01:00.000Z",
          updateTargets: ["directions", "questions"],
          requestId: "request-1",
          status: "applied",
          appliedTargets: ["directions", "questions"]
        }
      ]
    });

    expect(parsed.success).toBe(true);
  });

  it("rejects unknown interpretation status", () => {
    const parsed = CreationContextSchema.safeParse({
      ...context,
      interpretations: [
        {
          id: "interpretation-1",
          text: "补充",
          createdAt: "2026-11-22T00:01:00.000Z",
          updateTargets: [],
          status: "queued",
          appliedTargets: []
        }
      ]
    });

    expect(parsed.success).toBe(false);
  });
});

describe("CreationReferenceSchema", () => {
  it("accepts a verified allusion reference with source metadata", () => {
    const reference = {
      id: "reference-allusion-1",
      kind: "verified_allusion",
      referenceId: "allusion-zhuangzhou-mengdie",
      text: "庄周梦蝶",
      excerpt: "物我难分，常写梦境与身世之感。",
      sourceName: "庄子·齐物论",
      sourceUrl:
        "https://ctext.org/zhuangzi/adjustment-of-controversies/zh",
      sourceTier: "primary",
      status: "pinned",
      dataVersion: "2026.12.1",
      matchReason: "匹配方向：梦、自照"
    };

    expect(CreationReferenceSchema.safeParse(reference).success).toBe(true);
  });

  it("rejects a verified allusion using the AI source tier", () => {
    expect(
      CreationReferenceSchema.safeParse({
        id: "reference-allusion-1",
        kind: "verified_allusion",
        referenceId: "allusion-1",
        text: "庄周梦蝶",
        sourceName: "待核实",
        sourceTier: "ai_association",
        status: "suggested"
      }).success
    ).toBe(false);
  });

  it("keeps existing corpus references backward compatible", () => {
    expect(
      CreationReferenceSchema.safeParse({
        id: "reference-corpus-1",
        kind: "corpus_line",
        text: "空山新雨后",
        sourceName: "王维 · 山居秋暝",
        sourceTier: "secondary",
        status: "suggested"
      }).success
    ).toBe(true);
  });
});
