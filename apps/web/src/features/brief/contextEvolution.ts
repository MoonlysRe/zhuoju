import type {
  ContextUpdateStatus,
  ContextUpdateTarget,
  CreationContext,
  CreationDirection,
  CreationInterpretation,
  CreationQuestion,
  CreationSkeletonSlot
} from "@zhuoju/poetry-core";

const MAX_INTERPRETATIONS = 8;
const MAX_QUESTIONS = 12;
const MAX_CONTEXT_CHARS = 6_000;

export interface ContextEvolutionRoute {
  kind: "safe" | "novel" | "contrarian";
  title: string;
  structure: string;
  materialDirections: string[];
  risk: string;
}

export interface ContextEvolutionQuestion {
  prompt: string;
  options: string[];
  whyItMatters: string;
}

export interface ContextEvolutionSkeleton {
  role: string;
  purpose: string;
  materialDirection?: string | undefined;
}

export interface ContextEvolutionRequestData {
  requestId: string;
  interpretationId?: string | undefined;
  targets: ContextUpdateTarget[];
}

export interface ContextEvolutionResponseData {
  requestId: string;
  revision: number;
  appliedTargets: ContextUpdateTarget[];
  directions?: ContextEvolutionRoute[] | undefined;
  questions?: ContextEvolutionQuestion[] | undefined;
  skeleton?: ContextEvolutionSkeleton[] | undefined;
}

export interface PromptView<T> {
  items: T[];
  omittedCount: number;
}

interface AppendInterpretationInput {
  text: string;
  updateTargets: ContextUpdateTarget[];
  requestId?: string | undefined;
  now: string;
}

function createId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

function nextRevision(context: CreationContext): number {
  return context.revision + 1;
}

function normalizeRouteText(value: string): string {
  return value.normalize("NFKC").replace(/\s+/g, "").trim();
}

function routeKey(
  route: Pick<ContextEvolutionRoute, "title" | "structure">
): string {
  return `${normalizeRouteText(route.title)}\u0000${normalizeRouteText(route.structure)}`;
}

function chars(value: string): number {
  return Array.from(value).length;
}

function sliceChars(value: string, length: number): string {
  return Array.from(value).slice(0, length).join("");
}

export function appendCreationInterpretation(
  context: CreationContext,
  input: AppendInterpretationInput
): CreationContext {
  const text = input.text.trim();
  if (!text) {
    return context;
  }
  const interpreted = {
    id: createId("interpretation"),
    text,
    createdAt: input.now,
    updateTargets: [...input.updateTargets],
    ...(input.requestId ? { requestId: input.requestId } : {}),
    status: input.updateTargets.length > 0 ? "pending" : "saved",
    appliedTargets: []
  } satisfies CreationInterpretation;
  return {
    ...context,
    interpretations: [...(context.interpretations ?? []), interpreted],
    revision: nextRevision(context),
    updatedAt: input.now
  };
}

export function updateInterpretationStatus(
  context: CreationContext,
  interpretationId: string,
  status: ContextUpdateStatus,
  patch: Partial<
    Pick<CreationInterpretation, "appliedTargets" | "error" | "requestId">
  > = {}
): CreationContext {
  const interpretations = context.interpretations ?? [];
  const target = interpretations.find((item) => item.id === interpretationId);
  if (!target) {
    return context;
  }
  const nextTarget: CreationInterpretation = {
    ...target,
    status,
    appliedTargets: patch.appliedTargets
      ? [...patch.appliedTargets]
      : target.appliedTargets,
    ...(patch.requestId ? { requestId: patch.requestId } : {}),
    ...(patch.error ? { error: patch.error } : {})
  };
  if (!patch.error) {
    delete nextTarget.error;
  }
  return {
    ...context,
    interpretations: interpretations.map((item) =>
      item.id === interpretationId ? nextTarget : item
    ),
    updatedAt: context.updatedAt
  };
}

export function recoverInterruptedInterpretations(
  context: CreationContext
): CreationContext {
  const interpretations = context.interpretations ?? [];
  if (!interpretations.some((item) => item.status === "pending")) {
    return context;
  }
  return {
    ...context,
    interpretations: interpretations.map((item) =>
      item.status === "pending"
        ? {
            ...item,
            status: "failed",
            error: "上次上下文更新未完成，请重试。"
          }
        : item
    )
  };
}

function mergeDirections(
  context: CreationContext,
  routes: ContextEvolutionRoute[],
  requestId: string,
  revision: number
): CreationDirection[] {
  const retained = context.directions.filter(
    (direction) => direction.status !== "suggested"
  );
  const existingIds = new Set(context.directions.map((direction) => direction.id));
  const retainedKeys = new Set(retained.map(routeKey));
  const additions = routes.flatMap((route) => {
    const id = `direction-${requestId}-${route.kind}`;
    if (existingIds.has(id)) {
      return [];
    }
    const key = routeKey(route);
    if (retainedKeys.has(key)) {
      return [];
    }
    retainedKeys.add(key);
    return [
      {
        id,
        title: route.title,
        structure: route.structure,
        materialDirections: [...route.materialDirections],
        risk: route.risk,
        status: "suggested" as const,
        origin: "ai" as const,
        basisRevision: revision
      }
    ];
  });
  return [...retained, ...additions];
}

