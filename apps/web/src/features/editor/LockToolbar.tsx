import type {
  LockLevel,
  LockTarget,
  PoemLine,
  TextRange
} from "@zhuoju/poetry-core";

interface LockToolbarProps {
  line: PoemLine;
  lineIndex: number;
  selection: TextRange;
  onApply: (level: LockLevel, range: TextRange) => void;
  onClearSelection?: (() => void) | undefined;
  onRemoveLock?: ((lock: LockTarget) => void) | undefined;
}

const levelLabels: Record<LockLevel, string> = {
  character: "字",
  word: "短语",
  line: "整句",
  couplet: "整联"
};

export function LockToolbar({
  line,
  lineIndex,
  selection,
  onApply,
  onClearSelection,
  onRemoveLock
}: LockToolbarProps) {
  const hasSelection = selection.end > selection.start;
  const selectedLength = Math.max(0, selection.end - selection.start);
  const selectedText = Array.from(line.text)
    .slice(selection.start, selection.end)
    .join("");
  const lineRange = { start: 0, end: line.text.length };

  function apply(level: LockLevel, range: TextRange): void {
    onApply(level, range);
  }

  return (
    <div className="lock-toolbar" aria-label="锁定工具栏">
      <div className="lock-selection-row">
        <span className="lock-toolbar-label" aria-live="polite">
          {hasSelection
            ? `已选“${selectedText}” · 第 ${selection.start + 1}–${selection.end} 字`
            : "点选字位，或用鼠标/键盘选中范围"}
        </span>
        {hasSelection && onClearSelection ? (
          <button
            className="lock-clear-action"
            onClick={onClearSelection}
            type="button"
          >
            清除选择
          </button>
        ) : null}
      </div>
      <div className="lock-actions">
        {!hasSelection ? (
          <>
            <button disabled type="button">
              锁定此字
            </button>
            <button disabled type="button">
              锁定短语
            </button>
          </>
        ) : selectedLength === 1 ? (
          <button onClick={() => apply("character", selection)} type="button">
            锁定此字
          </button>
        ) : (
          <button onClick={() => apply("word", selection)} type="button">
            锁定短语
          </button>
        )}
        <button
          disabled={line.text.length === 0}
          onClick={() => apply("line", lineRange)}
          type="button"
        >
          锁定整句
        </button>
        <button
          disabled={line.text.length === 0}
          onClick={() => apply("couplet", lineRange)}
          type="button"
        >
          锁定整联
        </button>
      </div>
      {line.locks.length > 0 ? (
        <>
          <div className="lock-range-list" aria-label="已锁定范围">
            {line.locks.map((lock, index) => {
              const lockText = Array.from(line.text)
                .slice(lock.start, lock.end)
                .join("");
              return (
                <button
                  aria-label={`解除第 ${lineIndex + 1} 句第 ${lock.start + 1}–${lock.end} 字的锁定`}
                  className="lock-range-chip"
                  key={`${lock.start}-${lock.end}-${lock.level}-${index}`}
                  onClick={() => onRemoveLock?.(lock)}
                  type="button"
                >
                  <span>
                    {lock.start + 1}–{lock.end} 字“{lockText}” ·{" "}
                    {levelLabels[lock.level]}
                  </span>
                  <span aria-hidden="true">解除</span>
                </button>
              );
            })}
          </div>
          <p className="lock-guidance">
            锁定只限制 AI 和建议，手动解除后仍可继续编辑。
          </p>
        </>
      ) : null}
    </div>
  );
}
