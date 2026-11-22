import { useRef, useState } from "react";

import type { PoemProject } from "@zhuoju/poetry-core";

import { exportPng } from "./exportPng.js";
import { toProjectJson, toText } from "./exportProject.js";
import { PoemCard } from "./PoemCard.js";

interface ExportDialogProps {
  project: PoemProject;
}

export function ExportDialog({ project }: ExportDialogProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [signature, setSignature] = useState("");
  const [state, setState] = useState<string | null>(null);
  const fileBaseName = project.title || "琢句草稿";

  function downloadText(content: string, filename: string, type: string): void {
    const objectUrl = URL.createObjectURL(new Blob([content], { type }));
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(objectUrl);
  }

  function downloadProjectText(): void {
    try {
      downloadText(
        toText(project),
        `${fileBaseName}.txt`,
        "text/plain;charset=utf-8"
      );
      setState("文本已导出。");
    } catch {
      setState("文本导出失败，当前作品没有被修改。");
    }
  }

  function downloadProjectJson(): void {
    try {
      downloadText(
        toProjectJson(project),
        `${fileBaseName}.json`,
        "application/json;charset=utf-8"
      );
      setState("完整 JSON 已导出。");
    } catch {
      setState("JSON 导出失败，当前作品没有被修改。");
    }
  }

  async function downloadPng(): Promise<void> {
    if (!cardRef.current) {
      return;
    }
    setState("正在生成 PNG…");
    try {
      await exportPng(
        cardRef.current,
        `${fileBaseName}.png`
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
        导出作品
      </button>
      {open ? (
        <div
          className="dialog-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="导出作品"
        >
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
            <p>
              文本适合阅读；完整 JSON
              保留锁定、来源、快照和 AI 采用记录；PNG 诗笺会固定包含来源与
              AI 参与声明。
            </p>
            {state ? <p role="status">{state}</p> : null}
            <div className="composer-actions">
              <button
                className="secondary-action button-reset"
                onClick={downloadProjectText}
                type="button"
              >
                导出文本
              </button>
              <button
                className="secondary-action button-reset"
                onClick={downloadProjectJson}
                type="button"
              >
                导出完整 JSON
              </button>
              <button
                className="primary-action button-reset"
                onClick={() => void downloadPng()}
                type="button"
              >
                生成 PNG 诗笺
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
