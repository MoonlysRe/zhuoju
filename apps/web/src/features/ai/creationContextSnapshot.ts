import type {
  CreationContext,
  Form,
  LockLevel,
  PoemProject,
  RhymeBook,
  SourceTier
} from "@zhuoju/poetry-core";

import { buildInterpretationPromptView } from "../brief/contextEvolution.js";

export interface AiCreationContextSnapshot {
  schemaVersion: 1;
  revision: number;
  stage: CreationContext["stage"];
  seed: string;
  brief: {
    rawInputs: string[];
    theme?: string | undefined;
    scene?: string | undefined;
    emotion?: string | undefined;
    audience?: string | undefined;
    season?: string | undefined;
    mustInclude: string[];
    forbidden: string[];
    notes: string;
  };
  form: Form | null;
  rhymeBook: RhymeBook | null;
  lockedRanges: Array<{
    lineIndex: number;
    start: number;
    end: number;
    level: LockLevel;
  }>;
  selectedSources: Array<{
    id: string;
    originalText: string;
    sourceName: string;
    sourceUrl?: string | undefined;
    sourceTier: SourceTier;
    retrievedAt?: string | undefined;
    isAiSummary: boolean;
    variants?: string[] | undefined;
    explanation?: string | undefined;
  }>;
  answeredQuestions: Array<{
    prompt: string;
    answer: string;
  }>;
  selectedDirection: {
    title: string;
    structure: string;
    materialDirections: string[];
    risk: string;
  } | null;
  skeleton: Array<{
    role: string;
    purpose: string;
    materialDirection?: string | undefined;
  }>;
  pinnedReferences: Array<{
    kind:
      | "corpus_line"
      | "verified_allusion"
      | "allusion_candidate"
      | "web_evidence"
      | "ai_association";
    text: string;
    sourceName: string;
    sourceUrl?: string | undefined;
    sourceTier: "primary" | "secondary" | "web" | "ai_association";
  }>;
  interpretations: Array<{
    id: string;
    text: string;
    createdAt: string;
    updateTargets: Array<"directions" | "questions" | "skeleton">;
    requestId?: string | undefined;
    status: "saved" | "pending" | "applied" | "failed" | "cancelled";
    appliedTargets: Array<"directions" | "questions" | "skeleton">;
    error?: string | undefined;
  }>;
  omittedInterpretationCount: number;
}

function optionalText(
  value: string | undefined,
  maxLength: number
): string | undefined {
  const text = value?.trim();
  return text ? text.slice(0, maxLength) : undefined;
}

export function buildAiCreationContextSnapshot(
  project: PoemProject
): AiCreationContextSnapshot | undefined {
  const context = project.creationContext;
  if (!context) {
    return undefined;
  }
  const theme = optionalText(project.brief.theme, 300);
  const scene = optionalText(project.brief.scene, 300);
  const emotion = optionalText(project.brief.emotion, 300);
  const audience = optionalText(project.brief.audience, 300);
  const season = optionalText(project.brief.season, 300);
  const interpretationView = buildInterpretationPromptView(context);
  return {
    schemaVersion: 1,
    revision: context.revision,
    stage: context.stage,
    seed: context.seed.slice(0, 1_000),
    brief: {
      rawInputs: project.brief.rawInputs
        .map((input) => input.trim().slice(0, 1_000))
        .filter(Boolean)
        .slice(0, 20),
      ...(theme ? { theme } : {}),
      ...(scene ? { scene } : {}),
      ...(emotion ? { emotion } : {}),
      ...(audience ? { audience } : {}),
      ...(season ? { season } : {}),
      mustInclude: project.brief.mustInclude
        .map((constraint) => constraint.trim().slice(0, 100))
        .filter(Boolean)
        .slice(0, 20),
      forbidden: project.brief.forbidden
        .map((constraint) => constraint.trim().slice(0, 100))
        .filter(Boolean)
        .slice(0, 20),
      notes: project.brief.notes.slice(0, 1_000)
    },
    form: project.form?.type ?? null,
    rhymeBook: project.form?.rhymeBook ?? null,
    lockedRanges: project.lines.flatMap((line, lineIndex) =>
      line.locks
        .filter(
          (lock) =>
            line.text.slice(lock.start, lock.end).trim().length > 0
        )
        .map((lock) => ({
          lineIndex,
          start: lock.start,
          end: lock.end,
          level: lock.level
        }))
    ),
    selectedSources: project.sourcesUsed.slice(0, 5).map((source) => ({
      id: source.id.slice(0, 200),
      originalText: source.originalText.slice(0, 300),
      sourceName: source.sourceName.slice(0, 200),
      ...(source.sourceUrl
        ? { sourceUrl: source.sourceUrl.slice(0, 2_000) }
        : {}),
      sourceTier: source.sourceTier,
      ...(source.retrievedAt
        ? { retrievedAt: source.retrievedAt.slice(0, 40) }
        : {}),
      isAiSummary: source.isAiSummary,
      ...(source.variants
        ? {
            variants: source.variants
              .slice(0, 6)
              .map((variant) => variant.slice(0, 100))
          }
        : {}),
      ...(source.explanation
        ? { explanation: source.explanation.slice(0, 600) }
        : {})
    })),
    answeredQuestions: context.questions
      .filter(
        (question) =>
          question.status === "answered" &&
          Boolean(question.answer?.trim())
      )
      .slice(0, 5)
      .map((question) => ({
        prompt: question.prompt.slice(0, 300),
        answer: question.answer!.trim().slice(0, 300)
      })),
    selectedDirection: (() => {
      const direction = context.directions.find(
        (item) => item.status === "selected"
      );
      if (!direction) {
        return null;
      }
      return {
        title: direction.title.slice(0, 200),
        structure: direction.structure.slice(0, 600),
        materialDirections: direction.materialDirections
          .slice(0, 6)
          .map((item) => item.slice(0, 100)),
        risk: direction.risk.slice(0, 300)
      };
    })(),
    skeleton: context.skeleton.slice(0, 8).map((slot) => ({
      role: slot.role.slice(0, 40),
      purpose: slot.purpose.slice(0, 300),
      ...(slot.materialDirection
        ? { materialDirection: slot.materialDirection.slice(0, 200) }
        : {})
    })),
    pinnedReferences: context.references
      .filter((reference) => reference.status === "pinned")
      .slice(0, 5)
      .map((reference) => ({
        kind: reference.kind,
        text: reference.text.slice(0, 300),
        sourceName: reference.sourceName.slice(0, 200),
        ...(reference.sourceUrl
          ? { sourceUrl: reference.sourceUrl.slice(0, 2_000) }
          : {}),
        sourceTier: reference.sourceTier
      })),
    interpretations: interpretationView.items.map((item) => ({ ...item })),
    omittedInterpretationCount: interpretationView.omittedCount
  };
}
