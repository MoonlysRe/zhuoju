import {
  FORM_LAYOUTS,
  PoemProjectSchema,
  type Form,
  type FormConfig,
  type PoemLine,
  type PoemProject,
  type RhymeBook
} from "@zhuoju/poetry-core";

import { createProjectSnapshot } from "./snapshots.js";

export interface DroppedLine {
  sourceIndex: number;
  lineId: string;
  text: string;
  reason: string;
}

export interface KeptLine {
  sourceIndex: number;
  targetIndex: number;
  lineId: string;
}

export interface FormChangePreview {
  kind: "form";
  targetForm: FormConfig;
  keptLines: KeptLine[];
  droppedLines: DroppedLine[];
  previewLines: PoemLine[];
}

export interface RhymeChangePreview {
  kind: "rhyme";
  targetForm: FormConfig;
  rhymeConflictLineIds: string[];
  rhymeConflicts: Array<{
    lineId: string;
    text: string;
  }>;
}

export type ChangePreview = FormChangePreview | RhymeChangePreview;

export interface ChangeEvidenceOptions {
  id?: string;
  now?: string;
}

function resolveTargetForm(
  project: PoemProject,
  target: Form | FormConfig
): FormConfig {
  if (typeof target !== "string") {
    return { ...target };
  }

  return {
    type: target,
    rhymeBook: project.form?.rhymeBook ?? "pingshui",
    firstLineRhymes: project.form?.firstLineRhymes ?? true
  };
}

function createBlankTargetLine(
  projectId: string,
  form: Form,
  index: number,
  charactersPerLine: number
): PoemLine {
  return {
    id: `${projectId}-form-${form}-${index + 1}`,
    text: "",
    locks: [],
    spans: [],
    tonePattern: Array<"ping" | "ze" | "free">(charactersPerLine).fill("free"),
    rhymeMark: false
  };
}

export function changeForm(
  project: PoemProject,
  target: Form | FormConfig
): FormChangePreview {
  const targetForm = resolveTargetForm(project, target);
  const layout = FORM_LAYOUTS[targetForm.type];
  const keptLines: KeptLine[] = [];
  const droppedLines: DroppedLine[] = [];
  const previewLines: PoemLine[] = [];

  for (const [sourceIndex, line] of project.lines.entries()) {
    if (previewLines.length >= layout.lineCount) {
      if (line.text.trim()) {
        droppedLines.push({
          sourceIndex,
          lineId: line.id,
          text: line.text,
          reason: "超出目标诗体句数"
        });
      }
      continue;
    }

    const compatible =
      line.text.length === 0 || line.text.length === layout.charactersPerLine;
    if (!compatible) {
      if (line.text.trim()) {
        droppedLines.push({
          sourceIndex,
          lineId: line.id,
          text: line.text,
          reason: `目标每句 ${layout.charactersPerLine} 字，原句为 ${line.text.length} 字`
        });
      }
      continue;
    }

    const targetIndex = previewLines.length;
    const targetLine: PoemLine = {
      ...line,
      locks: line.locks.map((lock) => ({ ...lock })),
      spans: line.spans.map((span) => ({ ...span })),
      tonePattern: Array.from(
        { length: layout.charactersPerLine },
        (_, index) => line.tonePattern[index] ?? "free"
      )
    };
    previewLines.push(targetLine);
    keptLines.push({
      sourceIndex,
      targetIndex,
      lineId: line.id
    });
  }

  while (previewLines.length < layout.lineCount) {
    previewLines.push(
      createBlankTargetLine(
        project.id,
        targetForm.type,
        previewLines.length,
        layout.charactersPerLine
      )
    );
  }

  return {
    kind: "form",
    targetForm,
    keptLines,
    droppedLines,
    previewLines
  };
}

export function applyFormChange(
  project: PoemProject,
  preview: FormChangePreview,
  confirmDroppedLines: boolean,
  options: ChangeEvidenceOptions = {}
): PoemProject {
  if (preview.droppedLines.length > 0 && !confirmDroppedLines) {
    throw new Error("改体会删除非空诗句，请先确认。");
  }

  const now = options.now ?? new Date().toISOString();
  const snapshot = createProjectSnapshot(project, "form_change", {
    id: options.id ?? crypto.randomUUID(),
    now
  });

  return PoemProjectSchema.parse({
    ...project,
    form: { ...preview.targetForm },
    lines: preview.previewLines.map((line) => ({
      ...line,
      locks: line.locks.map((lock) => ({ ...lock })),
      spans: line.spans.map((span) => ({ ...span })),
      tonePattern: [...line.tonePattern]
    })),
    snapshots: [...project.snapshots, snapshot],
    updatedAt: now
  });
}

export function previewRhymeChange(
  project: PoemProject,
  rhymeBook: RhymeBook,
  rhymeGroup?: string
): RhymeChangePreview {
  if (!project.form) {
    throw new Error("请先确认诗体，再修改韵书。");
  }

  return {
    kind: "rhyme",
    targetForm: {
      ...project.form,
      rhymeBook,
      rhymeGroup
    },
    rhymeConflictLineIds: project.lines
      .filter((line) => line.rhymeMark && line.text.trim())
      .map((line) => line.id),
    rhymeConflicts: project.lines
      .filter((line) => line.rhymeMark && line.text.trim())
      .map((line) => ({
        lineId: line.id,
        text: line.text
      }))
  };
}

export function applyRhymeChange(
  project: PoemProject,
  preview: RhymeChangePreview,
  confirmedConflictIds: string[],
  options: ChangeEvidenceOptions = {}
): PoemProject {
  const confirmed = new Set(confirmedConflictIds);
  if (preview.rhymeConflictLineIds.some((lineId) => !confirmed.has(lineId))) {
    throw new Error("仍有韵脚冲突未确认。");
  }

  const now = options.now ?? new Date().toISOString();
  const snapshot = createProjectSnapshot(project, "rhyme_change", {
    id: options.id ?? crypto.randomUUID(),
    now
  });

  return PoemProjectSchema.parse({
    ...project,
    form: { ...preview.targetForm },
    snapshots: [...project.snapshots, snapshot],
    updatedAt: now
  });
}
