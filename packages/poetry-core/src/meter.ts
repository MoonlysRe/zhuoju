import {
  checkMeter,
  createTongyunRhymeTable,
  getRhymeTable,
  registerRhymeTable,
  type CheckResult,
  type Issue as VendorIssue,
  type RhymeBookId
} from "cn-poetry-meter-check/browser";

import { FORM_LAYOUTS } from "./forms.js";
import type { Form, IssueState, PoemProject, RhymeBook } from "./types.js";

export type MeterIssueCategory =
  | "lineLength"
  | "tone"
  | "rhyme"
  | "coupling"
  | "polyphone"
  | "unsupported";

export interface MeterIssue {
  id: string;
  category: MeterIssueCategory;
  state: IssueState;
  message: string;
  lineIndex?: number | undefined;
  charIndex?: number | undefined;
  char?: string | undefined;
  suggestion?: string | undefined;
}

export type MeterTone = "ping" | "ze" | "uncertain" | "free";

export interface MeterCharacter {
  char: string;
  tone: MeterTone;
  expected: MeterTone;
  isRhyme: boolean;
}

export interface ConstraintReport {
  form: Form | null;
  rhymeBook: RhymeBook;
  inferredRhymeGroup?: string | undefined;
  overallState: IssueState;
  issues: MeterIssue[];
  characters: MeterCharacter[][];
  blocking: false;
}

export interface CheckPoemOptions {
  rhymeBook?: RhymeBook;
}

export function characterRhymeGroups(char: string, rhymeBook: RhymeBook): string[] {
  try {
    return [...new Set(getRhymeTable(rhymeBook).getToneInfo(char).groups.map((group) => group.label))];
  } catch {
    return [];
  }
}

let rhymeBookInitialization: Promise<void> | null = null;

export function initializeMeterRhymeBooks(): Promise<void> {
  if (!rhymeBookInitialization) {
    rhymeBookInitialization = createTongyunRhymeTable()
      .then((table) => {
        registerRhymeTable(table);
      })
      .catch(() => {
        // Tongyun remains unavailable and is reported as uncertain at check time.
      });
  }

  return rhymeBookInitialization;
}

function mapTone(
  tone: "level" | "oblique" | "either" | "unknown" | undefined
): Exclude<MeterTone, "free"> {
  if (tone === "level") {
    return "ping";
  }
  if (tone === "oblique") {
    return "ze";
  }
  return "uncertain";
}

function mapCategory(issue: VendorIssue): MeterIssueCategory {
  switch (issue.category) {
    case "form":
      return "lineLength";
    case "rhyme":
      return "rhyme";
    case "dui":
    case "nian":
    case "duizhang":
      return "coupling";
    case "polyphone":
      return "polyphone";
    case "pingze":
    case "ti":
    case "guping":
    case "sanping":
    case "sanze":
    case "aojiu":
      return "tone";
    default:
      return "unsupported";
  }
}

function mapIssueState(issue: VendorIssue, category: MeterIssueCategory): IssueState {
  if (category === "polyphone" || category === "unsupported") {
    return "uncertain";
  }

  if (/未.*录|未知|无法识别|不支持/.test(issue.message)) {
    return "uncertain";
  }

  return "warning";
}

function mapVendorIssues(result: CheckResult): MeterIssue[] {
  return result.issues.map((issue, index) => {
    const category = mapCategory(issue);
    return {
      id: `${category}-${issue.position?.lineIndex ?? "all"}-${issue.position?.charIndex ?? index}`,
      category,
      state: mapIssueState(issue, category),
      message: issue.message,
      lineIndex: issue.position?.lineIndex,
      charIndex: issue.position?.charIndex,
      char: issue.position?.char,
      suggestion: issue.suggestion
    };
  });
}

