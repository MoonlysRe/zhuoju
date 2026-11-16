import {
  forwardRef,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type ClipboardEvent,
  type CompositionEvent,
  type KeyboardEvent,
  type SyntheticEvent
} from "react";

import type { PoemLine } from "@zhuoju/poetry-core";

import {
  characterLength,
  sanitizeLineText,
  splitPastedLines
} from "./editorState.js";

interface LineEditorProps {
  line: PoemLine;
  index: number;
  charactersPerLine: number;
  onChange: (value: string) => void;
  onPasteLines: (startIndex: number, lines: string[]) => void;
  onKeyDown: (index: number, event: KeyboardEvent<HTMLInputElement>) => void;
  onSelectionChange: (index: number, range: { start: number; end: number }) => void;
}

export const LineEditor = forwardRef<HTMLInputElement, LineEditorProps>(
  function LineEditor(
    {
      line,
      index,
      charactersPerLine,
      onChange,
      onPasteLines,
      onKeyDown,
      onSelectionChange
    },
    forwardedRef
  ) {
    const [compositionDraft, setCompositionDraft] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const skipNextChange = useRef(false);
    const displayValue = compositionDraft ?? line.text;
    const characters = Array.from(displayValue);
    const lineLabel = charactersPerLine === 5 ? "五言" : "七言";

    function commit(rawValue: string): void {
      const sanitized = sanitizeLineText(rawValue, charactersPerLine);
      if (characterLength(rawValue) > charactersPerLine) {
        setNotice(`每句最多 ${charactersPerLine} 字，超出部分未写入。`);
      } else {
        setNotice(null);
      }
      onChange(sanitized);
    }

    function handleChange(event: ChangeEvent<HTMLInputElement>): void {
      if (compositionDraft !== null) {
        setCompositionDraft(event.currentTarget.value);
        return;
      }

      if (skipNextChange.current) {
        skipNextChange.current = false;
        return;
      }

      commit(event.currentTarget.value);
    }

    function handleCompositionStart(event: CompositionEvent<HTMLInputElement>): void {
      setCompositionDraft(event.currentTarget.value);
    }

    function handleCompositionEnd(event: CompositionEvent<HTMLInputElement>): void {
      setCompositionDraft(null);
      skipNextChange.current = true;
      commit(event.currentTarget.value);
      queueMicrotask(() => {
        skipNextChange.current = false;
      });
    }

    function handlePaste(event: ClipboardEvent<HTMLInputElement>): void {
      const pasted = event.clipboardData.getData("text/plain");
      if (!pasted.includes("\n") && !pasted.includes("\r")) {
        return;
      }

      event.preventDefault();
      onPasteLines(index, splitPastedLines(pasted));
    }

    function reportSelection(
      event: SyntheticEvent<HTMLInputElement>
    ): void {
      const input = event.currentTarget;
      onSelectionChange(index, {
        start: input.selectionStart ?? 0,
        end: input.selectionEnd ?? 0
      });
    }

    return (
      <div className="poem-line">
        <span className="line-number" aria-hidden="true">
          {String(index + 1).padStart(2, "0")}
        </span>
        <div className="line-input-stack">
          <input
            ref={forwardedRef}
            aria-label={`第 ${index + 1} 句，${lineLabel}`}
            className="line-input"
            onChange={handleChange}
            onCompositionEnd={handleCompositionEnd}
            onCompositionStart={handleCompositionStart}
            onFocus={reportSelection}
            onKeyDown={(event) => onKeyDown(index, event)}
            onPaste={handlePaste}
            onSelect={reportSelection}
            spellCheck={false}
            value={displayValue}
          />
          <div
            className="character-slots"
            aria-hidden="true"
            style={{ "--slot-count": charactersPerLine } as CSSProperties}
          >
            {Array.from({ length: charactersPerLine }, (_, slotIndex) => (
              <span className="character-slot" data-testid="character-slot" key={slotIndex}>
                {characters[slotIndex] ?? "·"}
              </span>
            ))}
          </div>
          {notice ? (
            <p className="line-notice" role="status">
              {notice}
            </p>
          ) : null}
        </div>
      </div>
    );
  }
);
