import type {
  CreationBrief,
  CreationContext,
  CreationDirection,
  CreationQuestion,
  CreationSkeletonSlot,
  Form
} from "@zhuoju/poetry-core";

export interface BriefRouteLike {
  kind: "safe" | "novel" | "contrarian";
  title: string;
  structure: string;
  materialDirections: string[];
  risk: string;
}

export interface BriefQuestionLike {
  prompt: string;
  options: string[];
  whyItMatters: string;
}

export interface CorpusReferenceMatch {
  level?: string;
  score?: number;
  source: {
    id: string;
    lineText: string;
    title: string;
    author: string;
    dynasty: string;
    sourceName: string;
    sourceUrl?: string | undefined;
  };
}

export interface AllusionReferenceLike {
  id: string;
  headword: string;
  summary: string;
  sourceName?: string | undefined;
  sourceUrl?: string | undefined;
  sourceTier?: "primary" | "secondary" | undefined;
  status: "verified" | "candidate" | "ai_association";
  dataVersion: string;
}

export const DIRECT_START_SEED_MARKER = "尚无种子，直接起句";

function createId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

function nextRevision(context: CreationContext): number {
  return context.revision + 1;
}

function fallbackDirections(seed: string): CreationDirection[] {
  return [
    {
      id: createId("direction-safe"),
      title: "顺着最自然的情绪写",
      structure: `以“${seed}”定景，顺势写出时间与感受，最后回到眼前。`,
      materialDirections: [seed, "时间变化", "眼前细节"],
      risk: "容易沿用最常见写法，需要用一个具体细节拉开层次。",
      status: "suggested",
      origin: "local",
      basisRevision: 1
    },
    {
      id: createId("direction-novel"),
      title: "换一个更新的观察角度",
      structure: `先写“${seed}”，再转换观察主体或时间，让同一景物显出新的关系。`,
      materialDirections: [seed, "换视角", "旧物与现实的对照"],
      risk: "转折若缺少细节支撑，会显得刻意。",
      status: "suggested",
      origin: "local",
      basisRevision: 1
    },
    {
      id: createId("direction-contrarian"),
      title: "反写或打破直觉",
      structure: `先建立读者对“${seed}”的通常预期，再以动作或结果反转，最后落到克制余味。`,
      materialDirections: [seed, "预期反转", "克制收束"],
      risk: "反写容易变成解释，收束应尽量落在动作或景物上。",
      status: "suggested",
      origin: "local",
      basisRevision: 1
    }
  ];
}

function keyQuestion(): CreationQuestion {
  return {
    id: createId("question-direction"),
    prompt: "你更想让这个念头朝哪种情绪和关系生长？",
    options: ["等待与未归", "坚守与自照", "追忆与物是人非"],
    whyItMatters: "它会决定后面的意象选择和转折方式。",
    status: "pending",
    origin: "local",
    basisRevision: 1,
    round: 1
  };
}

export const openingQuestion = "你刚才注意到了什么？";

export function originalBriefInputs(
  brief: CreationBrief,
  context?: CreationContext | null
): string[] {
  if (brief.rawInputs.some((input) => input.trim())) return brief.rawInputs;
  const openingAnswer = context?.questions.find((item) => item.prompt === openingQuestion)?.answer;
  return openingAnswer?.trim() ? [openingAnswer] : brief.rawInputs;
}

export function createSeedContext(seed: string, now: string): CreationContext {
  const normalizedSeed = seed.trim();
  const directionSeed = normalizedSeed || "眼前";
  return {
    schemaVersion: 1,
    stage: "seed",
    seed: normalizedSeed || DIRECT_START_SEED_MARKER,
    questions: [normalizedSeed ? keyQuestion() : {
      ...keyQuestion(),
      prompt: openingQuestion,
      options: ["眼前的一样东西", "刚发生的一件事"],
      whyItMatters: "用一个具体细节找到落笔的位置。"
    }],
    directions: fallbackDirections(directionSeed),
    skeleton: [],
    references: [],
    revision: 1,
    updatedAt: now
  };
}

export function isDirectStartContext(context: CreationContext): boolean {
  return context.seed === DIRECT_START_SEED_MARKER;
}

