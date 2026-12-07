import { useRef, useState, type KeyboardEvent } from "react";

import {
  FORM_LAYOUTS,
  mergeAdjacentLocks,
  normalizeLocks,
  type ConstraintReport,
  type Form,
  type LockLevel,
  type LockTarget,
  type PoemProject,
  type TextRange
} from "@zhuoju/poetry-core";

import { LineEditor } from "./LineEditor.js";
import { LockToolbar } from "./LockToolbar.js";
import { SourceBadge } from "./SourceBadge.js";
import { sanitizeLineText } from "./editorState.js";
import { ScrollFrame } from "../../app/ScrollFrame";
import { formLabels } from "../brief/creationComposerModel";

export interface LineTextChange {
  lineId: string;
  text: string;
}

export interface LineLockChange {
  lineId: string;
  locks: LockTarget[];
}

interface PoemGridProps {
  project: PoemProject;
  meterReport?: ConstraintReport | undefined;
  alternativesByLine?: Record<string, number>;
  onTrial?: (index: number) => void;
  compact?: boolean;
  currentSelection?: { lineIndex: number; selection: TextRange } | null;
  onWorkshop?: (lineIndex: number) => void;
  onLinesChange: (changes: LineTextChange[]) => void;
  onLockChanges?: (changes: LineLockChange[]) => void;
  onCharacterFocus?: (lineIndex: number, charIndex: number) => void;
  onSelectionChange?: (lineIndex: number, range: TextRange) => void;
}

function structureRolesForLines(
  formType: Form | undefined,
  lineCount: number,
  skeletonRoles: string[]
): string[] {
  const coupletForm = formType === "wulv" || formType === "qilv";
  const fallbackRoles = coupletForm
    ? ["首联", "颔联", "颈联", "尾联"]
    : ["起", "承", "转", "合"];
  const roles = skeletonRoles.length > 0 ? skeletonRoles : fallbackRoles;

  if (!coupletForm) {
    return Array.from({ length: lineCount }, (_, index) => roles[index] ?? "");
  }

  if (roles.length >= lineCount) {
    return roles.slice(0, lineCount);
  }

  const coupletRoles =
    roles.length >= Math.ceil(lineCount / 2) ? roles : fallbackRoles;
  return Array.from({ length: lineCount }, (_, index) => {
    const role = coupletRoles[Math.floor(index / 2)];
    return role ? `${role}·${index % 2 === 0 ? "出句" : "对句"}` : "";
  });
}

