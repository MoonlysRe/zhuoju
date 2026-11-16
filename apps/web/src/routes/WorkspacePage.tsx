import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";

import {
  updateLineText,
  checkPoem,
  initializeMeterRhymeBooks,
  markAdaptation,
  markExactQuote,
  type CreationBrief,
  type EvidenceItem,
  type Form,
  type PoemProject,
  type RhymeBook
} from "@zhuoju/poetry-core";

import { BriefEditor } from "../features/brief/BriefEditor";
import {
  PoemGrid,
  type LineLockChange,
  type LineTextChange
} from "../features/editor/PoemGrid";
import { WorkspaceLayout } from "../features/editor/WorkspaceLayout";
import { FormChangeDialog } from "../features/editor/FormChangeDialog";
import {
  SimilarityDialog,
  type SimilarityMatch
} from "../features/editor/SimilarityDialog";
import {
  WorkspaceAiPanel,
  type AiAdoptionRequest
} from "../features/ai/WorkspaceAiPanel";
import { adoptAiText } from "../features/ai/aiController";
import {
  applyFormChange,
  applyRhymeChange,
  changeForm,
  previewRhymeChange,
  type ChangePreview
} from "../features/editor/formChange";
import { MeterPanel } from "../features/meter/MeterPanel";
import { ExportDialog } from "../features/export/ExportDialog";
import { useProjectRepository } from "../lib/db/ProjectRepositoryContext";

