import { describe, expect, it } from "vitest";

import {
  applyContextEvolution,
  appendCreationInterpretation,
  buildInterpretationPromptView,
  buildQuestionPromptView,
  recoverInterruptedInterpretations,
  updateInterpretationStatus
} from "./contextEvolution.js";
import {
  createSeedContext,
  selectDirection
} from "./creationContext.js";

const NOW = "2026-11-22T12:00:00.000Z";
const LATER = "2026-11-22T12:01:00.000Z";

function routes() {
  return [
    {
      kind: "safe" as const,
      title: "顺写",
      structure: "先景后情",
      materialDirections: ["月色"],
      risk: "略稳"
    },
    {
      kind: "novel" as const,
      title: "换视角",
      structure: "以物观人",
      materialDirections: ["孤灯"],
      risk: "转折要清楚"
    },
    {
      kind: "contrarian" as const,
      title: "反写",
      structure: "先立后破",
      materialDirections: ["空席"],
      risk: "避免解释"
    }
  ];
}

describe("contextEvolution", () => {
  it("appends saved interpretations without calling the AI path", () => {
    const context = appendCreationInterpretation(
      createSeedContext("孤灯", NOW),
      {
        text: "后来觉得等待的是时间本身。",
        updateTargets: [],
        now: NOW
      }
    );

    expect(context.interpretations?.[0]).toMatchObject({
      text: "后来觉得等待的是时间本身。",
      status: "saved",
      appliedTargets: []
    });
  });

  it("preserves selected and rejected directions while appending questions", () => {
    const seeded = createSeedContext("孤灯", NOW);
    const selectedId = seeded.directions[0]!.id;
    const selected = selectDirection(seeded, selectedId, "qijue", NOW);
    const withRejected = {
      ...selected,
      directions: selected.directions.map((direction, index) =>
        index === 2 ? { ...direction, status: "rejected" as const } : direction
      )
    };
    const requestId = "request-1";
    const withNote = appendCreationInterpretation(withRejected, {
      text: "等待不是等人，而是等时间过去。",
      updateTargets: ["directions", "questions"],
      requestId,
      now: LATER
    });
    const interpretationId = withNote.interpretations?.at(-1)?.id;
    const updated = applyContextEvolution(
      withNote,
      {
        requestId,
        interpretationId,
        targets: ["directions", "questions"]
      },
      {
        requestId,
        revision: withNote.revision + 1,
        appliedTargets: ["directions", "questions"],
        directions: routes(),
        questions: [
          {
            prompt: "等待是否应该被写成动作？",
            options: ["是", "否"],
            whyItMatters: "决定句子的落点。"
          }
        ]
      },
      LATER
    );

    expect(
      updated.directions.find((direction) => direction.id === selectedId)?.status
    ).toBe("selected");
    expect(
      updated.directions.find(
        (direction) => direction.status === "rejected"
      )?.status
    ).toBe("rejected");
    expect(updated.questions.at(-1)).toMatchObject({
      round: 2,
      status: "pending"
    });
    expect(
      updated.interpretations?.find((item) => item.id === interpretationId)
    ).toMatchObject({
      status: "applied",
      appliedTargets: ["directions", "questions"]
    });
  });

  it("does not duplicate already-applied results on retry", () => {
    const requestId = "request-2";
    const context = appendCreationInterpretation(createSeedContext("孤灯", NOW), {
      text: "再补一层理解。",
      updateTargets: ["questions"],
      requestId,
      now: NOW
    });
    const interpretationId = context.interpretations?.at(-1)?.id;
    const response = {
      requestId,
      revision: context.revision + 1,
      appliedTargets: ["questions" as const],
      questions: [
        {
          prompt: "同一问题可以再次出现",
          options: ["会", "不会"],
          whyItMatters: "确认允许重复。"
        }
      ]
    };
    const applied = applyContextEvolution(
      context,
      {
        requestId,
        interpretationId,
        targets: ["questions"]
      },
      response,
      LATER
    );
    const retried = applyContextEvolution(
      updateInterpretationStatus(applied, interpretationId!, "failed"),
      {
        requestId,
        interpretationId,
        targets: ["questions"]
      },
      { ...response, revision: applied.revision + 1 },
      LATER
    );

    expect(retried.questions.filter((item) => item.id.includes(requestId))).toHaveLength(
      1
    );
  });

  it("rejects an incomplete multi-target response without partial updates", () => {
    const requestId = "request-incomplete";
    const context = appendCreationInterpretation(createSeedContext("孤灯", NOW), {
      text: "这条结果缺少问题。",
      updateTargets: ["directions", "questions"],
      requestId,
      now: NOW
    });
    const interpretationId = context.interpretations?.at(-1)?.id;

    const unchanged = applyContextEvolution(
      context,
      {
        requestId,
        interpretationId,
        targets: ["directions", "questions"]
      },
      {
        requestId,
        revision: context.revision + 1,
        appliedTargets: ["directions", "questions"],
        directions: routes()
      },
      LATER
    );

    expect(unchanged).toBe(context);
    expect(
      unchanged.interpretations?.find((item) => item.id === interpretationId)
        ?.status
    ).toBe("pending");
  });

  it("bounds interpretation and question prompt views", () => {
    let context = createSeedContext("孤灯", NOW);
    for (let index = 0; index < 10; index += 1) {
      context = appendCreationInterpretation(context, {
        text: `理解 ${index} ${"长".repeat(900)}`,
        updateTargets: [],
        now: `2026-11-22T12:0${index}:00.000Z`
      });
    }

    expect(buildInterpretationPromptView(context).items.length).toBeLessThanOrEqual(
      8
    );
    expect(
      buildInterpretationPromptView(context).items.reduce(
        (total, item) => total + Array.from(item.text).length,
        0
      )
    ).toBeLessThanOrEqual(6_000);
    expect(buildQuestionPromptView(context).items.length).toBeLessThanOrEqual(12);
  });

  it("marks interrupted pending interpretations as failed after reload", () => {
    const context = appendCreationInterpretation(createSeedContext("孤灯", NOW), {
      text: "这条请求中断了。",
      updateTargets: ["questions"],
      requestId: "request-interrupted",
      now: NOW
    });
    const recovered = recoverInterruptedInterpretations(context);

    expect(recovered.interpretations?.[0]).toMatchObject({
      status: "failed",
      error: "上次上下文更新未完成，请重试。"
    });
  });
});
