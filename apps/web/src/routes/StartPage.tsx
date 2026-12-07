import { useRef, useState, type CSSProperties } from "react";
import { Link, useNavigate, useOutletContext } from "react-router-dom";
import { createBlankProject } from "@zhuoju/poetry-core";
import type { AppShellContext } from "../app/AppShell";
import { ScrollFrame } from "../app/ScrollFrame";
import { createSeedContext } from "../features/brief/creationContext";
import { readStoredSkill } from "../features/brief/creationComposerModel";
import { openingModes, saveGuide, type GuideProgress, type OpeningMode } from "../features/editor/writingGuideState";
import { resolveMaterialDataVersion } from "../lib/data/materialPack";
import { useProjectRepository } from "../lib/db/ProjectRepositoryContext";

export function StartPage() {
  const { artwork } = useOutletContext<AppShellContext>();
  const repository = useProjectRepository();
  const navigate = useNavigate();
  const creating = useRef(false);
  const [selected, setSelected] = useState<OpeningMode | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function start(mode: OpeningMode): Promise<void> {
    if (creating.current) return;
    creating.current = true;
    setSelected(mode);
    setError(null);
    try {
      const now = new Date().toISOString();
      const project = createBlankProject({
        title: "未命名诗稿", form: "qijue", now,
        skillLevel: readStoredSkill() ?? "beginner",
        dataVersion: await resolveMaterialDataVersion(),
        creationContext: createSeedContext("", now)
      });
      await repository.saveProject(project, null);
      const guide: GuideProgress = { mode, step: 0, collapsed: false };
      saveGuide(project.id, guide);
      navigate(`/workspace/${project.id}`, { state: { guide } });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "无法新建诗稿，请重试。");
      creating.current = false;
      setSelected(null);
    }
  }

  return (
    <section className="start-sheet" aria-labelledby="start-title"
      style={{ "--start-artwork": `url("${artwork.small}")` } as CSSProperties}>
      <ScrollFrame />
      <header className="start-sheet-heading">
        <Link className="text-action" to="/">返回首页</Link>
        <h1 id="start-title">从哪里起笔？</h1>
      </header>
      <ul className="start-choices">
        {openingModes.map((mode) => (
          <li key={mode.id}>
            <button type="button" disabled={selected !== null} onClick={() => void start(mode.id)}>
              <strong>{mode.label}</strong>
              <span>{mode.detail}</span>
            </button>
          </li>
        ))}
      </ul>
      {selected && <p role="status">正在打开诗稿…</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
