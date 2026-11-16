import {
  PoemProjectSchema,
  validateNoLockedMutation,
  type AiGenerationRecord,
  type PoemProject
} from "@zhuoju/poetry-core";

import { createProjectSnapshot } from "../editor/snapshots.js";

export interface AdoptAiOptions {
  lineIndex: number;
  text: string;
  mode: "adopt" | "rewrite";
  provider: string;
  model: string;
  now?: string;
}

export interface AdoptAiResult {
  project: PoemProject;
  record: AiGenerationRecord;
}

export function adoptAiText(
  project: PoemProject,
  options: AdoptAiOptions
): AdoptAiResult {
  const line = project.lines[options.lineIndex];
  if (!line) {
    throw new Error("AI adoption line does not exist.");
  }
  validateNoLockedMutation(line, options.text);

  const now = options.now ?? new Date().toISOString();
  const recordId = crypto.randomUUID();
  const origin = options.mode === "rewrite" ? "ai_edited" : "ai";
  const record: AiGenerationRecord = {
    id: recordId,
    provider: options.provider,
    model: options.model,
    promptSnapshot: "user-invoked-workspace-ai",
    generatedAt: now,
    adoptedText: options.text,
    adoptedLineId: line.id,
    adoptedRange: {
      start: 0,
      end: options.text.length,
      origin,
      aiRecordId: recordId
    }
  };
  const snapshot = createProjectSnapshot(project, "ai_adoption", { now });
  const updatedLine = {
    ...line,
    text: options.text,
    spans: [record.adoptedRange]
  };

  const next = PoemProjectSchema.parse({
    ...project,
    lines: project.lines.map((candidate, index) =>
      index === options.lineIndex ? updatedLine : candidate
    ),
    snapshots: [...project.snapshots, snapshot],
    adoptedAiRecords: [...project.adoptedAiRecords, record],
    updatedAt: now
  });
  return { project: next, record };
}
