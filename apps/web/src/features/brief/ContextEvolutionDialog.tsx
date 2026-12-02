import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent
} from "react";

import type { ContextUpdateTarget } from "@zhuoju/poetry-core";

import { ContextEvolutionLoadingStatus } from "./ContextEvolutionStatus.js";

const targetOptions: Array<{
  value: ContextUpdateTarget;
  label: string;
  description: string;
}> = [
  {
    value: "directions",
    label: "方向路线",
    description: "生成新的稳妥、创新、反向路线，保留当前已选路线。"
  },
  {
    value: "questions",
    label: "递进问题",
    description: "追加更深入的问题，不覆盖已有问题。"
  },
  {
    value: "skeleton",
    label: "写作骨架",
    description: "按当前已选方向重新生成结构。"
  }
];

export interface ContextEvolutionDialogProps {
  open: boolean;
  selectedDirectionId: string | null;
  loading: boolean;
  error?: string | null | undefined;
  onSubmit: (
    text: string,
    targets: ContextUpdateTarget[]
  ) => Promise<boolean>;
  onCancel?: (() => void) | undefined;
  onClose: () => void;
}

export function ContextEvolutionDialog({
  open,
  selectedDirectionId,
  loading,
  error,
  onSubmit,
  onCancel,
  onClose
}: ContextEvolutionDialogProps) {
  const titleId = useId();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const [text, setText] = useState("");
  const [targets, setTargets] = useState<ContextUpdateTarget[]>([]);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const returnFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    textareaRef.current?.focus();
    return () => returnFocus?.focus();
  }, [open]);

  if (!open) {
    return null;
  }

  function requestClose(): void {
    if (
      loading &&
      typeof window.confirm === "function" &&
      !window.confirm("将取消本轮上下文更新，是否继续？")
    ) {
      return;
    }
    if (loading) {
      onCancel?.();
    }
    onClose();
  }

  function toggleTarget(target: ContextUpdateTarget): void {
    if (target === "skeleton" && !selectedDirectionId) {
      return;
    }
    setTargets((current) =>
      current.includes(target)
        ? current.filter((item) => item !== target)
        : [...current, target]
    );
  }

  async function submit(): Promise<void> {
    const trimmed = text.trim();
    if (!trimmed) {
      setLocalError("请先写下这次补充理解。");
      return;
    }
    setLocalError(null);
    const saved = await onSubmit(trimmed, targets);
    if (saved) {
      setText("");
      setTargets([]);
      onClose();
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.key === "Escape") {
      event.preventDefault();
      requestClose();
      return;
    }
    if (event.key !== "Tab") {
      return;
    }
    const focusable = Array.from(
      dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]),textarea:not([disabled]),input:not([disabled])'
      ) ?? []
    );
    if (focusable.length === 0) {
      return;
    }
    const first = focusable[0]!;
    const last = focusable.at(-1)!;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <div className="context-dialog-backdrop">
      <div
        aria-labelledby={titleId}
        aria-modal="true"
        className="context-dialog"
        onKeyDown={handleKeyDown}
        ref={dialogRef}
        role="dialog"
      >
        <div className="context-dialog-heading">
          <div>
            <p className="context-kicker">持续修正创作上下文</p>
            <h3 id={titleId}>补充理解并更新</h3>
          </div>
          <button
            aria-label="关闭补充理解"
            className="secondary-action button-reset"
            onClick={requestClose}
            type="button"
          >
            关闭
          </button>
        </div>

        <label className="context-dialog-field">
          <span>这次想补充或修正什么？</span>
          <textarea
            disabled={loading}
            maxLength={4000}
            onChange={(event) => setText(event.target.value)}
            placeholder="例如：后来觉得等待的不是某个人，而是时间本身；末句应落在动作，不要直接解释。"
            ref={textareaRef}
            rows={6}
            value={text}
          />
        </label>

        <fieldset className="context-dialog-targets" disabled={loading}>
          <legend>这次要更新哪些内容？</legend>
          {targetOptions.map((option) => {
            const disabled =
              option.value === "skeleton" && !selectedDirectionId;
            return (
              <label
                className={`context-dialog-target${disabled ? " is-disabled" : ""}`}
                key={option.value}
              >
                <input
                  checked={targets.includes(option.value)}
                  disabled={disabled}
                  onChange={() => toggleTarget(option.value)}
                  type="checkbox"
                />
                <span>
                  <strong>{option.label}</strong>
                  <small>
                    {disabled
                      ? "请先选择创作方向"
                      : option.description}
                  </small>
                </span>
              </label>
            );
          })}
        </fieldset>

        <p className="context-dialog-hint">
          不勾选任何目标时，只保存这条理解，不调用 AI。
        </p>
        {localError ? <p role="alert">{localError}</p> : null}
        {error ? <p role="alert">{error}</p> : null}
        {loading ? <ContextEvolutionLoadingStatus /> : null}
        <div className="context-dialog-actions">
          <button
            className="primary-action button-reset"
            disabled={loading}
            onClick={() => void submit()}
            type="button"
          >
            {loading
              ? "正在更新上下文…"
              : targets.length > 0
                ? "保存并更新所选内容"
                : "仅保存理解"}
          </button>
          <button
            className="secondary-action button-reset"
            onClick={requestClose}
            type="button"
          >
            {loading ? "取消本轮更新" : "取消"}
          </button>
        </div>
      </div>
    </div>
  );
}
