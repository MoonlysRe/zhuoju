import { useRef, useState } from "react";

import type { LineAlternative, PoemProject } from "@zhuoju/poetry-core";

import { studioArtworks, type StudioArtwork } from "../../assets/artworks";
import { exportPng } from "./exportPng.js";
import { toProjectJson, toText } from "./exportProject.js";
import { PoemCard } from "./PoemCard.js";

interface ExportDialogProps {
  project: PoemProject;
  loadAlternatives?: () => Promise<LineAlternative[]>;
}

export function ExportDialog({ project, loadAlternatives }: ExportDialogProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [signature, setSignature] = useState("");
  const [state, setState] = useState<string | null>(null);
  const [artwork, setArtwork] = useState<StudioArtwork>();
  const [exporting, setExporting] = useState(false);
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

  async function downloadProjectJson(): Promise<void> {
    try {
      downloadText(
        toProjectJson(loadAlternatives ? { ...project, alternatives: await loadAlternatives() } : project),
        `${fileBaseName}.json`,
        "application/json;charset=utf-8"
      );
      setState("完整 JSON 已导出。");
    } catch {
      setState("JSON 导出失败，当前作品没有被修改。");
    }
  }

  async function downloadPng(): Promise<void> {
    const card = cardRef.current;
    if (!card || exporting) {
      return;
    }
    setExporting(true);
    setState("正在生成 PNG…");
    try {
      await card.querySelector("img")?.decode();
      await exportPng(card, `${fileBaseName}.png`);
      setState("PNG 诗笺已生成。");
    } catch {
      setState("PNG 生成失败，正文与来源资料没有被修改。");
    } finally {
      setExporting(false);
    }
  }

  return (
    <>
      <button
        className="secondary-action button-reset"
        onClick={() => {
          setArtwork(undefined);
          setState(null);
          setOpen(true);
        }}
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
              <PoemCard ref={cardRef} project={project} signature={signature} artwork={artwork} />
            </div>
            <details className="export-photo-picker">
              <summary>配图</summary>
              <div className="export-photo-options" aria-label="诗笺古画">
                <button type="button" className="export-photo-option"
                  aria-pressed={artwork === undefined} disabled={exporting}
                  onClick={() => setArtwork(undefined)}>纯排版</button>
                {studioArtworks.map((item) => (
                  <button type="button" className="export-photo-option" key={item.id}
                    aria-pressed={item.id === artwork?.id} disabled={exporting}
                    onClick={() => setArtwork(item)}>
                    <img alt="" src={item.thumbnail} loading="lazy" />
                    {item.title}
                  </button>
                ))}
              </div>
            </details>
            <label>
              匿名署名
              <input
                value={signature}
                disabled={exporting}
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
                disabled={exporting}
                onClick={() => void downloadPng()}
                type="button"
              >
                生成 PNG 诗笺
              </button>
              <button
                className="secondary-action button-reset"
                disabled={exporting}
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
