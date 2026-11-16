import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";

import type { CreationBrief, PoemProject } from "@zhuoju/poetry-core";

import { BriefEditor } from "../features/brief/BriefEditor";
import { PoemGrid, type LineTextChange } from "../features/editor/PoemGrid";
import { useProjectRepository } from "../lib/db/ProjectRepositoryContext";

export function WorkspacePage() {
  const { id = "" } = useParams();
  const repository = useProjectRepository();
  const [project, setProject] = useState<PoemProject | null>(null);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "missing" | "error">(
    "loading"
  );
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoadState("loading");

    repository
      .getProject(id)
      .then((loaded) => {
        if (!active) {
          return;
        }
        setProject(loaded);
        setLoadState(loaded ? "ready" : "missing");
      })
      .catch(() => {
        if (active) {
          setLoadState("error");
        }
      });

    return () => {
      active = false;
    };
  }, [id, repository]);

  function updateBrief(brief: CreationBrief): void {
    if (!project) {
      return;
    }
    setProject({
      ...project,
      brief
    });
    setSaveMessage(null);
  }

  async function saveBrief(): Promise<void> {
    if (!project) {
      return;
    }

    try {
      const updated = {
        ...project,
        updatedAt: new Date().toISOString()
      };
      await repository.saveProject(updated);
      setProject(updated);
      setSaveMessage("简报已保存到本地。");
    } catch {
      setSaveMessage("简报保存失败，当前内容仍保留在页面中。");
    }
  }

  function updateLines(changes: LineTextChange[]): void {
    setProject((current) => {
      if (!current) {
        return current;
      }

      const changesById = new Map(changes.map((change) => [change.lineId, change.text]));
      return {
        ...current,
        lines: current.lines.map((line) => {
          const text = changesById.get(line.id);
          return text === undefined ? line : { ...line, text };
        }),
        updatedAt: new Date().toISOString()
      };
    });
    setSaveMessage(null);
  }

  return (
    <section className="page-stack" aria-labelledby="workspace-title">
      <p className="eyebrow">桌面创作工作台</p>
      <h1 id="workspace-title">创作工作台</h1>
      <p>项目 ID：{id}</p>

      {loadState === "loading" ? <p role="status">正在读取本地草稿…</p> : null}
      {loadState === "missing" ? <p role="alert">本地没有找到这份草稿。</p> : null}
      {loadState === "error" ? (
        <p role="alert">草稿读取失败。当前存储没有被清空，请稍后重试。</p>
      ) : null}

      {project ? (
        <div className="workspace-layout">
          <aside className="brief-panel" aria-label="创作简报">
            <h2>创作简报</h2>
            <BriefEditor
              brief={project.brief}
              form={project.form?.type ?? null}
              onChange={updateBrief}
            />
            <div className="composer-actions">
              <button
                className="secondary-action button-reset"
                onClick={() => void saveBrief()}
                type="button"
              >
                保存简报
              </button>
            </div>
            {saveMessage ? <p role="status">{saveMessage}</p> : null}
          </aside>

          {project.form ? (
            <PoemGrid project={project} onLinesChange={updateLines} />
          ) : (
            <div className="editor-placeholder" aria-label="诗句编辑区">
              <h2>尚未选择诗体</h2>
              <p>回到创作简报确认诗体后，即可进入按字位录入的诗句网格。</p>
            </div>
          )}
        </div>
      ) : (
        <div className="editor-placeholder" aria-label="诗句编辑区">
          <p>诗句网格将在草稿读取完成后显示。</p>
        </div>
      )}
    </section>
  );
}
