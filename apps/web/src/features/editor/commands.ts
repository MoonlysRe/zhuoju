import {
  FORM_LAYOUTS,
  type AiGenerationRecord,
  type Form,
  type FormConfig,
  type LineOrigin,
  type LineSpan,
  type LockTarget,
  type PoemLine,
  type PoemProject,
  type RhymeBook
} from "@zhuoju/poetry-core";

export type EditorCommandErrorCode =
  | "LINE_NOT_FOUND"
  | "LOCKED_CONTENT"
  | "INVALID_RANGE"
  | "INVALID_PROJECT_STATE"
  | "UNSUPPORTED_SPAN_EDIT"
  | "UNSUPPORTED_FORM_CHANGE";

export class EditorCommandError extends Error {
  readonly code: EditorCommandErrorCode;

  constructor(code: EditorCommandErrorCode, message: string) {
    super(message);
    this.name = "EditorCommandError";
    this.code = code;
  }
}

export interface EditorCommand {
  label: string;
  apply(project: PoemProject): PoemProject;
  invert(project: PoemProject): EditorCommand;
  isNoop?(project: PoemProject): boolean;
}

function cloneLine(line: PoemLine): PoemLine {
  return {
    ...line,
    locks: line.locks.map((lock) => ({ ...lock })),
    spans: line.spans.map((span) => ({ ...span })),
    tonePattern: [...line.tonePattern]
  };
}

function findLine(project: PoemProject, lineId: string): PoemLine {
  const line = project.lines.find((candidate) => candidate.id === lineId);
  if (!line) {
    throw new EditorCommandError("LINE_NOT_FOUND", `Unknown line '${lineId}'.`);
  }
  return line;
}

function replaceLineInProject(
  project: PoemProject,
  lineId: string,
  line: PoemLine
): PoemProject {
  return {
    ...project,
    lines: project.lines.map((candidate) =>
      candidate.id === lineId ? cloneLine(line) : candidate
    )
  };
}

function rangesOverlap(
  left: { start: number; end: number },
  right: { start: number; end: number }
): boolean {
  return left.start < right.end && right.start < left.end;
}

function changedRangesIntersectLocks(previous: string, next: string, locks: LockTarget[]): boolean {
  const maximum = Math.max(previous.length, next.length);

  for (let index = 0; index < maximum; index += 1) {
    if ((previous[index] ?? "") === (next[index] ?? "")) {
      continue;
    }

    const changed = { start: index, end: index + 1 };
    if (locks.some((lock) => rangesOverlap(lock, changed))) {
      return true;
    }
  }

  return false;
}

function transitionSpan(span: LineSpan, previousText: string): LineSpan {
  if (span.origin === "exact_quote") {
    return {
      ...span,
      origin: "adaptation",
      originalText: previousText
    };
  }

  if (span.origin === "ai") {
    return {
      ...span,
      origin: "ai_edited"
    };
  }

  return { ...span };
}

function lineStateCommand(
  label: string,
  lineId: string,
  fromLine: PoemLine,
  toLine: PoemLine
): EditorCommand {
  const from = cloneLine(fromLine);
  const to = cloneLine(toLine);

  return {
    label,
    isNoop: () => JSON.stringify(from) === JSON.stringify(to),
    apply: (project) => replaceLineInProject(project, lineId, to),
    invert: () => lineStateCommand(label, lineId, to, from)
  };
}

export function replaceLine(
  project: PoemProject,
  lineId: string,
  nextText: string
): EditorCommand {
  const currentLine = cloneLine(findLine(project, lineId));
  if (changedRangesIntersectLocks(currentLine.text, nextText, currentLine.locks)) {
    throw new EditorCommandError(
      "LOCKED_CONTENT",
      "Unlock the selected text before editing it manually."
    );
  }

  if (currentLine.spans.length > 0 && currentLine.text.length !== nextText.length) {
    throw new EditorCommandError(
      "UNSUPPORTED_SPAN_EDIT",
      "Changing the length of a line with tracked provenance requires the provenance editor."
    );
  }

  const spans =
    currentLine.text === nextText
      ? currentLine.spans
      : currentLine.spans.map((span) => transitionSpan(span, currentLine.text));
  const nextLine = {
    ...currentLine,
    text: nextText,
    spans
  };

  return lineStateCommand(`Replace line ${lineId}`, lineId, currentLine, nextLine);
}

