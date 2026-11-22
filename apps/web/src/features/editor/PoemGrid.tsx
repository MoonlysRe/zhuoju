import { useRef, useState, type KeyboardEvent } from "react";

import {
  FORM_LAYOUTS,
  mergeAdjacentLocks,
  normalizeLocks,
  type LockLevel,
  type LockTarget,
  type PoemProject,
  type TextRange
} from "@zhuoju/poetry-core";

import { LineEditor } from "./LineEditor.js";
import { LockToolbar } from "./LockToolbar.js";
import { SourceBadge } from "./SourceBadge.js";
import { sanitizeLineText } from "./editorState.js";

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
  onLinesChange: (changes: LineTextChange[]) => void;
  onLockChanges?: (changes: LineLockChange[]) => void;
  onCharacterFocus?: (lineIndex: number, charIndex: number) => void;
  onSelectionChange?: (lineIndex: number, range: TextRange) => void;
}

export function PoemGrid({
  project,
  onLinesChange,
  onLockChanges,
  onCharacterFocus,
  onSelectionChange
}: PoemGridProps) {
  const inputs = useRef<Array<HTMLInputElement | null>>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeLineIndex, setActiveLineIndex] = useState(0);
  const activeLineIndexRef = useRef(0);
  const [selection, setSelection] = useState<TextRange>({ start: 0, end: 0 });
  const selectionAnchor = useRef(0);
  const charactersPerLine = project.form
    ? FORM_LAYOUTS[project.form.type].charactersPerLine
    : Math.max(5, ...project.lines.map((line) => line.tonePattern.length));
  const structureRoles =
    project.creationContext?.skeleton.map((slot) => slot.role) ??
    (project.form?.type === "wulv" || project.form?.type === "qilv"
      ? ["首联", "颔联", "颈联", "尾联"]
      : ["起", "承", "转", "合"]);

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
      options.extend && activeLineIndexRef.current === lineIndex;
    if (!extendsCurrentLine) {
      selectionAnchor.current = charIndex;
    }

    const start = extendsCurrentLine
      ? Math.min(selectionAnchor.current, charIndex)
      : charIndex;
    const end = extendsCurrentLine
      ? Math.max(selectionAnchor.current, charIndex) + 1
      : charIndex + 1;
    const nextSelection = { start, end };
    activeLineIndexRef.current = lineIndex;
    setActiveLineIndex(lineIndex);
    setSelection(nextSelection);
    onSelectionChange?.(lineIndex, nextSelection);
    onCharacterFocus?.(lineIndex, charIndex);
  }

  return (
    <section className="poem-grid-panel" aria-label="诗句网格">
      <div className="poem-grid-heading">
        <div>
          <p className="eyebrow">结构化编辑</p>
          <h2>逐句录入</h2>
        </div>
        <p>点选字位，或直接拖选诗句；选中后可在本句下方锁定范围。</p>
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
                activeLineIndexRef.current = lineIndex;
                setActiveLineIndex(lineIndex);
                setSelection(range);
                selectionAnchor.current = range.start;
                onSelectionChange?.(lineIndex, range);
                onCharacterFocus?.(lineIndex, range.start);
              }}
              onCharacterSelect={selectCharacters}
              onQuickLock={(lineIndex, range) =>
                applyLock(
                  range.end - range.start === 1 ? "character" : "word",
                  range,
                  lineIndex
                )
              }
              structureRole={structureRoles[index]}
              selection={index === activeLineIndex ? selection : undefined}
            />
            {index === activeLineIndex ? (
              <LockToolbar
                line={line}
                lineIndex={index}
                selection={selection}
                onApply={(level, range) => applyLock(level, range, index)}
                onClearSelection={() => setSelection({ start: 0, end: 0 })}
                onRemoveLock={
                  onLockChanges
                    ? (target) => removeLock(index, target)
                    : undefined
                }
              />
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