export function WorkspacePage() {
  const { id = "" } = useParams();
  const repository = useProjectRepository();
  const [project, setProject] = useState<PoemProject | null>(null);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "missing" | "error">(
    "loading"
  );
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [formTarget, setFormTarget] = useState<Form>("qijue");
  const [rhymeTarget, setRhymeTarget] = useState<RhymeBook>("pingshui");
  const [changePreview, setChangePreview] = useState<ChangePreview | null>(null);
  const [selectedCharacter, setSelectedCharacter] = useState<{
    lineIndex: number;
    charIndex: number;
  } | null>(null);
  const [similarityMatches, setSimilarityMatches] = useState<SimilarityMatch[]>([]);
  const [similarityStatus, setSimilarityStatus] = useState<
    "idle" | "loading" | "ready" | "error"
  >("idle");
  const [similarityMessage, setSimilarityMessage] = useState<string | null>(null);
  const meterReport = useMemo(() => (project ? checkPoem(project) : null), [project]);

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

  useEffect(() => {
    if (project) {
      setFormTarget(project.form?.type ?? "qijue");
      setRhymeTarget(project.form?.rhymeBook ?? "pingshui");
    }
  }, [project?.id]);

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
    if (!project) {
      return;
    }

    try {
      const nextLines = [...project.lines];
      for (const change of changes) {
        const index = nextLines.findIndex((line) => line.id === change.lineId);
        const line = nextLines[index];
        if (index >= 0 && line) {
          nextLines[index] = updateLineText(line, change.text);
        }
      }
      setProject({
        ...project,
        lines: nextLines,
        updatedAt: new Date().toISOString()
      });
      setSaveMessage(null);
    } catch (error) {
      setSaveMessage(error instanceof Error ? error.message : "这句内容无法修改。");
    }
  }

  function updateLocks(changes: LineLockChange[]): void {
    if (!project) {
      return;
    }

    const locksById = new Map(changes.map((change) => [change.lineId, change.locks]));
    setProject({
      ...project,
      lines: project.lines.map((line) => {
        const locks = locksById.get(line.id);
        return locks ? { ...line, locks } : line;
      }),
      updatedAt: new Date().toISOString()
    });
    setSaveMessage(null);
  }

  function previewFormChange(): void {
    if (!project) {
      return;
    }
    setChangePreview(changeForm(project, formTarget));
  }

  async function previewRhymeBookChange(): Promise<void> {
    if (!project) {
      return;
    }
    if (rhymeTarget === "tongyun") {
      await initializeMeterRhymeBooks();
    }
    setChangePreview(previewRhymeChange(project, rhymeTarget));
  }

  async function confirmChange(confirmedConflictIds: string[] = []): Promise<void> {
    if (!project || !changePreview) {
      return;
    }

    try {
      const updated =
        changePreview.kind === "form"
          ? applyFormChange(project, changePreview, true)
          : applyRhymeChange(project, changePreview, confirmedConflictIds);
      setProject(updated);
      setChangePreview(null);
      await repository.saveProject(updated);
      setSaveMessage(
        changePreview.kind === "form" ? "诗体已切换并保存快照。" : "韵书已切换并保存快照。"
      );
    } catch (error) {
      setSaveMessage(error instanceof Error ? error.message : "这次转换没有完成。");
    }
  }

  async function adoptAi(request: AiAdoptionRequest): Promise<void> {
    if (!project) {
      return;
    }
    try {
      const result = adoptAiText(project, {
        lineIndex: request.lineIndex,
        text: request.text,
        mode: request.mode,
        provider: request.provider,
        model: request.model
      });
      setProject(result.project);
      await repository.saveProject(result.project);
      setSaveMessage(
        request.mode === "rewrite" ? "AI 后改写已采用。" : "AI 候选已采用。"
      );
    } catch (error) {
      setSaveMessage(error instanceof Error ? error.message : "AI 文本未能采用。");
    }
  }

  async function checkSimilarity(): Promise<void> {
    if (!project) {
      return;
    }

    const lineIndex =
      selectedCharacter?.lineIndex ??
      project.lines.findIndex((line) => line.text.trim().length > 0);
    const line = project.lines[lineIndex];
    if (!line?.text.trim()) {
      setSimilarityStatus("error");
      setSimilarityMessage("先写入一句诗，再检查相似古句。");
      return;
    }

    setSimilarityStatus("loading");
    setSimilarityMessage(null);
    try {
      const response = await fetch("/v1/similarity", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          text: line.text,
          limit: 8
        })
      });
      if (!response.ok) {
        throw new Error(`相似古句检查失败（${response.status}）。`);
      }
      const payload = (await response.json()) as {
        data: {
          matches: SimilarityMatch[];
        };
      };
      if (!Array.isArray(payload.data?.matches)) {
        throw new Error("相似古句结果格式不正确。");
      }
      setSimilarityMatches(payload.data.matches);
      setSimilarityStatus("ready");
      setSimilarityMessage(
        payload.data.matches.length > 0
          ? "检查已完成。请逐条选择处理方式，正文不会自动变化。"
          : "检查已完成，没有发现需要处理的相似句。"
      );
    } catch (error) {
      setSimilarityMatches([]);
      setSimilarityStatus("error");
      setSimilarityMessage(
        error instanceof Error ? error.message : "相似古句检查暂时不可用。"
      );
    }
  }

  function dismissSimilarity(match: SimilarityMatch, message: string): void {
    setSimilarityMatches((current) =>
      current.filter(
        (item) =>
          item.source.id !== match.source.id || item.level !== match.level
      )
    );
    setSimilarityMessage(message);
  }

  async function markSimilaritySource(
    match: SimilarityMatch,
    mode: "quote" | "adaptation"
  ): Promise<void> {
    if (!project) {
      return;
    }

    const lineIndex =
      selectedCharacter?.lineIndex ??
      project.lines.findIndex((line) => line.text.trim().length > 0);
    const line = project.lines[lineIndex];
    if (!line) {
      return;
    }

    const exactMatch =
      match.level === "exact" && line.text === match.source.lineText;
    const effectiveMode = mode === "quote" && !exactMatch ? "adaptation" : mode;
    const source: EvidenceItem = {
      id: match.source.id,
      originalText: match.source.lineText,
      sourceName: match.source.sourceName,
      sourceUrl: match.source.sourceUrl ?? undefined,
      sourceTier: "secondary",
      retrievedAt: new Date().toISOString(),
      isAiSummary: false,
      explanation: `${match.source.dynasty}${match.source.author}《${match.source.title}》`
    };

    try {
      const markedLine =
        effectiveMode === "quote"
          ? markExactQuote(line, { start: 0, end: line.text.length }, source.id)
          : markAdaptation(
              line,
              { start: 0, end: line.text.length },
              source.id,
              match.source.lineText
            );
      const nextLines = [...project.lines];
      nextLines[lineIndex] = markedLine;
      const updated: PoemProject = {
        ...project,
        lines: nextLines,
        sourcesUsed: project.sourcesUsed.some((item) => item.id === source.id)
          ? project.sourcesUsed
          : [...project.sourcesUsed, source],
        updatedAt: new Date().toISOString()
      };
      setProject(updated);
      await repository.saveProject(updated);
      dismissSimilarity(
        match,
        effectiveMode === "quote"
          ? "已标为明示集句，来源写入当前句。"
          : "已标为化用，原句与当前句均已保留。"
      );
    } catch (error) {
      setSimilarityStatus("error");
      setSimilarityMessage(
        error instanceof Error ? error.message : "来源标记未能保存。"
      );
    }
  }

  return (
    <section className="page-stack workspace-page" aria-labelledby="workspace-title">
      <p className="eyebrow">桌面创作工作台</p>
      <h1 id="workspace-title">创作工作台</h1>
      <p>项目 ID：{id}</p>

      {loadState === "loading" ? <p role="status">正在读取本地草稿…</p> : null}
      {loadState === "missing" ? <p role="alert">本地没有找到这份草稿。</p> : null}
      {loadState === "error" ? (
        <p role="alert">草稿读取失败。当前存储没有被清空，请稍后重试。</p>
      ) : null}

      {project ? (
        <>
          <WorkspaceLayout>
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

            <div className="editor-column">
              <div className="transform-toolbar">
                <label>
                  目标诗体
                  <select
                    value={formTarget}
                    onChange={(event) => setFormTarget(event.target.value as Form)}
                  >
                    <option value="wujue">五绝</option>
                    <option value="qijue">七绝</option>
                    <option value="wulv">五律</option>
                    <option value="qilv">七律</option>
                  </select>
                </label>
                <button
                  className="secondary-action button-reset"
                  disabled={!project.form || formTarget === project.form.type}
                  onClick={previewFormChange}
                  type="button"
                >
                  预览改体
                </button>
                <label>
                  目标韵书
                  <select
                    value={rhymeTarget}
                    onChange={(event) =>
                      setRhymeTarget(event.target.value as RhymeBook)
                    }
                  >
                    <option value="pingshui">平水韵</option>
                    <option value="xinyun">中华新韵</option>
                    <option value="tongyun">中华通韵</option>
                  </select>
                </label>
                <button
                  className="secondary-action button-reset"
                  disabled={!project.form || rhymeTarget === project.form.rhymeBook}
                  onClick={() => void previewRhymeBookChange()}
                  type="button"
                >
                  预览改韵
                </button>
              </div>
              <div className="similarity-check">
                <button
                  className="secondary-action button-reset"
                  disabled={similarityStatus === "loading"}
                  onClick={() => void checkSimilarity()}
                  type="button"
                >
                  相似古句检查
                </button>
                <p>只在点击后检查当前聚焦句，正文不会自动替换。</p>
              </div>
              {similarityMessage ? <p role="status">{similarityMessage}</p> : null}

              {project.form ? (
                <PoemGrid
                  project={project}
                  onCharacterFocus={(lineIndex, charIndex) =>
                    setSelectedCharacter({ lineIndex, charIndex })
                  }
                  onLinesChange={updateLines}
                  onLockChanges={updateLocks}
                />
              ) : (
                <div className="editor-placeholder" aria-label="诗句编辑区">
                  <h2>尚未选择诗体</h2>
                  <p>回到创作简报确认诗体后，即可进入按字位录入的诗句网格。</p>
                </div>
              )}
              {similarityStatus === "ready" ? (
                <SimilarityDialog
                  matches={similarityMatches}
                  currentText={
                    project.lines[
                      selectedCharacter?.lineIndex ??
                        project.lines.findIndex((line) => line.text.trim().length > 0)
                    ]?.text
                  }
                  onKeepOriginal={(match) =>
                    dismissSimilarity(match, "已保留当前表达，来源标记未改变。")
                  }
                  onMarkQuote={(match) => void markSimilaritySource(match, "quote")}
                  onMarkAdaptation={(match) =>
                    void markSimilaritySource(match, "adaptation")
                  }
                  onContinueEditing={(match) =>
                    dismissSimilarity(match, "已关闭这条结果，可以继续修改正文。")
                  }
                />
              ) : null}
            </div>

            <WorkspaceAiPanel
              project={project}
              onAdopt={(request) => void adoptAi(request)}
            />
          </WorkspaceLayout>

          {meterReport ? (
            <MeterPanel
              report={meterReport}
              selectedCharacter={
                selectedCharacter
                  ? meterReport.characters[selectedCharacter.lineIndex]?.[
                      selectedCharacter.charIndex
                    ]
                  : undefined
              }
            />
          ) : null}
          <div className="workspace-export-actions">
            <ExportDialog project={project} />
          </div>
        </>
      ) : (
        <div className="editor-placeholder" aria-label="诗句编辑区">
          <p>诗句网格将在草稿读取完成后显示。</p>
        </div>
      )}

      {changePreview ? (
        <FormChangeDialog
          preview={changePreview}
          onCancel={() => setChangePreview(null)}
          onConfirm={(ids) => void confirmChange(ids)}
        />
      ) : null}
    </section>
  );
}
