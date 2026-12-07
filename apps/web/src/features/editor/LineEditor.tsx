import {
  forwardRef,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type ClipboardEvent,
  type CompositionEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type SyntheticEvent
} from "react";

import type { MeterCharacter, MeterIssue, PoemLine, TextRange } from "@zhuoju/poetry-core";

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
  onCharacterSelect: (
    index: number,
    charIndex: number,
    options: { extend: boolean }
  ) => void;
  onQuickLock: (index: number, range: TextRange) => void;
  meterCharacters?: MeterCharacter[] | undefined;
  meterIssues?: MeterIssue[] | undefined;
  onWorkshop?: ((lineIndex: number) => void) | undefined;
  showCharacterTools?: boolean;
  structureRole?: string | undefined;
  selection?: TextRange | undefined;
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
      onSelectionChange,
      onCharacterSelect,
      onQuickLock,
      structureRole,
      onWorkshop,
      showCharacterTools = true,
      meterCharacters,
      meterIssues = [],
      selection
    },
    forwardedRef
  ) {
    const [compositionDraft, setCompositionDraft] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const skipNextChange = useRef(false);
    const dragAnchor = useRef<number | null>(null);
    const dragged = useRef(false);
    const pendingPointerShift = useRef(false);
    const suppressFocusSelection = useRef(false);
    const characterButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);
    const [activeCharacterIndex, setActiveCharacterIndex] = useState(0);
    const displayValue = compositionDraft ?? line.text;
    const characters = Array.from(displayValue);
    const lineLabel = charactersPerLine === 5 ? "五言" : "七言";
    const selectionStart = selection?.start;
    const selectionEnd = selection?.end;

    useEffect(() => {
      function finishDragging(): void {
        dragAnchor.current = null;
        suppressFocusSelection.current = false;
        queueMicrotask(() => {
          dragged.current = false;
        });
      }

      window.addEventListener("pointerup", finishDragging);
      return () => {
        window.removeEventListener("pointerup", finishDragging);
      };
    }, []);

    useEffect(() => {
      if (
        selectionStart !== undefined &&
        selectionEnd !== undefined &&
        selectionEnd > selectionStart
      ) {
        setActiveCharacterIndex(selectionStart);
      }
    }, [selectionEnd, selectionStart]);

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

    function handleCharacterPointerDown(
      slotIndex: number,
      event: PointerEvent<HTMLButtonElement>
    ): void {
      if (event.button !== 0 || !characters[slotIndex]) {
        return;
      }
      suppressFocusSelection.current = true;
      pendingPointerShift.current = event.shiftKey;
      dragAnchor.current = slotIndex;
      dragged.current = false;
      onCharacterSelect(index, slotIndex, { extend: event.shiftKey });
    }

    function handleCharacterPointerEnter(
      slotIndex: number,
      event: PointerEvent<HTMLButtonElement>
    ): void {
      if (
        dragAnchor.current === null ||
        (event.buttons & 1) !== 1 ||
        !characters[slotIndex]
      ) {
        return;
      }
      if (slotIndex !== dragAnchor.current) {
        dragged.current = true;
      }
      onCharacterSelect(index, slotIndex, { extend: true });
    }

    function handleCharacterClick(
      slotIndex: number,
      event: MouseEvent<HTMLButtonElement>
    ): void {
      const extend = event.shiftKey || pendingPointerShift.current;
      pendingPointerShift.current = false;
      suppressFocusSelection.current = false;
      if (dragged.current) {
        event.preventDefault();
        return;
      }
      if (!characters[slotIndex]) {
        return;
      }
      onCharacterSelect(index, slotIndex, { extend });
    }

    function focusCharacter(slotIndex: number, extend: boolean): void {
      if (!characters[slotIndex]) {
        return;
      }
      setActiveCharacterIndex(slotIndex);
      suppressFocusSelection.current = true;
      characterButtonRefs.current[slotIndex]?.focus();
      suppressFocusSelection.current = false;
      onCharacterSelect(index, slotIndex, { extend });
    }

    function handleCharacterKeyDown(
      slotIndex: number,
      event: KeyboardEvent<HTMLButtonElement>
    ): void {
      if (
        event.key === "ArrowLeft" ||
        event.key === "ArrowRight" ||
        event.key === "Home" ||
        event.key === "End"
      ) {
        event.preventDefault();
        const direction = event.key === "ArrowLeft" ? -1 : 1;
        let target =
          event.key === "Home"
            ? 0
            : event.key === "End"
              ? characters.length - 1
              : slotIndex + direction;
        while (
          target >= 0 &&
          target < characters.length &&
          !characters[target]
        ) {
          target += direction;
        }
        if (target >= 0 && target < characters.length) {
          focusCharacter(target, event.shiftKey);
        }
        return;
      }

      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        const range =
          selection && selection.end > selection.start
            ? selection
            : { start: slotIndex, end: slotIndex + 1 };
        onQuickLock(index, range);
      }
    }

    function isSelected(slotIndex: number): boolean {
      return Boolean(
        selection &&
          selection.end > selection.start &&
          slotIndex >= selection.start &&
          slotIndex < selection.end
      );
    }

    function isLocked(slotIndex: number): boolean {
      return line.locks.some(
        (lock) => slotIndex >= lock.start && slotIndex < lock.end
      );
    }

    return (
      <div className="poem-line">
        <span className="line-number">
          <span aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
          {structureRole ? <small>{structureRole}</small> : null}
          {onWorkshop && (
            <button type="button" className="line-workshop-action" aria-label={`推敲第 ${index + 1} 句`}
              onClick={() => onWorkshop(index)}>推敲</button>
          )}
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
            aria-label={`第 ${index + 1} 句字位选择；方向键切换，Shift 加方向键扩展，回车或空格锁定`}
            className="character-slots"
            hidden={!showCharacterTools || characters.length === 0}
            role="group"
            style={{ "--slot-count": charactersPerLine } as CSSProperties}
          >
            {Array.from({ length: charactersPerLine }, (_, slotIndex) => (
              <button
                title={meterIssues.find(issue => issue.charIndex === slotIndex)?.message ??
                  ({ ping: "平声", ze: "仄声", uncertain: "读音待确认", free: "平仄均可" }[meterCharacters?.[slotIndex]?.tone ?? "free"])}
                aria-keyshortcuts="ArrowLeft ArrowRight Home End Enter Space"
                aria-label={
                  characters[slotIndex]
                    ? `第 ${index + 1} 句第 ${slotIndex + 1} 字“${characters[slotIndex]}”${isLocked(slotIndex) ? "，已锁定" : ""}`
                    : `第 ${index + 1} 句第 ${slotIndex + 1} 字，空白字位`
                }
                aria-pressed={isSelected(slotIndex)}
                className={[
                  "character-slot",
                  meterIssues.some(issue => issue.charIndex === slotIndex) ? "has-meter-note" : "",
                  isSelected(slotIndex) ? "is-selected" : "",
                  isLocked(slotIndex) ? "is-locked" : ""
                ]
                  .filter(Boolean)
                  .join(" ")}
                data-testid="character-slot"
                disabled={!characters[slotIndex]}
                key={slotIndex}
                onClick={(event) => handleCharacterClick(slotIndex, event)}
                onFocus={() => {
                  setActiveCharacterIndex(slotIndex);
                  if (!suppressFocusSelection.current) {
                    onCharacterSelect(index, slotIndex, { extend: false });
                  }
                }}
                onKeyDown={(event) => handleCharacterKeyDown(slotIndex, event)}
                onPointerDown={(event) =>
                  handleCharacterPointerDown(slotIndex, event)
                }
                onPointerEnter={(event) =>
                  handleCharacterPointerEnter(slotIndex, event)
                }
                ref={(element) => {
                  characterButtonRefs.current[slotIndex] = element;
                }}
                tabIndex={
                  characters[slotIndex] &&
                  slotIndex === activeCharacterIndex
                    ? 0
                    : -1
                }
                type="button"
              >
                {characters[slotIndex] ?? "·"}
              </button>
            ))}
          </div>
          {showCharacterTools && selection && characters.length === charactersPerLine && (
            <details className="line-meter-detail">
              <summary>{meterIssues.length ? `本句音律提示 · ${meterIssues.length}` : "本句暂无格律提示"}</summary>
              {meterIssues.length > 0 && <ul>{meterIssues.map((issue, i) => <li key={i}>{issue.message}</li>)}</ul>}
            </details>
          )}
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
