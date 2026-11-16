import { useRef, useState } from "react";

import type { PoemProject } from "@zhuoju/poetry-core";

import { exportPng } from "./exportPng.js";
import { PoemCard } from "./PoemCard.js";

interface ExportDialogProps {
  project: PoemProject;
}

export function ExportDialog({ project }: ExportDialogProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [signature, setSignature] = useState("");
  const [state, setState] = useState<string | null>(null);

  async function download(): Promise<void> {
    if (!cardRef.current) {
      return;
    }
    setState("正在生成 PNG…");
    try {
      await exportPng(
        cardRef.current,
        `${project.title || "琢句诗笺"}.png`
      );
      setState("PNG 诗笺已生成。");
    } catch {
      setState("PNG 生成失败，正文与来源资料没有被修改。");
    }
  }

  return (
    <>
      <button
        className="secondary-action button-reset"
        onClick={() => setOpen(true)}
        type="button"
      >
        PNG 诗笺
      </button>
      {open ? (
        <div className="dialog-backdrop" role="dialog" aria-modal="true" aria-label="PNG 诗笺">
          <div className="dialog-card export-dialog-card">
            <div className="export-preview">
              <PoemCard ref={cardRef} project={project} signature={signature} />
            </div>
            <label>
              匿名署名
              <input
                value={signature}
                onChange={(event) => setSignature(event.target.value)}
              />
            </label>
            <p>来源和 AI 参与声明会固定出现在诗笺中，不能关闭。</p>
            {state ? <p role="status">{state}</p> : null}
            <div className="composer-actions">
              <button
                className="primary-action button-reset"
                onClick={() => void download()}
                type="button"
              >
                下载 PNG
              </button>
              <button
                className="secondary-action button-reset"
                onClick={() => setOpen(false)}
                type="button"
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