export function touchCreationContext(
  context: CreationContext,
  now: string
): CreationContext {
  return {
    ...context,
    revision: nextRevision(context),
    updatedAt: now
  };
}

export function markCreationContextDerivedStale(
  context: CreationContext,
  now: string
): CreationContext {
  return {
    ...context,
    derivedStale: true,
    revision: nextRevision(context),
    updatedAt: now
  };
}

interface ApplyBriefRoutesOptions {
  preserveSelections?: boolean;
}

export function applyBriefRoutes(
  context: CreationContext,
  routes: BriefRouteLike[],
  now: string,
  questions: BriefQuestionLike[] = [],
  options: ApplyBriefRoutesOptions = {}
): CreationContext {
  const revision = nextRevision(context);
  const preserveSelections = options.preserveSelections !== false;
  const associations = routes
    .flatMap((route) => route.materialDirections)
    .slice(0, 3)
    .map((text) => ({
      id: createId("reference-ai"),
      kind: "ai_association" as const,
      text,
      sourceName: "AI 联想",
      sourceTier: "ai_association" as const,
      status: "suggested" as const
    }));
  const nextDirections = routes.map((route, index) => {
    const currentDirection = context.directions[index];
    const preserveCurrent =
      preserveSelections &&
      currentDirection &&
      (currentDirection.status === "selected" ||
        currentDirection.status === "rejected");
    if (preserveCurrent) {
      return currentDirection;
    }
    return {
      id: currentDirection?.id ?? createId(`direction-${route.kind}`),
      title: route.title,
      structure: route.structure,
      materialDirections: [...route.materialDirections],
      risk: route.risk,
      status: "suggested" as const,
      origin: "ai" as const,
      basisRevision: revision
    };
  });
  const hasAnsweredQuestion = context.questions.some(
    (question) => question.status === "answered"
  );
  const nextQuestions =
    questions.length > 0 && (!hasAnsweredQuestion || !preserveSelections)
      ? questions.map((question, index) => ({
          id: context.questions[index]?.id ?? createId(`question-${index + 1}`),
          prompt: question.prompt,
          options: [...question.options],
          whyItMatters: question.whyItMatters,
          status: "pending" as const,
          origin: "ai" as const,
          basisRevision: revision,
          round: 1
        }))
      : context.questions;
  return {
    ...context,
    stage: preserveSelections ? context.stage : "intent",
    questions: nextQuestions,
    directions: nextDirections,
    skeleton: preserveSelections ? context.skeleton : [],
    references: [
      ...context.references.filter(
        (reference) => reference.kind !== "ai_association"
      ),
      ...associations
    ],
    derivedStale: false,
    revision,
    updatedAt: now
  };
}

export function answerQuestion(
  context: CreationContext,
  questionId: string,
  answer: string | null,
  now: string
): CreationContext {
  const trimmedAnswer = answer?.trim();
  const question = context.questions.find((item) => item.id === questionId);
  if (!question || (answer !== null && !trimmedAnswer)) {
    return context;
  }

  const revision = nextRevision(context);
  return {
    ...context,
    questions: context.questions.map((item) =>
      item.id === questionId
        ? {
            ...item,
            status: answer === null ? "skipped" : "answered",
            answer: trimmedAnswer,
            origin: "user",
            basisRevision: revision
          }
        : item
    ),
    revision,
    updatedAt: now
  };
}

export function addCorpusReferences(
  context: CreationContext,
  lineText: string,
  matches: CorpusReferenceMatch[],
  now: string
): CreationContext {
  const existing = new Set(
    context.references.map(
      (reference) =>
        `${reference.kind}\u0000${reference.text}\u0000${reference.sourceName}`
    )
  );
  const additions = matches
    .slice(0, 2)
    .filter((match) => {
      const key = `corpus_line\u0000${match.source.lineText}\u0000${[
        match.source.author,
        match.source.title
      ]
        .filter(Boolean)
        .join(" · ")}`;
      if (existing.has(key)) {
        return false;
      }
      existing.add(key);
      return true;
    })
    .map((match) => {
      const sourceName =
        [match.source.author, match.source.title].filter(Boolean).join(" · ") ||
        lineText;
      return {
        id: createId("reference-corpus"),
        kind: "corpus_line" as const,
        text: match.source.lineText,
        sourceName,
        ...(match.source.sourceUrl
          ? { sourceUrl: match.source.sourceUrl }
          : {}),
        sourceTier: "secondary" as const,
        status: "suggested" as const
      };
    });

  if (additions.length === 0) {
    return context;
  }

  const revision = nextRevision(context);
  return {
    ...context,
    references: [...context.references, ...additions],
    revision,
    updatedAt: now
  };
}

