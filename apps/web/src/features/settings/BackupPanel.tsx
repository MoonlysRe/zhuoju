import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";

import type { PoemProject } from "@zhuoju/poetry-core";

import {
  ProjectImportError,
  cloneProjectWithNewIds,
  importProjectJson,
  toProjectJson,
  toText
} from "../export/exportProject.js";
import { useProjectRepository } from "../../lib/db/ProjectRepositoryContext.js";

interface PendingImport {
  project: PoemProject;
  fileName: string;
}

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
  const [pendingImport, setPendingImport] = useState<PendingImport | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async (): Promise<void> => {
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
  }, [repository]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function importFile(file: File): Promise<void> {
    try {
      const project = importProjectJson(await file.text());
      const existing = await repository.getProject(project.id);
      if (existing) {
        setPendingImport({
          project,
          fileName: file.name
        });
        setState(`“${project.title}”与本地草稿 ID 相同，请选择处理方式。`);
        return;
      }

      await repository.saveProject(project, null);
      await refresh();
      setState(`已导入“${project.title}”。`);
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

  async function saveAsCopy(): Promise<void> {
    if (!pendingImport) {
      return;
    }

    setBusy(true);
    try {
      const copy = cloneProjectWithNewIds(
        pendingImport.project,
        new Date().toISOString()
      );
      await repository.saveProject(copy, null);
      setPendingImport(null);
      await refresh();
      setState(`已将“${copy.title}”另存为副本。`);
    } catch {
      setState("另存副本失败，现有草稿没有改变。");
    } finally {
      setBusy(false);
    }
  }

  async function replaceAndKeepOldVersion(): Promise<void> {
    if (!pendingImport) {
      return;
    }

    setBusy(true);
    try {
      const current = await repository.getProject(pendingImport.project.id);
      if (current) {
        const backup = cloneProjectWithNewIds(
          current,
          new Date().toISOString()
        );
        backup.title = `${current.title}（导入前备份）`;
        await repository.saveProject(backup, null);
      }

      await repository.saveProject(pendingImport.project, current, true);
      const importedTitle = pendingImport.project.title;
      setPendingImport(null);
      await refresh();
      setState(`已替换“${importedTitle}”，旧版已另存。`);
    } catch {
      setState("替换失败，导入项目没有覆盖现有草稿。");
    } finally {
      setBusy(false);
    }
  }

  async function exportBackup(id: string): Promise<void> {
    try {
      const current = await repository.getProject(id);
      if (!current) throw new Error("草稿已移除。");
      download(toProjectJson(current), `${current.title || "琢句草稿"}.json`, "application/json;charset=utf-8");
    } catch {
      setState("读取最新草稿失败，请重试导出。");
    }
  }

  function cancelImport(): void {
    if (!pendingImport) {
      return;
    }
    const title = pendingImport.project.title;
    setPendingImport(null);
    setState(`已取消导入“${title}”，现有草稿没有改变。`);
  }

  return (
    <section className="backup-panel" aria-labelledby="backup-title">
      <h2 id="backup-title">备份与恢复</h2>
      <p>
        打开、改名和删除草稿请前往
        <Link className="text-action" to="/drafts">草稿库</Link>
        ；这里只负责导入与导出。
      </p>
      <p>清理浏览器数据前请先导出。文本不包含内部 ID；JSON 保留锁定、来源、快照和 AI 采用记录。</p>
      <p role="status">{state}</p>

      <label className="secondary-action button-reset file-action">
        导入项目 JSON
        <input
          accept="application/json,.json"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.currentTarget.value = "";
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
                onClick={() => void exportBackup(project.id)}
                type="button"
              >
                导出 JSON
              </button>
            </div>
          </li>
        ))}
      </ul>

      {pendingImport ? (
        <div className="dialog-backdrop">
          <section
            aria-labelledby="import-conflict-title"
            aria-modal="true"
            className="dialog-card"
            role="dialog"
          >
            <h2 id="import-conflict-title">导入项目与现有草稿冲突</h2>
            <p>
              文件“{pendingImport.fileName}”的项目 ID
              已存在。当前草稿尚未改变。
            </p>
            <p>
              可另存为副本，或先保留现有版本再替换。替换前会自动创建带“导入前备份”标题的旧版。
            </p>
            <div className="composer-actions">
              <button
                className="primary-action button-reset"
                disabled={busy}
                onClick={() => void saveAsCopy()}
                type="button"
              >
                另存为副本
              </button>
              <button
                className="danger-action button-reset"
                disabled={busy}
                onClick={() => void replaceAndKeepOldVersion()}
                type="button"
              >
                替换并保留旧版
              </button>
              <button
                autoFocus
                className="secondary-action button-reset"
                disabled={busy}
                onClick={cancelImport}
                type="button"
              >
                取消
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </section>
  );
}