export function PoemGrid({
  project,
  meterReport, alternativesByLine, onTrial, compact = false,
  currentSelection,
  onWorkshop,
  onLinesChange,
  onLockChanges,
  onCharacterFocus,
  onSelectionChange
}: PoemGridProps) {
  const inputs = useRef<Array<HTMLInputElement | null>>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [local, setLocal] = useState({ lineIndex: 0, selection: { start: 0, end: 0 } });
  const { lineIndex: activeLineIndex, selection } = currentSelection ?? local;
  function select(lineIndex: number, range: TextRange, charIndex = range.start): void {
    if (currentSelection === undefined) setLocal({ lineIndex, selection: range });
    onSelectionChange?.(lineIndex, range);
    onCharacterFocus?.(lineIndex, charIndex);
  }
  const selectionAnchor = useRef({ lineIndex: 0, charIndex: 0 });
  const charactersPerLine = project.form
    ? FORM_LAYOUTS[project.form.type].charactersPerLine
    : Math.max(5, ...project.lines.map((line) => line.tonePattern.length));
  const structureRoles = structureRolesForLines(
    project.form?.type,
    project.lines.length,
    project.creationContext?.skeleton.map((slot) => slot.role) ?? []
  );

  if (project.lines.length === 0) {
    return (
      <div className="poem-grid-panel empty-state">
        <h2>尚无诗句</h2>
        <p>先确认一种诗体，或在无诗体草稿中手动建立句子。</p>
      </div>
    );
  }

  function focusLine(index: number, caret: "start" | "end" = "end"): void {
    const input = inputs.current[index];
    if (!input) {
      return;
    }

    input.focus();
    const position = caret === "start" ? 0 : input.value.length;
    input.setSelectionRange(position, position);
  }

  function handleKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>): void {
    if (event.key === "Enter" || event.key === "ArrowDown") {
      event.preventDefault();
      focusLine(index + 1);
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      focusLine(index - 1);
      return;
    }

    if (
      event.key === "Backspace" &&
      event.currentTarget.selectionStart === 0 &&
      event.currentTarget.selectionEnd === 0
    ) {
      event.preventDefault();
      focusLine(index - 1);
    }
  }

  function updateSingleLine(index: number, text: string): void {
    const line = project.lines[index];
    if (!line) {
      return;
    }
    setNotice(null);
    onLinesChange([{ lineId: line.id, text }]);
  }

  function pasteLines(startIndex: number, pastedLines: string[]): void {
    const available = Math.max(0, project.lines.length - startIndex);
    const accepted = pastedLines.slice(0, available).map((text) =>
      sanitizeLineText(text, charactersPerLine)
    );
    const changes = accepted.map((text, offset) => ({
      lineId: project.lines[startIndex + offset]!.id,
      text
    }));

    setNotice(
      pastedLines.length > available
        ? `当前诗体只接收前 ${available} 句，多出的行未写入。`
        : null
    );
    if (changes.length > 0) {
      onLinesChange(changes);
    }
  }

  function applyLock(
    level: LockLevel,
    range: TextRange,
    lineIndex = activeLineIndex
  ): void {
    if (!onLockChanges) {
      return;
    }

    const line = project.lines[lineIndex];
    if (!line || line.text.length === 0 || range.end > line.text.length) {
      return;
    }

    const currentLock: LockTarget = { ...range, level };
    const currentLocks = mergeAdjacentLocks(
      normalizeLocks([...line.locks, currentLock], line.text.length)
    );
    const changes: LineLockChange[] =
      level === "couplet"
        ? [line, project.lines[lineIndex + (lineIndex % 2 === 0 ? 1 : -1)]]
            .filter((candidate): candidate is NonNullable<typeof candidate> => Boolean(candidate))
            .filter((candidate) => candidate.text.length > 0)
            .map((candidate) => ({
              lineId: candidate.id,
              locks: mergeAdjacentLocks(
                normalizeLocks(
                  [
                    ...candidate.locks,
                    {
                      start: 0,
                      end: candidate.text.length,
                      level: "couplet"
                    }
                  ],
                  candidate.text.length
                )
              )
            }))
        : [{ lineId: line.id, locks: currentLocks }];

    onLockChanges(changes);
    setNotice(
      level === "character"
        ? `已锁定第 ${lineIndex + 1} 句第 ${range.start + 1} 字。`
        : level === "word"
          ? `已锁定第 ${lineIndex + 1} 句第 ${range.start + 1}–${range.end} 字。`
          : level === "line"
            ? `已锁定第 ${lineIndex + 1} 句。`
            : `已锁定第 ${lineIndex + 1} 句所在的一联。`
    );
  }

  function removeLock(lineIndex: number, target: LockTarget): void {
    if (!onLockChanges) {
      return;
    }
    const line = project.lines[lineIndex];
    if (!line) {
      return;
    }
    const locks = line.locks.filter(
      (lock) =>
        lock.start !== target.start ||
        lock.end !== target.end ||
        lock.level !== target.level
    );
    onLockChanges([{ lineId: line.id, locks }]);
    setNotice(
      `已解除第 ${lineIndex + 1} 句第 ${target.start + 1}–${target.end} 字的锁定。`
    );
  }

  function selectCharacters(
    lineIndex: number,
    charIndex: number,
    options: { extend: boolean }
  ): void {
    const line = project.lines[lineIndex];
    if (!line) {
      return;
    }
    const characterCount = Array.from(line.text).length;
    if (charIndex < 0 || charIndex >= characterCount) {
      return;
    }

    const extendsCurrentLine =
      options.extend && selectionAnchor.current.lineIndex === lineIndex;
    if (!extendsCurrentLine) {
      selectionAnchor.current = { lineIndex, charIndex };
    }

    const start = extendsCurrentLine
      ? Math.min(selectionAnchor.current.charIndex, charIndex)
      : charIndex;
    const end = extendsCurrentLine
      ? Math.max(selectionAnchor.current.charIndex, charIndex) + 1
      : charIndex + 1;
    const nextSelection = { start, end };
    select(lineIndex, nextSelection, charIndex);
  }

  return (
    <section className="poem-grid-panel" aria-label="诗句网格">
      <ScrollFrame className="manuscript-frame" />
      <div className="poem-grid-heading">
        <h2>诗稿</h2>
        {!compact && project.form && <p>{formLabels[project.form.type]} · {project.lines.filter((line) => line.text).length} / {project.lines.length} 句</p>}
      </div>

      <div className="poem-grid">
        {project.lines.map((line, index) => (
          <div
            className={`poem-line-group${index === activeLineIndex ? " is-active" : ""}`}
            key={line.id}
          >
            <LineEditor
              ref={(element) => {
                inputs.current[index] = element;
              }}
              charactersPerLine={charactersPerLine}
              index={index}
              line={line}
              onChange={(text) => updateSingleLine(index, text)}
              onKeyDown={handleKeyDown}
              onPasteLines={pasteLines}
              onSelectionChange={(lineIndex, range) => {
                selectionAnchor.current = { lineIndex, charIndex: range.start };
                select(lineIndex, range);
              }}
              meterCharacters={meterReport?.characters[index]}
              meterIssues={meterReport?.issues.filter(issue => issue.lineIndex === index)}
              onWorkshop={onWorkshop}
              onCharacterSelect={selectCharacters}
              onQuickLock={(lineIndex, range) =>
                applyLock(
                  range.end - range.start === 1 ? "character" : "word",
                  range,
                  lineIndex
                )
              }
              structureRole={compact ? undefined : structureRoles[index]}
              showCharacterTools={!compact}
              selection={index === activeLineIndex ? selection : undefined}
            />
            {onTrial && ((!compact && index === activeLineIndex) || line.text || alternativesByLine?.[line.id]) ? <button className="trial-entry text-action" type="button" onClick={() => onTrial(index)}
              aria-label={`第 ${index + 1} 句：试个写法，备选 ${alternativesByLine?.[line.id] ?? 0}`}>
              试个写法{alternativesByLine?.[line.id] ? ` · 备选 ${alternativesByLine[line.id]}` : ""}
            </button> : null}
            {!compact && index === activeLineIndex && line.text ? (
              <LockToolbar
                line={line}
                lineIndex={index}
                selection={selection}
                onApply={(level, range) => applyLock(level, range, index)}
                onClearSelection={() => select(index, { start: 0, end: 0 })}
                onRemoveLock={
                  onLockChanges
                    ? (target) => removeLock(index, target)
                    : undefined
                }
              />
            ) : null}
            {!compact && index === activeLineIndex && line.text && onLockChanges ? (
              <details className="touch-range">
                <summary>选字锁定</summary>
                <form onSubmit={(event) => {
                  event.preventDefault();
                  const data = new FormData(event.currentTarget);
                  const first = Number(data.get("first"));
                  const last = Number(data.get("last"));
                  applyLock(first === last ? "character" : "word", {
                    start: Math.min(first, last), end: Math.max(first, last) + 1
                  }, index);
                }}>
                  {(["first", "last"] as const).map((edge) => (
                    <label key={edge}>
                      {edge === "first" ? "起始字" : "结束字"}
                      <select name={edge}>
                        {Array.from(line.text, (char, charIndex) => (
                          <option key={charIndex} value={charIndex}>{charIndex + 1} · {char}</option>
                        ))}
                      </select>
                    </label>
                  ))}
                  <button className="secondary-action button-reset" type="submit">锁定范围</button>
                </form>
              </details>
            ) : null}
            {line.spans.length > 0 ? (
              <div className="source-badge-row">
                {line.spans.map((span, spanIndex) => (
                  <SourceBadge
                    key={`${span.start}-${span.end}-${spanIndex}`}
                    origin={span.origin}
                  />
                ))}
              </div>
            ) : null}
          </div>
        ))}
      </div>

      {notice ? (
        <p className="grid-notice" role="status">
          {notice}
        </p>
      ) : null}
    </section>
  );
}
