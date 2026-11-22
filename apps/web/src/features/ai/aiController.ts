import {
  PoemProjectSchema,
  type AiGenerationRecord,
  type AiPromptSnapshot,
  type PoemProject,
  type TextRange
} from "@zhuoju/poetry-core";

import { createProjectSnapshot } from "../editor/snapshots.js";

export interface AdoptAiOptions {
  lineIndex: number;
  text: string;
  start?: number;
  end?: number;
  mode: "adopt" | "rewrite";
  provider: string;
  model: string;
  evidenceIds?: string[] | undefined;
  promptSnapshot: AiPromptSnapshot;
  now?: string;
}

export interface AdoptAiResult {
  project: PoemProject;
  record: AiGenerationRecord;
}

function resolveAdoptionRange(
  lineTextLength: number,
  options: AdoptAiOptions
): TextRange {
  const hasStart = options.start !== undefined;
  const hasEnd = options.end !== undefined;
  if (hasStart !== hasEnd) {
    throw new Error("AI adoption selection requires both start and end.");
  }
  if (!hasStart && !hasEnd) {
    return { start: 0, end: lineTextLength };
  }
  const range = {
    start: options.start!,
    end: options.end!
  };
  if (
    !Number.isInteger(range.start) ||
    !Number.isInteger(range.end) ||
    range.start < 0 ||
    range.end > lineTextLength ||
    range.end <= range.start
  ) {
    throw new Error("AI adoption selection is outside the current line.");
  }
  if (options.text.length === 0) {
    throw new Error("AI adoption text cannot be empty.");
  }
  return range;
}

function validateAdoptionAgainstLocks(
  projectLine: PoemProject["lines"][number],
  range: TextRange,
  replacement: string,
  proposedText: string
): void {
  const selectedSource = projectLine.text.slice(range.start, range.end);
  for (const lock of projectLine.locks) {
    if (lock.end <= range.start) {
      if (
        projectLine.text.slice(lock.start, lock.end) !==
        proposedText.slice(lock.start, lock.end)
      ) {
        throw new Error("锁定内容不能被 AI 修改。");
      }
      continue;
    }

    if (lock.start >= range.end) {
      const shiftedStart = lock.start + replacement.length - selectedSource.length;
      const shiftedEnd = lock.end + replacement.length - selectedSource.length;
      if (
        projectLine.text.slice(lock.start, lock.end) !==
        proposedText.slice(shiftedStart, shiftedEnd)
      ) {
        throw new Error("锁定内容不能被 AI 修改。");
      }
      continue;
    }

    const selectedLockStart = Math.max(lock.start, range.start) - range.start;
    const selectedLockEnd = Math.min(lock.end, range.end) - range.start;
    if (
      selectedSource.slice(selectedLockStart, selectedLockEnd) !==
      replacement.slice(selectedLockStart, selectedLockEnd)
    ) {
      throw new Error("锁定内容不能被 AI 修改。");
    }
  }
}

export function adoptAiText(
  project: PoemProject,
  options: AdoptAiOptions
): AdoptAiResult {
  const line = project.lines[options.lineIndex];
  if (!line) {
    throw new Error("AI adoption line does not exist.");
  }
  const range = resolveAdoptionRange(line.text.length, options);
  const proposedText =
    line.text.slice(0, range.start) +
    options.text +
    line.text.slice(range.end);
  validateAdoptionAgainstLocks(line, range, options.text, proposedText);

  const now = options.now ?? new Date().toISOString();
  const recordId = crypto.randomUUID();
  const origin = options.mode === "rewrite" ? "ai_edited" : "ai";
  const record: AiGenerationRecord = {
    id: recordId,
    provider: options.provider,
    model: options.model,
    promptSnapshot: options.promptSnapshot,
    ...(options.evidenceIds && options.evidenceIds.length > 0
      ? { evidenceIds: [...options.evidenceIds] }
      : {}),
    generatedAt: now,
    adoptedText: options.text,
    adoptedLineId: line.id,
    adoptedRange: {
      start: range.start,
      end: range.start + options.text.length,
      origin,
      aiRecordId: recordId
    }
  };
  const snapshot = createProjectSnapshot(project, "ai_adoption", { now });
  const delta = options.text.length - (range.end - range.start);
  const spans = line.spans
    .filter(
      (span) => !(span.start < range.end && range.start < span.end)
    )
    .map((span) =>
      span.start >= range.end
        ? {
            ...span,
            start: span.start + delta,
            end: span.end + delta
          }
        : { ...span }
    )
    .concat(record.adoptedRange)
    .sort((left, right) => left.start - right.start || left.end - right.end);
  const updatedLine = {
    ...line,
    text: proposedText,
    spans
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
