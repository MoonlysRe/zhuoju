import { describe, expect, it } from "vitest";

import {
  PoemProjectSchema,
  createBlankProject
} from "@zhuoju/poetry-core";

import {
  addAllusionReference,
  addCorpusReferences,
  applyBriefRoutes,
  answerQuestion,
  createSeedContext,
  markCreationContextDerivedStale,
  removeAllusionReference,
  selectDirection,
  setAllusionReferenceStatus,
  touchCreationContext
} from "./creationContext.js";

const NOW = "2026-11-21T12:00:00.000Z";
const LATER = "2026-11-21T12:05:00.000Z";

describe("creation context builder", () => {
  it("turns a one-word seed into an explorable local context", () => {
    const context = createSeedContext("孤灯", NOW);

    expect(context).toMatchObject({
      schemaVersion: 1,
      stage: "seed",
      seed: "孤灯",
      revision: 1,
      updatedAt: NOW,
      references: []
    });
    expect(context.questions).toHaveLength(1);
    expect(context.questions[0]).toMatchObject({
      status: "pending",
      origin: "local"
    });
    expect(context.questions[0]?.options).toHaveLength(3);
    expect(context.directions).toHaveLength(3);
    expect(context.directions.map((direction) => direction.title)).toEqual([
      "顺着最自然的情绪写",
      "换一个更新的观察角度",
      "反写或打破直觉"
    ]);
    expect(context.directions.every((direction) => direction.origin === "local")).toBe(
      true
    );
    expect(context.skeleton).toEqual([]);
  });

  it("replaces local fallback routes with AI routes without changing the seed", () => {
    const initial = createSeedContext("孤灯", NOW);
    const routed = applyBriefRoutes(
      initial,
      [
        {
          kind: "safe",
          title: "灯在，人未归",
          structure: "起灯，承夜，转人，合未归",
          materialDirections: ["门扉", "更漏"],
          risk: "容易落入常见等待意象。"
        },
        {
          kind: "novel",
          title: "灯为旧证",
          structure: "起灯，承旧物，转时间，合现实",
          materialDirections: ["灯花", "窗纸"],
          risk: "象征不能过重。"
        },
        {
          kind: "contrarian",
          title: "并非为人守灯",
          structure: "起守候，承反转，转自守，合灯明",
          materialDirections: ["灯油", "空屋"],
          risk: "不要滑向说理。"
        }
      ],
      NOW,
      [
        {
          prompt: "这盏孤灯是在等谁？",
          options: ["等未归的人", "守自己的灯"],
          whyItMatters: "它决定结尾落在人物还是自守。"
        }
      ]
    );

    expect(routed.seed).toBe("孤灯");
    expect(routed.revision).toBe(2);
    expect(routed.directions.map((direction) => direction.title)).toEqual([
      "灯在，人未归",
      "灯为旧证",
      "并非为人守灯"
    ]);
    expect(routed.directions.every((direction) => direction.status === "suggested")).toBe(
      true
    );
    expect(routed.references).toHaveLength(3);
    expect(routed.references).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: "ai_association",
          sourceName: "AI 联想",
          sourceTier: "ai_association"
        })
      ])
    );
    expect(routed.questions).toHaveLength(1);
    expect(routed.questions[0]).toMatchObject({
      prompt: "这盏孤灯是在等谁？",
      options: ["等未归的人", "守自己的灯"],
      status: "pending"
    });
  });

  it("keeps all initial AI questions and marks them as round one", () => {
    const initial = createSeedContext("多个意象的复杂立意", NOW);
    const questions = Array.from({ length: 4 }, (_, index) => ({
      prompt: `第 ${index + 1} 个关键问题`,
      options: [`方向 ${index + 1}A`, `方向 ${index + 1}B`],
      whyItMatters: "它决定一个独立维度。"
    }));
    const routed = applyBriefRoutes(
      initial,
      [
        {
          kind: "safe",
          title: "稳妥",
          structure: "先景后情",
          materialDirections: ["月色"],
          risk: "常见"
        },
        {
          kind: "novel",
          title: "创新",
          structure: "换视角",
          materialDirections: ["灯火"],
          risk: "转折"
        },
        {
          kind: "contrarian",
          title: "反向",
          structure: "先立后破",
          materialDirections: ["空席"],
          risk: "解释"
        }
      ],
      NOW,
      questions
    );

    expect(routed.questions).toHaveLength(4);
    expect(routed.questions.every((question) => question.round === 1)).toBe(true);
  });

  it("preserves a user's answer and direction when AI arrives late", () => {
    const initial = createSeedContext("孤灯", NOW);
    const answered = answerQuestion(
      initial,
      initial.questions[0]!.id,
      "等待与未归",
      NOW
    );
    const selected = selectDirection(
      answered,
      answered.directions[1]!.id,
      "qijue",
      NOW
    );

    const merged = applyBriefRoutes(
      selected,
      [
        {
          kind: "safe",
          title: "灯在，人未归",
          structure: "起灯，承夜，转人，合未归",
          materialDirections: ["门扉", "更漏"],
          risk: "常见"
        },
        {
          kind: "novel",
          title: "灯为旧证",
          structure: "起灯，承旧物，转时间，合现实",
          materialDirections: ["灯花", "窗纸"],
          risk: "象征过重"
        },
        {
          kind: "contrarian",
          title: "并非为人守灯",
          structure: "起守候，承反转，转自守，合灯明",
          materialDirections: ["灯油", "空屋"],
          risk: "说理"
        }
      ],
      NOW,
      [
        {
          prompt: "这盏孤灯是在等谁？",
          options: ["等未归的人", "守自己的灯"],
          whyItMatters: "它决定结尾落在人物还是自守。"
        }
      ]
    );

    expect(merged.questions[0]?.answer).toBe("等待与未归");
    expect(
      merged.directions.find((direction) => direction.status === "selected")?.id
    ).toBe(selected.directions[1]?.id);
  });

  it("builds a jueju skeleton after selecting a direction", () => {
    const routed = withRoutes(createSeedContext("孤灯", NOW));
    const selected = selectDirection(
      routed,
      routed.directions[1]!.id,
      "qijue",
      NOW
    );

    expect(selected.stage).toBe("skeleton");
    expect(selected.revision).toBe(3);
    expect(
      selected.directions.filter((direction) => direction.status === "selected")
    ).toHaveLength(1);
    expect(selected.directions[1]?.status).toBe("selected");
    expect(selected.skeleton.map((slot) => slot.role)).toEqual([
      "起",
      "承",
      "转",
      "合"
    ]);
    expect(selected.skeleton.every((slot) => slot.selected)).toBe(true);
    expect(selected.skeleton.map((slot) => slot.materialDirection)).toEqual([
      "灯花",
      "窗纸",
      "灯花",
      "窗纸"
    ]);
  });

  it("builds lüshi couplets for regulated verse", () => {
    const routed = withRoutes(createSeedContext("孤灯", NOW));
    const selected = selectDirection(
      routed,
      routed.directions[0]!.id,
      "wulv",
      NOW
    );

    expect(selected.skeleton.map((slot) => slot.role)).toEqual([
      "首联",
      "颔联",
      "颈联",
      "尾联"
    ]);
  });

  it("records a user answer as a new context revision", () => {
    const context = createSeedContext("孤灯", NOW);
    const answered = answerQuestion(
      context,
      context.questions[0]!.id,
      "等待与未归",
      NOW
    );

    expect(answered.revision).toBe(2);
    expect(answered.questions[0]).toMatchObject({
      status: "answered",
      answer: "等待与未归",
      origin: "user"
    });
  });

  it("touches a creation context exactly once", () => {
    const context = createSeedContext("孤灯", NOW);

    const touched = touchCreationContext(context, LATER);

    expect(touched).toMatchObject({
      revision: context.revision + 1,
      updatedAt: LATER
    });
    expect(context.revision).toBe(1);
    expect(context.updatedAt).toBe(NOW);
  });

  it("marks brief-derived directions and skeleton as stale", () => {
    const routed = withRoutes(createSeedContext("孤灯", NOW));
    const selected = selectDirection(
      routed,
      routed.directions[0]!.id,
      "qijue",
      NOW
    );

    const stale = markCreationContextDerivedStale(selected, LATER);

    expect(stale).toMatchObject({
      revision: selected.revision + 1,
      updatedAt: LATER,
      derivedStale: true
    });
  });

  it("resets user directions and skeleton when routes are re-evaluated", () => {
    const routed = withRoutes(createSeedContext("孤灯", NOW));
    const selected = selectDirection(
      routed,
      routed.directions[0]!.id,
      "qijue",
      NOW
    );
    const refreshed = applyBriefRoutes(
      selected,
      [
        {
          kind: "safe",
          title: "灯在旧城",
          structure: "起灯，承旧城，转人事，合余温",
          materialDirections: ["旧街", "窗灯"],
          risk: "避免泛写怀旧。"
        },
        {
          kind: "novel",
          title: "灯是旧信",
          structure: "起灯，承旧信，转时间，合现实",
          materialDirections: ["信纸", "灯花"],
          risk: "象征不能过重。"
        },
        {
          kind: "contrarian",
          title: "灭灯以后",
          structure: "起守候，承灭灯，转自守，合天明",
          materialDirections: ["灯油", "晨光"],
          risk: "不要滑向说理。"
        }
      ],
      LATER,
      [],
      { preserveSelections: false }
    );

    expect(refreshed.stage).toBe("intent");
    expect(refreshed.derivedStale).toBe(false);
    expect(refreshed.skeleton).toEqual([]);
    expect(
      refreshed.directions.some((direction) => direction.status === "selected")
    ).toBe(false);
  });

  it("produces a context that can be persisted with a project", () => {
    const routed = withRoutes(createSeedContext("孤灯", NOW));
    const selected = selectDirection(
      routed,
      routed.directions[0]!.id,
      "qijue",
      NOW
    );
    const project = createBlankProject({
      id: "persistable-context",
      form: "qijue",
      creationContext: selected,
      now: NOW
    });

    expect(() => PoemProjectSchema.parse(project)).not.toThrow();
  });

  it("adds at most two deduplicated local corpus references per line", () => {
    const context = createSeedContext("孤灯", NOW);
    const matches = [
      corpusMatch("source-1", "孤灯不明思欲绝", "李白", "《孤灯》"),
      corpusMatch("source-2", "灯青兰膏歇", "李贺", "《感讽》"),
      corpusMatch("source-3", "不应被加入", "测试", "《测试》"),
      corpusMatch("source-1", "孤灯不明思欲绝", "李白", "《孤灯》")
    ];

    const once = addCorpusReferences(context, "孤灯不明思欲绝", matches, NOW);
    const twice = addCorpusReferences(once, "孤灯不明思欲绝", matches, NOW);

    expect(once.references).toHaveLength(2);
    expect(once.references[0]).toMatchObject({
      kind: "corpus_line",
      sourceTier: "secondary",
      sourceName: "李白 · 《孤灯》"
    });
    expect(twice.references).toHaveLength(2);
    expect(twice.revision).toBe(once.revision);
  });

  it("adds one verified allusion and preserves its source snapshot", () => {
    const context = createSeedContext("孤灯", NOW);
    const once = addAllusionReference(
      context,
      allusionFixture,
      "匹配方向：等待、夜",
      NOW
    );
    const twice = addAllusionReference(
      once,
      allusionFixture,
      "匹配方向：等待、夜",
      NOW
    );

    expect(once.references).toMatchObject([
      {
        kind: "verified_allusion",
        referenceId: "allusion-zhuangzhou-mengdie",
        text: "庄周梦蝶",
        excerpt: "写梦境与物我难分。",
        sourceTier: "primary",
        status: "pinned",
        dataVersion: "test-v1",
        matchReason: "匹配方向：等待、夜"
      }
    ]);
    expect(twice).toBe(once);
  });

  it("records rejection and removes an allusion reference idempotently", () => {
    const added = addAllusionReference(
      createSeedContext("孤灯", NOW),
      allusionFixture,
      "匹配方向：等待",
      NOW
    );
    const rejected = setAllusionReferenceStatus(
      added,
      added.references[0]!.id,
      "rejected",
      NOW
    );
    const removed = removeAllusionReference(
      rejected,
      added.references[0]!.id,
      NOW
    );
    const twice = removeAllusionReference(
      removed,
      added.references[0]!.id,
      NOW
    );

    expect(rejected.references[0]?.status).toBe("rejected");
    expect(removed.references).toHaveLength(0);
    expect(removed.revision).toBe(rejected.revision + 1);
    expect(twice).toBe(removed);
  });
});