export function setLocks(
  project: PoemProject,
  lineId: string,
  locks: LockTarget[]
): EditorCommand {
  const currentLine = cloneLine(findLine(project, lineId));
  const nextLine = {
    ...currentLine,
    locks: locks
      .map((lock) => ({ ...lock }))
      .sort((left, right) => left.start - right.start || left.end - right.end)
  };

  return lineStateCommand(`Set locks for ${lineId}`, lineId, currentLine, nextLine);
}

export interface ChangeOriginInput {
  start: number;
  end: number;
  origin: LineOrigin;
  sourceId?: string;
  aiRecordId?: string;
  originalText?: string;
}

export function changeOrigin(
  project: PoemProject,
  lineId: string,
  input: ChangeOriginInput
): EditorCommand {
  const currentLine = cloneLine(findLine(project, lineId));
  if (input.start < 0 || input.end > currentLine.text.length || input.end <= input.start) {
    throw new EditorCommandError("INVALID_RANGE", "Provenance range is outside the line.");
  }

  const nextSpan: LineSpan = {
    start: input.start,
    end: input.end,
    origin: input.origin,
    sourceId: input.sourceId,
    aiRecordId: input.aiRecordId,
    originalText: input.originalText
  };
  const nextLine = {
    ...currentLine,
    spans: currentLine.spans
      .filter((span) => !rangesOverlap(span, nextSpan))
      .concat(nextSpan)
      .sort((left, right) => left.start - right.start || left.end - right.end)
  };

  return lineStateCommand(`Change provenance for ${lineId}`, lineId, currentLine, nextLine);
}

function aiAdoptionCommand(
  label: string,
  fromLine: PoemLine,
  toLine: PoemLine,
  fromRecords: AiGenerationRecord[],
  toRecords: AiGenerationRecord[]
): EditorCommand {
  const from = {
    line: cloneLine(fromLine),
    records: fromRecords.map((record) => ({ ...record }))
  };
  const to = {
    line: cloneLine(toLine),
    records: toRecords.map((record) => ({ ...record }))
  };

  return {
    label,
    isNoop: () => JSON.stringify(from) === JSON.stringify(to),
    apply: (project) => {
      const lineProject = replaceLineInProject(project, to.line.id, to.line);
      return {
        ...lineProject,
        adoptedAiRecords: to.records.map((record) => ({
          ...record,
          adoptedRange: { ...record.adoptedRange }
        }))
      };
    },
    invert: () => aiAdoptionCommand(label, to.line, from.line, to.records, from.records)
  };
}

export function adoptAiLine(
  project: PoemProject,
  record: AiGenerationRecord
): EditorCommand {
  const currentLine = cloneLine(findLine(project, record.adoptedLineId));
  if (
    record.adoptedRange.end > record.adoptedText.length ||
    record.adoptedRange.end <= record.adoptedRange.start
  ) {
    throw new EditorCommandError("INVALID_RANGE", "AI adoption range is invalid.");
  }

  if (changedRangesIntersectLocks(currentLine.text, record.adoptedText, currentLine.locks)) {
    throw new EditorCommandError(
      "LOCKED_CONTENT",
      "AI output cannot change a locked character."
    );
  }

  const spans = currentLine.spans
    .filter((span) => !rangesOverlap(span, record.adoptedRange))
    .concat({ ...record.adoptedRange })
    .sort((left, right) => left.start - right.start || left.end - right.end);
  const nextLine = {
    ...currentLine,
    text: record.adoptedText,
    spans
  };
  const nextRecords = [
    ...project.adoptedAiRecords.filter((item) => item.id !== record.id),
    {
      ...record,
      adoptedRange: { ...record.adoptedRange }
    }
  ];

  return aiAdoptionCommand(
    `Adopt AI line ${record.id}`,
    currentLine,
    nextLine,
    project.adoptedAiRecords,
    nextRecords
  );
}

