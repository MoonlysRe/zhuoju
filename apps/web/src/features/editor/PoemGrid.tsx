import { useRef, useState, type KeyboardEvent } from "react";

import { FORM_LAYOUTS, type PoemProject } from "@zhuoju/poetry-core";

import { LineEditor } from "./LineEditor.js";
import { sanitizeLineText } from "./editorState.js";

export interface LineTextChange {
  lineId: string;
  text: string;
}

interface PoemGridProps {
  project: PoemProject;
  onLinesChange: (changes: LineTextChange[]) => void;
}

export function PoemGrid({ project, onLinesChange }: PoemGridProps) {
  const inputs = useRef<Array<HTMLInputElement | null>>([]);
  const [notice, setNotice] = useState<string | null>(null);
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

  return (
    <section className="poem-grid-panel" aria-label="诗句网格">
      <div className="poem-grid-heading">
        <div>
          <p className="eyebrow">结构化编辑</p>
          <h2>逐句录入</h2>
        </div>
        <p>平仄状态将在格律任务接入；当前字符位置保持中性。</p>
      </div>

      <div className="poem-grid">
        {project.lines.map((line, index) => (
          <LineEditor
            key={line.id}
            ref={(element) => {
              inputs.current[index] = element;
            }}
            charactersPerLine={charactersPerLine}
            index={index}
            line={line}
            onChange={(text) => updateSingleLine(index, text)}
            onKeyDown={handleKeyDown}
            onPasteLines={pasteLines}
          />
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
