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
}

export function PoemGrid({
  project,
  onLinesChange,
  onLockChanges,
  onCharacterFocus
}: PoemGridProps) {
  const inputs = useRef<Array<HTMLInputElement | null>>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeLineIndex, setActiveLineIndex] = useState(0);
  const [selection, setSelection] = useState<TextRange>({ start: 0, end: 0 });
  const charactersPerLine = project.form
    ? FORM_LAYOUTS[project.form.type].charactersPerLine
    : Math.max(5, ...project.lines.map((line) => line.tonePattern.length));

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

  function applyLock(level: LockLevel, range: TextRange): void {
    if (!onLockChanges) {
      return;
    }

    const line = project.lines[activeLineIndex];
    if (!line || line.text.length === 0 || range.end > line.text.length) {
      return;
    }

    const currentLock: LockTarget = { ...range, level };
    const currentLocks = mergeAdjacentLocks(
      normalizeLocks([...line.locks, currentLock], line.text.length)
    );
    const changes: LineLockChange[] =
      level === "couplet"
        ? [line, project.lines[activeLineIndex + (activeLineIndex % 2 === 0 ? 1 : -1)]]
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
  }

  return (
    <section className="poem-grid-panel" aria-label="诗句网格">
      <div className="poem-grid-heading">
        <div>
          <p className="eyebrow">结构化编辑</p>
          <h2>逐句录入</h2>
        </div>
        <p>平仄状态将在格律任务接入；当前字符位置保持中性。</p>
      </div>

      {onLockChanges && project.lines[activeLineIndex] ? (
        <LockToolbar
          line={project.lines[activeLineIndex]!}
          selection={selection}
          onApply={applyLock}
        />
      ) : null}

      <div className="poem-grid">
        {project.lines.map((line, index) => (
          <div className="poem-line-group" key={line.id}>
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
                setActiveLineIndex(lineIndex);
                setSelection(range);
                onCharacterFocus?.(lineIndex, range.start);
              }}
            />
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