export function addAllusionReference(
  context: CreationContext,
  allusion: AllusionReferenceLike,
  reason: string,
  now: string,
  status: "pinned" | "rejected" = "pinned"
): CreationContext {
  if (
    context.references.some(
      (reference) =>
        reference.referenceId === allusion.id
    )
  ) {
    return context;
  }

  const revision = nextRevision(context);
  const kind =
    allusion.status === "verified"
      ? "verified_allusion"
      : allusion.status === "candidate"
        ? "allusion_candidate"
        : "ai_association";
  const sourceTier =
    allusion.sourceTier ??
    (allusion.status === "ai_association" ? "ai_association" : "secondary");
  return {
    ...context,
    references: [
      ...context.references,
      {
        id: createId("reference-allusion"),
        kind,
        referenceId: allusion.id,
        text: allusion.headword,
        excerpt: allusion.summary,
        sourceName: allusion.sourceName ?? "原典来源待补充",
        ...(allusion.sourceUrl ? { sourceUrl: allusion.sourceUrl } : {}),
        sourceTier,
        status,
        dataVersion: allusion.dataVersion,
        matchReason: reason.trim()
      }
    ],
    revision,
    updatedAt: now
  };
}

export function setAllusionReferenceStatus(
  context: CreationContext,
  referenceId: string,
  status: "pinned" | "rejected",
  now: string
): CreationContext {
  const target = context.references.find(
    (reference) =>
      reference.id === referenceId || reference.referenceId === referenceId
  );
  if (!target || target.status === status) {
    return context;
  }
  const revision = nextRevision(context);
  return {
    ...context,
    references: context.references.map((reference) =>
      reference.id === target.id ? { ...reference, status } : reference
    ),
    revision,
    updatedAt: now
  };
}

export function removeAllusionReference(
  context: CreationContext,
  referenceId: string,
  now: string
): CreationContext {
  const remaining = context.references.filter(
    (reference) =>
      reference.id !== referenceId && reference.referenceId !== referenceId
  );
  if (remaining.length === context.references.length) {
    return context;
  }
  return {
    ...context,
    references: remaining,
    revision: nextRevision(context),
    updatedAt: now
  };
}

function skeletonRoles(form: Form): string[] {
  return form === "wulv" || form === "qilv"
    ? ["首联", "颔联", "颈联", "尾联"]
    : ["起", "承", "转", "合"];
}

function skeletonFor(
  direction: CreationDirection,
  form: Form
): CreationSkeletonSlot[] {
  const purposes = direction.structure
    .split(/[，,。；;\n]/)
    .map((part) => part.trim())
    .filter(Boolean);
  const roles = skeletonRoles(form);

  return roles.map((role, index) => {
    const slot: CreationSkeletonSlot = {
      id: createId(`skeleton-${index + 1}`),
      role,
      purpose: purposes[index] ?? `${role}：推进“${direction.title}”`,
      selected: true
    };
    const materialDirection =
      direction.materialDirections[index % direction.materialDirections.length];
    return materialDirection ? { ...slot, materialDirection } : slot;
  });
}

export function selectDirection(
  context: CreationContext,
  directionId: string,
  form: Form | null,
  now: string
): CreationContext {
  const revision = nextRevision(context);
  const directions = context.directions.map((direction) => ({
    ...direction,
    status:
      direction.id === directionId
        ? ("selected" as const)
        : direction.status === "rejected"
          ? ("rejected" as const)
          : ("suggested" as const)
  }));
  const selected = directions.find((direction) => direction.id === directionId);

  return {
    ...context,
    stage: form && selected ? "skeleton" : "intent",
    directions,
    skeleton: form && selected ? skeletonFor(selected, form) : [],
    revision,
    updatedAt: now
  };
}
