import { useEffect, useState } from "react";

import type { PoemProject } from "@zhuoju/poetry-core";

import {
  ProjectImportError,
  importProjectJson,
  toProjectJson,
  toText
} from "../export/exportProject.js";
import { useProjectRepository } from "../../lib/db/ProjectRepositoryContext.js";

function download(content: string, filename: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function BackupPanel() {
  const repository = useProjectRepository();
  const [projects, setProjects] = useState<PoemProject[]>([]);
  const [state, setState] = useState("正在读取本地草稿…");

  async function refresh(): Promise<void> {
    try {
      const summaries = await repository.listProjects();
      const loaded = (
        await Promise.all(summaries.map((summary) => repository.getProject(summary.id)))
      ).filter((project): project is PoemProject => project !== null);
      setProjects(loaded);
      setState(loaded.length > 0 ? `共 ${loaded.length} 份本地草稿。` : "暂无本地草稿。");
    } catch {
      setState("无法读取本地草稿列表。");
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function importFile(file: File): Promise<void> {
    try {
      const project = importProjectJson(await file.text());
      await repository.saveProject(project);
      setState(`已导入“${project.title}”。`);
      await refresh();
    } catch (error) {
      if (error instanceof ProjectImportError) {
        setState(
          `导入失败：${error.issues
            .map((issue) => `${issue.path || "$"}: ${issue.message}`)
            .join("；")}`
        );
      } else {
        setState("导入失败，当前草稿没有被替换。");
      }
    }
  }

  return (
    <section className="backup-panel" aria-labelledby="backup-title">
      <h2 id="backup-title">备份与恢复</h2>
      <p>清理浏览器数据前请先导出。文本不包含内部 ID；JSON 保留锁定、来源、快照和 AI 采用记录。</p>
      <p role="status">{state}</p>

      <label className="secondary-action button-reset file-action">
        导入项目 JSON
        <input
          accept="application/json,.json"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) {
              void importFile(file);
            }
          }}
          type="file"
        />
      </label>

      <ul className="backup-list">
        {projects.map((project) => (
          <li key={project.id}>
            <span>{project.title}</span>
            <div>
              <button
                className="text-action"
                onClick={() =>
                  download(
                    toText(project),
                    `${project.title || "琢句草稿"}.txt`,
                    "text/plain;charset=utf-8"
                  )
                }
                type="button"
              >
                导出文本
              </button>
              <button
                className="text-action"
                onClick={() =>
                  download(
                    toProjectJson(project),
                    `${project.title || "琢句草稿"}.json`,
                    "application/json;charset=utf-8"
                  )
                }
                type="button"
              >
                导出 JSON
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
