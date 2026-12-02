import { useRef, useState } from "react";
import type { PoemProject } from "@zhuoju/poetry-core";
import type { ProjectRepositoryPort } from "../../lib/db/ProjectRepositoryContext.js";
import { cloneProjectWithNewIds } from "../export/importProjectJson.js";

interface Props {
  project: PoemProject;
  repository: ProjectRepositoryPort;
  onOpenCopy: (id: string) => void;
}

export function SaveConflictPanel({ project, repository, onOpenCopy }: Props) {
  const [stored, setStored] = useState<PoemProject | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const latest = useRef(project);
  latest.current = project;

  async function compare() {
    try {
      setStored(await repository.getProject(project.id));
      setNotice("");
    } catch {
      setNotice("暂时无法读取已保存的版本。请重试。");
    }
  }

  async function saveCopy() {
    setBusy(true);
    try {
      const alternatives = await repository.listAlternatives?.(project.id) ?? project.alternatives;
      const copy = cloneProjectWithNewIds({ ...project, alternatives }, new Date().toISOString());
      copy.title = `${project.title || "未命名诗稿"}（冲突副本）`;
      await repository.saveProject(copy, null);
      if (latest.current === project) onOpenCopy(copy.id);
      else setNotice("副本已存入草稿库。你在保存期间又有修改，可再次保存。");
    } catch {
      setNotice("副本保存失败。本窗口的修改仍可继续查看和另存。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="save-conflict" aria-label="处理草稿版本冲突">
      <button className="secondary-action" type="button" onClick={() => void compare()}>查看两个版本</button>
      <button className="primary-action" type="button" disabled={busy} onClick={() => void saveCopy()}>
        将我的修改另存为副本
      </button>
      {stored !== undefined && (
        <div className="version-comparison">
          {[{ label: "已保存的版本", draft: stored }, { label: "本窗口的版本", draft: project }].map(({ label, draft }) => (
            <section key={label} aria-label={label}>
              <h3>{label}</h3>
              {draft ? <><strong>{draft.title}</strong>{draft.lines.map((line) =>
                <p key={line.id}>{line.text || "（空句）"}</p>)}</> : <p>当前草稿库中已无此稿。</p>}
            </section>
          ))}
        </div>
      )}
      {notice && <p role="status">{notice}</p>}
    </section>
  );
}
