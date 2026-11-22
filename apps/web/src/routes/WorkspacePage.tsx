import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import {
  checkPoem,
  markAdaptation,
  markExactQuote,
  type EvidenceItem,
  type Form,
  type PoemProject,
  type RhymeBook,
  type TextRange
} from "@zhuoju/poetry-core";

import { WorkspaceAiPanel } from "../features/ai/WorkspaceAiPanel";
import { BriefEditor } from "../features/brief/BriefEditor";
import { ExportDialog } from "../features/export/ExportDialog";
import { FormChangeDialog } from "../features/editor/FormChangeDialog";
import { PoemGrid } from "../features/editor/PoemGrid";
import { PoemSimilarityReport } from "../features/editor/PoemSimilarityReport";
import { ProjectTitleEditor } from "../features/editor/ProjectTitleEditor";
import {
  SimilarityDialog,
  type SimilarityMatch,
  type SimilarityTarget
} from "../features/editor/SimilarityDialog";
import { WorkspaceLayout } from "../features/editor/WorkspaceLayout";
import { WorkspaceStatusBar } from "../features/editor/WorkspaceStatusBar";
import { useSimilarityCheck } from "../features/editor/useSimilarityCheck";
import { MeterPanel } from "../features/meter/MeterPanel";
import { recommendAllusions } from "../features/brief/allusionRecommendations";
import type {
  AllusionCatalogRecord,
  AllusionDetail
} from "../features/evidence/allusionTypes";
import {
  buildAllusionSearchQuery,
  buildLibraryPath
} from "../features/evidence/libraryNavigation";
import { useProjectRepository } from "../lib/db/ProjectRepositoryContext";
import { loadBundledAllusions, type LoadedAllusionPack } from "../lib/data/allusionPack";
import { browserPackFileStorage } from "../lib/data/packFileStorage";
import { WorkspaceContextSidebar } from "./WorkspaceContextSidebar";
import { useWorkspaceOperations } from "./useWorkspaceOperations";
import { useWorkspaceProject } from "./useWorkspaceProject";

const workspaceFormLabels: Record<Form, string> = {
  wujue: "五言绝句",
  qijue: "七言绝句",
  wulv: "五言律诗",
  qilv: "七言律诗"
};

const workspaceFormTargetLabels: Record<Form, string> = {
  wujue: "五绝",
  qijue: "七绝",
  wulv: "五律",
  qilv: "七律"
};

interface WorkspacePageProps {
  similarityFetchImpl?: typeof fetch;
  allusionLoader?: () => Promise<LoadedAllusionPack>;
}