function nextQuestionRound(questions: CreationQuestion[]): number {
  return (
    Math.max(
      1,
      ...questions.map((question) => question.round ?? 1)
    ) + 1
  );
}

function mergeQuestions(
  context: CreationContext,
  questions: ContextEvolutionQuestion[],
  requestId: string,
  revision: number
): CreationQuestion[] {
  const round = nextQuestionRound(context.questions);
  const existingIds = new Set(context.questions.map((question) => question.id));
  const additions = questions.flatMap((question, index) => {
    const id = `question-${requestId}-${index + 1}`;
    return existingIds.has(id)
      ? []
      : [
          {
            id,
            prompt: question.prompt,
            options: [...question.options],
            whyItMatters: question.whyItMatters,
            status: "pending" as const,
            origin: "ai" as const,
            basisRevision: revision,
            round
          }
        ];
  });
  return [...context.questions, ...additions];
}

function mergeSkeleton(
  skeleton: ContextEvolutionSkeleton[],
  requestId: string
): CreationSkeletonSlot[] {
  return skeleton.map((slot, index) => ({
    id: `skeleton-${requestId}-${index + 1}`,
    role: slot.role,
    purpose: slot.purpose,
    ...(slot.materialDirection
      ? { materialDirection: slot.materialDirection }
      : {}),
    selected: true
  }));
}

export function applyContextEvolution(
  context: CreationContext,
  request: ContextEvolutionRequestData,
  response: ContextEvolutionResponseData,
  now: string
): CreationContext {
  const requestedTargets = new Set(request.targets);
  const appliedTargets = new Set(response.appliedTargets);
  if (
    response.requestId !== request.requestId ||
    requestedTargets.size === 0 ||
    appliedTargets.size !== response.appliedTargets.length ||
    appliedTargets.size !== requestedTargets.size ||
    [...requestedTargets].some((target) => !appliedTargets.has(target)) ||
    (requestedTargets.has("directions") &&
      response.directions?.length !== 3) ||
    (requestedTargets.has("questions") &&
      !response.questions?.length) ||
    (requestedTargets.has("skeleton") && !response.skeleton?.length)
  ) {
    return context;
  }

  const next: CreationContext = {
    ...context,
    ...(request.targets.includes("directions") && response.directions
      ? {
          directions: mergeDirections(
            context,
            response.directions,
            request.requestId,
            response.revision
          )
        }
      : {}),
    ...(request.targets.includes("questions") && response.questions
      ? {
          questions: mergeQuestions(
            context,
            response.questions,
            request.requestId,
            response.revision
          )
        }
      : {}),
    ...(request.targets.includes("skeleton") && response.skeleton
      ? {
          skeleton: mergeSkeleton(
            response.skeleton,
            request.requestId
          )
        }
      : {}),
    derivedStale: false,
    revision: response.revision,
    updatedAt: now
  };

  return request.interpretationId
    ? updateInterpretationStatus(next, request.interpretationId, "applied", {
        appliedTargets: response.appliedTargets
      })
    : next;
}

export function buildInterpretationPromptView(
  context: CreationContext
): PromptView<CreationInterpretation> {
  const all = [...(context.interpretations ?? [])].sort((left, right) =>
    right.createdAt.localeCompare(left.createdAt)
  );
  const items: CreationInterpretation[] = [];
  let used = 0;
  for (const interpretation of all) {
    if (items.length >= MAX_INTERPRETATIONS) {
      break;
    }
    const available = MAX_CONTEXT_CHARS - used;
    if (available <= 0) {
      break;
    }
    const text = sliceChars(interpretation.text, available);
    items.push({ ...interpretation, text });
    used += chars(text);
  }
  return { items, omittedCount: all.length - items.length };
}

function orderedQuestionCandidates(
  context: CreationContext
): CreationQuestion[] {
  const indexed = context.questions.map((question, index) => ({
    question,
    index
  }));
  const newestFirst = (left: typeof indexed[number], right: typeof indexed[number]) =>
    right.index - left.index;
  return [
    ...indexed
      .filter(({ question }) => question.status === "pending")
      .sort(newestFirst)
      .map(({ question }) => question),
    ...indexed
      .filter(({ question }) => question.status !== "pending")
      .sort(newestFirst)
      .map(({ question }) => question)
  ];
}

export function buildQuestionPromptView(
  context: CreationContext
): PromptView<CreationQuestion> {
  const candidates = orderedQuestionCandidates(context);
  const items: CreationQuestion[] = [];
  let used = 0;
  for (const question of candidates) {
    if (items.length >= MAX_QUESTIONS) {
      break;
    }
    const serialized = JSON.stringify(question);
    const available = MAX_CONTEXT_CHARS - used;
    if (available <= 0) {
      break;
    }
    if (chars(serialized) > available) {
      continue;
    }
    items.push(question);
    used += chars(serialized);
  }
  return { items, omittedCount: candidates.length - items.length };
}
