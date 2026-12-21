import type { ReactNode } from "react";

export type CheckMode = "line" | "poem" | "imagery";

export const CHECK_MODE_LABELS: Record<CheckMode, string> = {
  line: "当前句查重",
  poem: "全篇查重",
  imagery: "意象相近"
};

export const CHECK_MODE_NOTES: Record<CheckMode, string> = {
  line: "只比聚焦的这一句",
  poem: "逐句检查全篇",
  imagery: "词表召回，只读参考"
};

const CHECK_MODE_DESCRIPTIONS: Record<CheckMode, string> = {
  line: "只比较当前聚焦句的字面重合。命中后可逐条保留原创、标为明示集句或化用。",
  poem: "逐句比较全篇非空句的字面重合，结果按句分组；正文变化会让对应结果过期。",
  imagery: "按人工意象词表找写同类意象的句子。结果只读参考，不是文献命中，不能标为集句或化用。"
};

const CHECK_MODES: CheckMode[] = ["line", "poem", "imagery"];

interface CheckModuleProps {
  busy: boolean;
  message: string | null;
  mode: CheckMode;
  onChoose: (mode: CheckMode) => void;
  children?: ReactNode;
}

/**
 * One home for the three ways to look at earlier poetry: literal similarity for
 * the current line, literal similarity for the whole poem, and imagery recall.
 * The mode buttons are actions: choosing one picks the active mode and starts
 * that check; the result panels below stay read-only until the user acts.
 */
export function CheckModule({
  busy,
  message,
  mode,
  onChoose,
  children
}: CheckModuleProps) {
  return (
    <section aria-labelledby="check-module-title" className="check-module">
      <div className="check-module-heading">
        <h2 id="check-module-title">查重与意象</h2>
        <p>
          三项检查共用一个入口：先看字面重复，再看意象是否相近。点选即开始，正文不会自动变化。
        </p>
      </div>
      <div
        aria-label="选择检查方式"
        className="check-module-options"
        role="group"
      >
        {CHECK_MODES.map((value) => (
          <button
            aria-busy={busy && mode === value}
            aria-pressed={mode === value}
            className="check-module-option"
            disabled={busy}
            id={`check-module-option-${value}`}
            key={value}
            onClick={() => onChoose(value)}
            type="button"
          >
            <span className="check-module-option-label">
              {CHECK_MODE_LABELS[value]}
            </span>
            <small className="check-module-option-note">
              {CHECK_MODE_NOTES[value]}
            </small>
          </button>
        ))}
      </div>
      <div className="check-module-panel">
        <p className="check-module-description">
          {CHECK_MODE_DESCRIPTIONS[mode]}
        </p>
        {message ? <p role="status">{message}</p> : null}
        {children}
      </div>
    </section>
  );
}