export function WorkspacePage({
  similarityFetchImpl,
  allusionLoader
}: WorkspacePageProps = {}) {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const repository = useProjectRepository();
  const {
    project,
    latestProjectRef,
    canUndo,
    canRedo,
    loadState,
    saveState,
    commitProject,
    queueProjectSave,
    reportSaveError,
    performUndo,
    performRedo,
    restoreSnapshot
  } = useWorkspaceProject(id, repository);
  const [formTarget, setFormTarget] = useState<Form>("qijue");
  const [rhymeTarget, setRhymeTarget] = useState<RhymeBook>("pingshui");
  const [changePreview, setChangePreview] = useState<
    Parameters<typeof FormChangeDialog>[0]["preview"] | null
  >(null);
  const [lineSelection, setLineSelection] = useState<{
    lineIndex: number;
    selection: TextRange;
  } | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [contextOpen, setContextOpen] = useState(false);
  const [allusionCatalog, setAllusionCatalog] = useState<
    AllusionCatalogRecord[]
  >([]);
  const [, setAllusionDetails] = useState<
    ((id: string) => Promise<AllusionDetail>) | null
  >(null);
  const similarityButtonRef = useRef<HTMLButtonElement>(null);
  const selectedCharacter = lineSelection
    ? {
        lineIndex: lineSelection.lineIndex,
        charIndex: lineSelection.selection.start
      }
    : null;
  const meterReport = useMemo(
    () => (project ? checkPoem(project) : null),
    [project]
  );
  const emptyDraft = Boolean(
    project && project.lines.every((line) => line.text.trim().length === 0)
  );
  const similarity = useSimilarityCheck(
    project,
    selectedCharacter?.lineIndex ?? null,
    similarityFetchImpl
  );
  const currentLine = useMemo(() => {
    const lineIndex =
      lineSelection?.lineIndex ??
      project?.lines.findIndex((line) => line.text.trim().length > 0) ??
      0;
    return project?.lines[lineIndex]?.text ?? "";
  }, [lineSelection?.lineIndex, project?.lines]);
  const analogyRecommendations = useMemo(
    () =>
      project?.creationContext
        ? recommendAllusions({
            context: project.creationContext,
            brief: project.brief,
            currentLine,
            catalog: allusionCatalog,
            limit: 5
          })
        : [],
    [allusionCatalog, currentLine, project?.brief, project?.creationContext]
  );
  const allusionSearchQuery =
    buildAllusionSearchQuery(
      project?.creationContext?.seed || project?.title || ""
    );
  const {
    updateBrief,
    answerContextQuestion,
    selectContextDirection,
    saveBrief,
    updateTitle,
    updateLines,
    updateLocks,
    handleFormAction,
    previewRhymeBookChange,
    confirmChange,
    adoptAi,
    syncGlobalAnalysis,
    pinAllusionRecommendation,
    rejectAllusionRecommendation
  } = useWorkspaceOperations({
    project,
    latestProjectRef,
    changePreview,
    formTarget,
    rhymeTarget,
    commitProject,
    queueProjectSave,
    reportSaveError,
    setChangePreview
  });

  useEffect(() => {
    let active = true;
    const loadAllusions =
      allusionLoader ??
      (() =>
        loadBundledAllusions({
          storage: browserPackFileStorage
        }));
    void loadAllusions()
      .then((pack) => {
        if (!active) {
          return;
        }
        setAllusionCatalog(pack.records);
        setAllusionDetails(() => pack.loadDetails);
      })
      .catch(() => {
        if (active) {
          setAllusionCatalog([]);
          setAllusionDetails(null);
        }
      });
    return () => {
      active = false;
    };
  }, [allusionLoader]);

  useEffect(() => {
    if (project) {
      setFormTarget(project.form?.type ?? "qijue");
      setRhymeTarget(project.form?.rhymeBook ?? "pingshui");
    }
  }, [project]);

  useEffect(() => {
    if (
      similarity.state.status === "ready" &&
      similarity.state.matches.length === 0
    ) {
      similarityButtonRef.current?.focus();
    }
  }, [similarity.state.matches.length, similarity.state.status]);

  useEffect(() => {
    function handleHistoryShortcut(event: KeyboardEvent): void {
      const modifier = event.metaKey || event.ctrlKey;
      if (!modifier) {
        return;
      }
      if (event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) {
          performRedo();
        } else {
          performUndo();
        }
      } else if (event.key.toLowerCase() === "y") {
        event.preventDefault();
        performRedo();
      }
    }

    window.addEventListener("keydown", handleHistoryShortcut);
    return () => {
      window.removeEventListener("keydown", handleHistoryShortcut);
    };
  }, [performRedo, performUndo]);

  function dismissSimilarity(
    match: SimilarityMatch,
    message: string,
    target?: SimilarityTarget
  ): void {
    if (target) {
      similarity.resolve(match, target, message);
      return;
    }
    similarity.resolve(match, message);
  }

  async function markSimilaritySource(
    match: SimilarityMatch,
    mode: "quote" | "adaptation",
    target: SimilarityTarget
  ): Promise<void> {
    if (!project) {
      return;
    }
    const lineIndex = project.lines.findIndex(
      (line) => line.id === target.lineId
    );
    const line = project.lines[lineIndex];
    if (!line || line.text !== target.text) {
      dismissSimilarity(
        match,
        "原句已变化，请重新执行相似句检查。",
        target
      );
      return;
    }

    const exactMatch =
      match.level === "exact" && target.text === match.source.lineText;
    const effectiveMode =
      mode === "quote" && !exactMatch ? "adaptation" : mode;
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
          ? markExactQuote(
              line,
              { start: 0, end: line.text.length },
              source.id
            )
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
        sourcesUsed: project.sourcesUsed.some(
          (item) => item.id === source.id
        )
          ? project.sourcesUsed
          : [...project.sourcesUsed, source],
        updatedAt: new Date().toISOString()
      };
      commitProject(updated);
      await queueProjectSave(updated, "来源标记已保存。");
      dismissSimilarity(
        match,
        effectiveMode === "quote"
          ? "已标为明示集句，来源写入当前句。"
          : "已标为化用，原句与当前句均已保留。",
        target
      );
    } catch (error) {
      dismissSimilarity(
        match,
        error instanceof Error ? error.message : "来源标记未能保存。",
        target
      );
    }
  }

  return (
    <section
      className={`page-stack workspace-page${project ? " workspace-page--loaded" : ""}`}
      aria-labelledby="workspace-title"
    >
      <p className="eyebrow">桌面创作工作台</p>
      <h1 id="workspace-title">创作工作台</h1>
      {project ? (
        <>
          <ProjectTitleEditor onSave={updateTitle} title={project.title} />
          <WorkspaceStatusBar
            canRedo={canRedo}
            canUndo={canUndo}
            hasSnapshot={project.snapshots.length > 0}
            onRedo={performRedo}
            onRestoreSnapshot={restoreSnapshot}
            onUndo={performUndo}
            saveState={saveState}
          />
        </>
      ) : null}

      {loadState === "loading" ? <p role="status">正在读取本地草稿…</p> : null}
      {loadState === "missing" ? <p role="alert">本地没有找到这份草稿。</p> : null}
      {loadState === "error" ? (
        <p role="alert">草稿读取失败。当前存储没有被清空，请稍后重试。</p>
      ) : null}

      {project ? (
        <>
          <WorkspaceLayout
            contextPanel={
              <>
                <WorkspaceContextSidebar
                  allusionRecommendations={analogyRecommendations}
                  onFindMoreAllusions={() =>
                    navigate(
                      buildLibraryPath("allusions", allusionSearchQuery)
                    )
                  }
                  onPinAllusion={pinAllusionRecommendation}
                  onRejectAllusion={rejectAllusionRecommendation}
                  onAnswerQuestion={answerContextQuestion}
                  onOpenChange={setContextOpen}
                  onOpenAi={() => setAiOpen(true)}
                  onSelectDirection={selectContextDirection}
                  open={contextOpen}
                  project={project}
                />
                <aside className="brief-panel" aria-label="创作简报">
                  <details
                    className="brief-disclosure"
                    data-testid="brief-disclosure"
                  >
                    <summary className="brief-summary">
                      <strong>创作简报</strong>
                      <small>
                        {project.form
                          ? workspaceFormLabels[project.form.type]
                          : "无诗体草稿"}
                        {" · "}
                        {project.brief.theme?.trim() || "尚未填写主题"}
                      </small>
                    </summary>
                    <div className="brief-panel-content">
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
                    </div>
                  </details>
                </aside>
              </>
            }
          >
            <div className="editor-column">
              <div className="transform-toolbar">
                <button
                  className="secondary-action button-reset"
                  onClick={() => setAiOpen(true)}
                  type="button"
                >
                  AI 助手
                </button>
                <label>
                  目标诗体
                  <select
                    value={formTarget}
                    onChange={(event) =>
                      setFormTarget(event.target.value as Form)
                    }
                  >
                    <option value="wujue">五绝</option>
                    <option value="qijue">七绝</option>
                    <option value="wulv">五律</option>
                    <option value="qilv">七律</option>
                  </select>
                </label>
                <button
                  className="secondary-action button-reset"
                  disabled={Boolean(
                    project.form && formTarget === project.form.type
                  )}
                  onClick={handleFormAction}
                  type="button"
                >
                  {project.form
                    ? "预览改体"
                    : `按${workspaceFormTargetLabels[formTarget]}开始`}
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
                  disabled={
                    !project.form || rhymeTarget === project.form.rhymeBook
                  }
                  onClick={() => void previewRhymeBookChange()}
                  type="button"
                >
                  预览改韵
                </button>
              </div>
              <div className="similarity-check">
                <button
                  aria-busy={
                    similarity.state.status === "loading" &&
                    similarity.state.scope === "line"
                  }
                  className="secondary-action button-reset"
                  disabled={similarity.state.status === "loading"}
                  onClick={() => void similarity.check()}
                  ref={similarityButtonRef}
                  type="button"
                >
                  相似古句检查
                </button>
                <button
                  aria-busy={
                    similarity.state.status === "loading" &&
                    similarity.state.scope === "poem"
                  }
                  className="secondary-action button-reset"
                  disabled={similarity.state.status === "loading"}
                  onClick={() => void similarity.checkPoem()}
                  type="button"
                >
                  {similarity.state.status === "loading" &&
                  similarity.state.scope === "poem"
                    ? "正在检查全篇…"
                    : "全篇相似检查"}
                </button>
                <p>
                  当前句检查只处理聚焦句，全篇检查逐句处理所有非空句；均只在点击后执行，正文不会自动替换。
                </p>
              </div>
              {similarity.state.message ? (
                <p role="status">{similarity.state.message}</p>
              ) : null}

              {project.form ? (
                <PoemGrid
                  project={project}
                  onSelectionChange={(lineIndex, selection) =>
                    setLineSelection({ lineIndex, selection })
                  }
                  onLinesChange={updateLines}
                  onLockChanges={updateLocks}
                />
              ) : (
                <div className="editor-placeholder" aria-label="诗句编辑区">
                  <h2>尚未选择诗体</h2>
                  <p>
                    在上方选择目标诗体，然后点“按
                    {workspaceFormTargetLabels[formTarget]}
                    开始”，即可进入按字位录入的诗句网格。
                  </p>
                </div>
              )}
              {similarity.state.status === "ready" &&
              similarity.state.scope === "line" &&
              similarity.state.target ? (
                <SimilarityDialog
                  matches={similarity.state.matches}
                  target={similarity.state.target}
                  onKeepOriginal={(match) =>
                    dismissSimilarity(
                      match,
                      "已保留当前表达，来源标记未改变。"
                    )
                  }
                  onMarkQuote={(match) => {
                    if (similarity.state.target) {
                      void markSimilaritySource(
                        match,
                        "quote",
                        similarity.state.target
                      );
                    }
                  }}
                  onMarkAdaptation={(match) => {
                    if (similarity.state.target) {
                      void markSimilaritySource(
                        match,
                        "adaptation",
                        similarity.state.target
                      );
                    }
                  }}
                  onContinueEditing={(match) =>
                    dismissSimilarity(
                      match,
                      "已关闭这条结果，可以继续修改正文。"
                    )
                  }
                  onClose={() => similarity.invalidate()}
                />
              ) : null}
              {similarity.state.status === "ready" &&
              similarity.state.scope === "poem" ? (
                <PoemSimilarityReport
                  expiredLineIds={similarity.state.expiredLineIds}
                  lineResults={similarity.state.lineResults}
                  onKeepOriginal={({ match, target }) =>
                    dismissSimilarity(
                      match,
                      "已保留当前表达，来源标记未改变。",
                      target
                    )
                  }
                  onMarkQuote={({ match, target }) =>
                    void markSimilaritySource(match, "quote", target)
                  }
                  onMarkAdaptation={({ match, target }) =>
                    void markSimilaritySource(match, "adaptation", target)
                  }
                  onContinueEditing={({ match, target }) =>
                    dismissSimilarity(
                      match,
                      "已关闭这条结果，可以继续修改正文。",
                      target
                    )
                  }
                  onClose={() => similarity.invalidate()}
                />
              ) : null}
            </div>
          </WorkspaceLayout>

          <WorkspaceAiPanel
            open={aiOpen}
            project={project}
            targetLineIndex={selectedCharacter?.lineIndex ?? 0}
            selection={lineSelection?.selection}
            onAdopt={adoptAi}
            onGlobalAnalysisSynced={syncGlobalAnalysis}
            onTargetLineChange={(lineIndex) =>
              setLineSelection({
                lineIndex,
                selection: { start: 0, end: 0 }
              })
            }
            onClose={() => setAiOpen(false)}
            onOpenSettings={() =>
              navigate(
                `/settings?returnTo=${encodeURIComponent(`/workspace/${project.id}`)}`
              )
            }
          />

          {meterReport ? (
            <MeterPanel
              emptyDraft={emptyDraft}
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