const allusionFixture = {
  id: "allusion-zhuangzhou-mengdie",
  headword: "庄周梦蝶",
  aliases: ["梦蝶"],
  summary: "写梦境与物我难分。",
  sourceName: "庄子 · 齐物论",
  sourceUrl: "https://ctext.org/zhuangzi/adjustment-of-controversies/zh",
  sourceTier: "primary" as const,
  status: "verified" as const,
  dataVersion: "test-v1"
};

function corpusMatch(
  id: string,
  lineText: string,
  author: string,
  title: string
) {
  return {
    source: {
      id,
      lineText,
      title,
      author,
      dynasty: "唐",
      sourceName: "本地诗词语料",
      sourceUrl: `https://example.com/${id}`
    }
  };
}

function withRoutes(context: ReturnType<typeof createSeedContext>) {
  return applyBriefRoutes(
    context,
    [
      {
        kind: "safe",
        title: "灯在，人未归",
        structure: "起灯，承夜，转人，合未归",
        materialDirections: ["门扉", "更漏"],
        risk: "容易落入常见等待意象。"
      },
      {
        kind: "novel",
        title: "灯为旧证",
        structure: "起灯，承旧物，转时间，合现实",
        materialDirections: ["灯花", "窗纸"],
        risk: "象征不能过重。"
      },
      {
        kind: "contrarian",
        title: "并非为人守灯",
        structure: "起守候，承反转，转自守，合灯明",
        materialDirections: ["灯油", "空屋"],
        risk: "不要滑向说理。"
      }
    ],
    NOW
  );
}
