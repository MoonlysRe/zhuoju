import type { AiPromptSnapshot } from "@zhuoju/poetry-core";

export interface AiAdoptionRequest {
  lineIndex: number;
  text: string;
  start?: number;
  end?: number;
  mode: "adopt" | "rewrite";
  provider: string;
  model: string;
  evidenceIds?: string[] | undefined;
  promptSnapshot: AiPromptSnapshot;
}

export type AiAction = "candidates" | "drafts" | "critique";

export type AiConfigurationState =
  | "checking"
  | "configured"
  | "unconfigured"
  | "error";
