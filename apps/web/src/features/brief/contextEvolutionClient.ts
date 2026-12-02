import type {
  CreationInterpretation,
  CreationQuestion,
  ContextUpdateTarget
} from "@zhuoju/poetry-core";

import {
  ApiRequestError,
  postApiData
} from "../../lib/api/client.js";
import type {
  ContextEvolutionResponseData,
  ContextEvolutionRoute,
  ContextEvolutionQuestion,
  ContextEvolutionSkeleton
} from "./contextEvolution.js";

export interface ContextEvolutionRequestInput {
  requestId: string;
  projectId: string | null;
  contextRevision: number;
  linesVersion: string;
  targets: ContextUpdateTarget[];
  note?: string | undefined;
  questionMode?: "deepen" | undefined;
  seed: string;
  brief: Record<string, unknown>;
  form: string | null;
  rhymeBook: string | null;
  lines: string[];
  questionPromptView: CreationQuestion[];
  omittedQuestionCount: number;
  directions: Array<{
    id: string;
    title: string;
    structure: string;
    materialDirections: string[];
    risk: string;
    status: "suggested" | "selected" | "rejected";
    origin: "local" | "ai" | "user";
    basisRevision: number;
  }>;
  selectedDirectionId: string | null;
  skeleton: Array<{
    role: string;
    purpose: string;
    materialDirection?: string | undefined;
  }>;
  interpretationPromptView: CreationInterpretation[];
  omittedInterpretationCount: number;
}

interface ContextEvolutionApiResponse
  extends Omit<ContextEvolutionResponseData, "directions" | "questions" | "skeleton"> {
  directions?: ContextEvolutionRoute[] | undefined;
  questions?: ContextEvolutionQuestion[] | undefined;
  skeleton?: ContextEvolutionSkeleton[] | undefined;
}

export function contextLinesVersion(lines: string[]): string {
  return JSON.stringify(lines);
}

export function isUnsupportedContextEvolution(error: unknown): boolean {
  return (
    error instanceof ApiRequestError &&
    (error.status === 404 ||
      error.status === 405 ||
      error.code === "CONTEXT_EVOLUTION_UNSUPPORTED")
  );
}

export function requestContextEvolution(
  input: ContextEvolutionRequestInput,
  options: {
    signal?: AbortSignal;
    fetchImpl?: typeof fetch;
  } = {}
): Promise<ContextEvolutionResponseData> {
  return postApiData<ContextEvolutionApiResponse>(
    "/v1/context/evolve",
    {
      ...input,
      skeleton: input.skeleton.map(({ role, purpose, materialDirection }) => ({
        role, purpose, materialDirection
      }))
    },
    {
      ...(options.signal ? { signal: options.signal } : {}),
      ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {})
    }
  );
}
