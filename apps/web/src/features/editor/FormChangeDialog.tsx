import { useState } from "react";

import type { ChangePreview } from "./formChange.js";

const formLabels = {
  wujue: "五言绝句",
  qijue: "七言绝句",
  wulv: "五言律诗",
  qilv: "七言律诗"
} as const;

const rhymeLabels = {
  pingshui: "平水韵",
  xinyun: "中华新韵",
  tongyun: "中华通韵"
} as const;

interface FormChangeDialogProps {
  preview: ChangePreview;
  onCancel: () => void;
  onConfirm: (confirmedConflictIds?: string[]) => void;
}

export function FormChangeDialog({
  preview,
  onCancel,
  onConfirm
}: FormChangeDialogProps) {
  const isFormChange = preview.kind === "form";
  const [confirmedConflicts, setConfirmedConflicts] = useState<string[]>([]);
  const allConflictsConfirmed =
    isFormChange ||
    preview.rhymeConflictLineIds.every((lineId) =>
      confirmedConflicts.includes(lineId)
    );

  return (
    <div
      className="dialog-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="change-dialog-title"
    >
      <div className="dialog-card">
        <h2 id="change-dialog-title">{isFormChange ? "确认改体" : "确认改韵"}</h2>

        {isFormChange ? (
          <>
            <p>
              目标诗体：{formLabels[preview.targetForm.type]}，保留{" "}
              {preview.keptLines.length} 句。
            </p>
            {preview.droppedLines.length > 0 ? (
              <>
                <p>将删除 {preview.droppedLines.length} 句不兼容内容：</p>
                <ul>
                  {preview.droppedLines.map((line) => (
                    <li key={line.lineId}>
                      <span>{line.text}</span>
                      <small>{line.reason}</small>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p>没有需要删除的非空诗句。</p>
            )}
          </>
        ) : (
          <>
            <p>目标韵书：{rhymeLabels[preview.targetForm.rhymeBook]}</p>
            <p>请逐项确认需要重新检查的韵脚：</p>
            <ul className="conflict-list">
              {preview.rhymeConflicts.map((conflict) => (
                <li key={conflict.lineId}>
                  <label>
                    <input
                      checked={confirmedConflicts.includes(conflict.lineId)}
                      onChange={(event) => {
                        setConfirmedConflicts((current) =>
                          event.target.checked
                            ? [...current, conflict.lineId]
                            : current.filter((lineId) => lineId !== conflict.lineId)
                        );
                      }}
                      type="checkbox"
                    />
                    {conflict.text}
                  </label>
                </li>
              ))}
            </ul>
          </>
        )}

        <div className="composer-actions">
          <button
            className="primary-action button-reset"
            disabled={!allConflictsConfirmed}
            onClick={() =>
              isFormChange ? onConfirm() : onConfirm(confirmedConflicts)
            }
            type="button"
          >
            {isFormChange ? "确认改体" : "确认改韵"}
          </button>
          <button
            className="secondary-action button-reset"
            onClick={onCancel}
            type="button"
          >
            取消
          </button>
        </div>
      </div>
    </div>
  );
}
