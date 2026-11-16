import type { LockLevel, PoemLine, TextRange } from "@zhuoju/poetry-core";

interface LockToolbarProps {
  line: PoemLine;
  selection: TextRange;
  onApply: (level: LockLevel, range: TextRange) => void;
}

export function LockToolbar({ line, selection, onApply }: LockToolbarProps) {
  const hasSelection = selection.end > selection.start;
  const lineRange = { start: 0, end: line.text.length };

  function apply(level: LockLevel, range: TextRange): void {
    onApply(level, range);
  }

  return (
    <div className="lock-toolbar" aria-label="锁定工具栏">
      <span className="lock-toolbar-label">
        {hasSelection ? `已选 ${selection.start + 1}–${selection.end} 字` : "先在句中选中范围"}
      </span>
      <button
        disabled={selection.end - selection.start !== 1}
        onClick={() => apply("character", selection)}
        type="button"
      >
        锁定字
      </button>
      <button
        disabled={!hasSelection}
        onClick={() => apply("word", selection)}
        type="button"
      >
        锁定词
      </button>
      <button
        disabled={line.text.length === 0}
        onClick={() => apply("line", lineRange)}
        type="button"
      >
        锁定句
      </button>
      <button
        disabled={line.text.length === 0}
        onClick={() => apply("couplet", lineRange)}
        type="button"
      >
        锁定联
      </button>
    </div>
  );
}