interface FormState {
  form: FormConfig | null;
  tonePatterns: Map<string, PoemLine["tonePattern"]>;
}

function formStateCommand(label: string, from: FormState, to: FormState): EditorCommand {
  const cloneState = (state: FormState): FormState => ({
    form: state.form ? { ...state.form } : null,
    tonePatterns: new Map(
      [...state.tonePatterns].map(([lineId, tones]) => [lineId, [...tones]])
    )
  });
  const fromState = cloneState(from);
  const toState = cloneState(to);

  return {
    label,
    isNoop: () =>
      JSON.stringify(fromState.form) === JSON.stringify(toState.form) &&
      JSON.stringify([...fromState.tonePatterns]) === JSON.stringify([...toState.tonePatterns]),
    apply: (project) => ({
      ...project,
      form: toState.form ? { ...toState.form } : null,
      lines: project.lines.map((line) => ({
        ...line,
        tonePattern: [...(toState.tonePatterns.get(line.id) ?? line.tonePattern)]
      }))
    }),
    invert: () => formStateCommand(label, toState, fromState)
  };
}

function resolveFormConfig(form: Form | FormConfig): FormConfig {
  return typeof form === "string"
    ? {
        type: form,
        rhymeBook: "pingshui",
        firstLineRhymes: true
      }
    : { ...form };
}

export function changeForm(
  project: PoemProject,
  form: Form | FormConfig
): EditorCommand {
  const nextForm = resolveFormConfig(form);
  const layout = FORM_LAYOUTS[nextForm.type];

  if (project.lines.length !== layout.lineCount) {
    throw new EditorCommandError(
      "UNSUPPORTED_FORM_CHANGE",
      "This form change requires a preview that preserves or explicitly drops lines."
    );
  }

  if (project.lines.some((line) => line.text.length > layout.charactersPerLine)) {
    throw new EditorCommandError(
      "UNSUPPORTED_FORM_CHANGE",
      "A non-empty line is too long for the target form."
    );
  }

  const tonePatterns = new Map(
    project.lines.map((line) => [
      line.id,
      Array.from(
        { length: layout.charactersPerLine },
        (_, index) => line.tonePattern[index] ?? "free"
      ) as PoemLine["tonePattern"]
    ])
  );

  return formStateCommand(
    `Change form to ${nextForm.type}`,
    {
      form: project.form,
      tonePatterns: new Map(project.lines.map((line) => [line.id, line.tonePattern]))
    },
    {
      form: nextForm,
      tonePatterns
    }
  );
}

export function changeRhyme(
  project: PoemProject,
  rhymeBook: RhymeBook,
  rhymeGroup?: string
): EditorCommand {
  if (!project.form) {
    throw new EditorCommandError(
      "UNSUPPORTED_FORM_CHANGE",
      "Choose a form before changing the rhyme book."
    );
  }

  const nextForm: FormConfig = {
    ...project.form,
    rhymeBook,
    rhymeGroup
  };
  const tonePatterns = new Map(
    project.lines.map((line) => [line.id, [...line.tonePattern] as PoemLine["tonePattern"]])
  );

  return formStateCommand(
    `Change rhyme book to ${rhymeBook}`,
    {
      form: project.form,
      tonePatterns
    },
    {
      form: nextForm,
      tonePatterns
    }
  );
}

export function finalize(project: PoemProject): EditorCommand {
  return statusCommand(project.status, "final");
}

function statusCommand(
  fromStatus: PoemProject["status"],
  toStatus: PoemProject["status"]
): EditorCommand {
  return {
    label: toStatus === "final" ? "Finalize project" : "Restore previous project status",
    isNoop: () => fromStatus === toStatus,
    apply: (project) => ({
      ...project,
      status: toStatus
    }),
    invert: () => statusCommand(toStatus, fromStatus)
  };
}