function structuralIssues(project: PoemProject): MeterIssue[] {
  if (!project.form) {
    return [];
  }

  const layout = FORM_LAYOUTS[project.form.type];
  const issues: MeterIssue[] = [];
  if (project.lines.length !== layout.lineCount) {
    issues.push({
      id: `lineLength-count-${project.lines.length}`,
      category: "lineLength",
      state: "warning",
      message: `当前诗体需要 ${layout.lineCount} 句，现有 ${project.lines.length} 句。`
    });
  }

  project.lines.forEach((line, lineIndex) => {
    if (
      line.text.length > 0 &&
      line.text.length !== layout.charactersPerLine
    ) {
      issues.push({
        id: `lineLength-${lineIndex}-${line.text.length}`,
        category: "lineLength",
        state: "warning",
        lineIndex,
        message: `第 ${lineIndex + 1} 句需要 ${layout.charactersPerLine} 字，现有 ${line.text.length} 字。`
      });
    }
  });

  return issues;
}

function mapCharacters(project: PoemProject, result: CheckResult): MeterCharacter[][] {
  if (result.lines) {
    return result.lines.map((line) =>
      line.cells.map((cell) => ({
        char: cell.char,
        tone: mapTone(cell.tone),
        expected: cell.expected ? mapTone(cell.expected) : "free",
        isRhyme: Boolean(cell.isRhyme)
      }))
    );
  }

  return project.lines.map((line) =>
    Array.from(line.text).map((char) => ({
      char,
      tone: "uncertain",
      expected: "free",
      isRhyme: line.rhymeMark
    }))
  );
}

function mapPartialCharacters(
  project: PoemProject,
  rhymeBook: RhymeBook
): MeterCharacter[][] {
  return project.lines.map((line) => {
    if (!line.text) {
      return [];
    }
    try {
      const result = checkMeter(line.text, {
        form: "auto",
        rhymeBook: rhymeBook as RhymeBookId,
        strictness: "normal"
      });
      return (
        result.lines?.[0]?.cells.map((cell) => ({
          char: cell.char,
          tone: mapTone(cell.tone),
          expected: "free" as const,
          isRhyme: false
        })) ?? []
      );
    } catch {
      return Array.from(line.text).map((char) => ({
        char,
        tone: "uncertain" as const,
        expected: "free" as const,
        isRhyme: false
      }));
    }
  });
}

export function checkPoem(
  project: PoemProject,
  options: CheckPoemOptions = {}
): ConstraintReport {
  const rhymeBook = options.rhymeBook ?? project.form?.rhymeBook ?? "pingshui";
  const formLayout = project.form ? FORM_LAYOUTS[project.form.type] : null;
  const hasCompleteForm =
    !formLayout ||
    (project.lines.length === formLayout.lineCount &&
      project.lines.every(
        (line) => line.text.length === formLayout.charactersPerLine
      ));

  if (project.form && !hasCompleteForm) {
    const issues = structuralIssues(project);
    return {
      form: project.form.type,
      rhymeBook,
      overallState: issues.length > 0 ? "warning" : "ok",
      issues,
      characters: mapPartialCharacters(project, rhymeBook),
      blocking: false
    };
  }

  let result: CheckResult;
  try {
    result = checkMeter(project.lines.map((line) => line.text).join("\n"), {
      form: project.form?.type ?? "auto",
      rhymeBook: rhymeBook as RhymeBookId,
      strictness: "normal"
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "当前韵书未能加载，需人工判断。";
    const issues = [
      ...structuralIssues(project),
      {
        id: `unsupported-rhyme-book-${rhymeBook}`,
        category: "unsupported" as const,
        state: "uncertain" as const,
        message
      }
    ];
    return {
      form: project.form?.type ?? null,
      rhymeBook,
      overallState: "uncertain",
      issues,
      characters: mapCharacters(project, {
        rhymeBook: rhymeBook as RhymeBookId,
        passed: false,
        issues: [],
        stats: { errors: 0, warnings: 0, infos: 0 }
      }),
      blocking: false
    };
  }

  const issues = [...structuralIssues(project), ...mapVendorIssues(result)];
  const overallState: IssueState = issues.some((issue) => issue.state === "uncertain")
    ? "uncertain"
    : issues.length > 0
      ? "warning"
      : "ok";

  return {
    form: project.form?.type ?? result.form?.id ?? null,
    rhymeBook,
    inferredRhymeGroup: result.inferredRhymeGroup,
    overallState,
    issues,
    characters: mapCharacters(project, result),
    blocking: false
  };
}
