import { describe, expect, expectTypeOf, it } from "vitest";

import {
  createBlankProject,
  type CreationContext,
  type LockLevel
} from "@zhuoju/poetry-core";

import { buildAiCreationContextSnapshot } from "./creationContextSnapshot.js";

const context: CreationContext = {
  schemaVersion: 1,
  stage: "skeleton",
  seed: "几人平地上，看我碧霄中",
  questions: [
    {
      id: "question-1",
      prompt: "这首诗要呈现怎样的关系？",
      options: ["仰望与被仰望", "自由与牵制"],
      whyItMatters: "决定转折",
      status: "answered",
      answer: "仰望与被仰望",
      origin: "user",
      basisRevision: 2
    }
  ],
  directions: [
    {
      id: "direction-1",
      title: "纸鸢乘风",
      structure: "起于仰望，承以升空，转出操纵，收于自守",
      materialDirections: ["纸鸢", "长线", "碧霄"],
      risk: "避免浅直说志",
      status: "selected",
      origin: "ai",
      basisRevision: 3
    }
  ],
  skeleton: [
    {
      id: "skeleton-1",
      role: "起",
      purpose: "写平地仰望",
      materialDirection: "纸鸢",
      selected: true
    }
  ],
  references: [
    {
      id: "reference-1",
      kind: "corpus_line",
      text: "幾人平地上",
      sourceName: "韓熙載 · 句",
      sourceTier: "secondary",
      status: "pinned"
    },
    {
      id: "reference-2",
      kind: "ai_association",
      text: "未固定联想",
      sourceName: "AI 联想",
      sourceTier: "ai_association",
      status: "suggested"
    }
  ],
  interpretations: [
    {
      id: "interpretation-1",
      text: "后来觉得等待的是时间本身。",
      createdAt: "2026-11-22T00:00:00.000Z",
      updateTargets: ["directions", "questions"],
      requestId: "request-1",
      status: "applied",
      appliedTargets: ["directions", "questions"]
    }
  ],
  revision: 4,
  updatedAt: "2026-11-21T15:00:00.000Z"
};

describe("buildAiCreationContextSnapshot", () => {
  it("captures the latest brief, poem controls, locks, and selected sources", () => {
    const project = createBlankProject({
      id: "project-context-truth",
      form: "qijue",
      brief: {
        rawInputs: ["写一首归乡诗"],
        theme: "归乡无人等候",
        audience: "写给久别故人",
        mustInclude: [],
        forbidden: [],
        notes: ""
      },
      creationContext: context,
      now: "2026-11-22T00:00:00.000Z"
    });
    project.lines[0] = {
      ...project.lines[0]!,
      text: "春风又绿江南岸",
      locks: [
        {
          start: 0,
          end: 2,
          level: "word"
        }
      ]
    };
    project.sourcesUsed = [
      {
        id: "source-1",
        originalText: "春风又绿江南岸",
        sourceName: "维基文库",
        sourceUrl: "https://zh.wikisource.org/wiki/泊船瓜洲",
        sourceTier: "primary",
        isAiSummary: false
      }
    ];

    const snapshot = buildAiCreationContextSnapshot(project);

    expect(snapshot?.brief.theme).toBe("归乡无人等候");
    expect(snapshot?.brief.audience).toBe("写给久别故人");
    expect(snapshot?.form).toBe("qijue");
    expect(snapshot?.rhymeBook).toBe("pingshui");
    expect(snapshot?.lockedRanges).toEqual([
      { lineIndex: 0, start: 0, end: 2, level: "word" }
    ]);
    expectTypeOf(snapshot?.lockedRanges[0]?.level).toEqualTypeOf<
      LockLevel | undefined
    >();
    expect(snapshot?.selectedSources[0]).toMatchObject({
      sourceName: "维基文库",
      originalText: "春风又绿江南岸"
    });
  });

  it("keeps the confirmed global intent without sending unfixed material", () => {
    const project = createBlankProject({
      id: "project-confirmed-context",
      form: "qijue",
      creationContext: context,
      now: "2026-11-22T00:00:00.000Z"
    });
    const snapshot = buildAiCreationContextSnapshot(project);

    expect(snapshot).toBeDefined();
    if (!snapshot) {
      throw new Error("Expected a creation context snapshot");
    }
    expect(snapshot.stage).toBe("skeleton");
    expect(snapshot.answeredQuestions).toEqual([
      {
        prompt: "这首诗要呈现怎样的关系？",
        answer: "仰望与被仰望"
      }
    ]);
    expect(snapshot.selectedDirection?.title).toBe("纸鸢乘风");
    expect(snapshot.skeleton[0]?.role).toBe("起");
    expect(snapshot.pinnedReferences.map((reference) => reference.text)).toEqual([
      "幾人平地上"
    ]);
    expect(snapshot.interpretations[0]).toMatchObject({
      text: "后来觉得等待的是时间本身。",
      status: "applied"
    });
  });
});
