import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";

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
import { useAiConfiguration } from "../features/ai/useAiConfiguration";
import { BriefEditor } from "../features/brief/BriefEditor";
import { originalBriefInputs } from "../features/brief/creationContext";
import { TrialDesk, type TrialHandle } from "../features/editor/TrialDesk.js";
import { StartingPrompt } from "../features/editor/StartingPrompt";
import { WritingGuide } from "../features/editor/WritingGuide";
import { readGuide, saveGuide, type GuideProgress } from "../features/editor/writingGuideState";
import { DraftPaste } from "../features/editor/DraftPaste";
import { ExportDialog } from "../features/export/ExportDialog";
import { FormChangeDialog } from "../features/editor/FormChangeDialog";
import { CheckModule, type CheckMode } from "../features/editor/CheckModule";
import { ImageryDialog } from "../features/editor/ImageryDialog";
import { SaveConflictPanel } from "../features/editor/SaveConflictPanel";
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
import { useImageryCheck } from "../features/editor/useImageryCheck";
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

const workspaceFormTargetLabels: Record<Form, string> = {
  wujue: "五绝",
  qijue: "七绝",
  wulv: "五律",
  qilv: "七律"
};

interface WorkspacePageProps {
  similarityFetchImpl?: typeof fetch;
  imageryFetchImpl?: typeof fetch;
  allusionLoader?: () => Promise<LoadedAllusionPack>;
}

export function WorkspacePage(props: WorkspacePageProps = {}) {
  const { id = "" } = useParams();
  return <WorkspaceEditor key={id} id={id} {...props} />;
}

function WorkspaceEditor({
  id, similarityFetchImpl, imageryFetchImpl, allusionLoader
}: WorkspacePageProps & { id: string }) {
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
  const trial = useRef<TrialHandle>(null);
  const [trialCounts, setTrialCounts] = useState<Record<string, number>>({});
  const location = useLocation();
  const firstFocus = useRef(false);
  function focusPoemLine(index: number, charIndex?: number) {
    const input = document.querySelectorAll<HTMLInputElement>(".poem-grid .line-input")[index];
    const character = charIndex === undefined ? undefined
      : input?.closest(".poem-line-group")?.querySelectorAll<HTMLButtonElement>(".character-slot")[charIndex];
    (character && !character.disabled ? character : input)?.focus();
  }
  useEffect(() => {
    if (location.state?.focusFirstEmpty && project?.lines.length && !firstFocus.current) {
      firstFocus.current = true;
      focusPoemLine(Math.max(0, project.lines.findIndex(line => !line.text)));
    }
  }, [project, location.state]);
  const [aiOpen, setAiOpen] = useState(false);
  const [contextOpen, setContextOpen] = useState(false);
  const [meterOpen, setMeterOpen] = useState(false);
  const [updatedGuide, setUpdatedGuide] = useState<{ id: string; value: GuideProgress } | null>(null);
  function openTrial(index: number): void {
    setContextOpen(false);
    setMeterOpen(false);
    setAiOpen(false);
    trial.current?.open(index);
  }
  const contextToggle = useRef<HTMLButtonElement>(null);
  const contextPanel = useRef<HTMLElement>(null);
  useEffect(() => {
    if ((contextOpen || meterOpen) && window.innerWidth < 1180) {
      contextPanel.current?.focus();
    }
  }, [contextOpen, meterOpen]);
  const [allusionCatalog, setAllusionCatalog] = useState<
    AllusionCatalogRecord[]
  >([]);
  const [, setAllusionDetails] = useState<
    ((id: string) => Promise<AllusionDetail>) | null
  >(null);
  const [checkMode, setCheckMode] = useState<CheckMode>("line");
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
  const writtenLines = project?.lines.filter((line) => line.text.trim()).length ?? 0;
  const emptyDraft = Boolean(project && writtenLines === 0);
  const originalInputs = project ? originalBriefInputs(project.brief, project.creationContext) : [];
  const savedGuide = useMemo(() => readGuide(id), [id]);
  const guide = updatedGuide?.id === id ? updatedGuide.value :
    savedGuide ?? (location.state?.guide as GuideProgress | undefined);
  const startingWorkspace = Boolean(guide && !guide.collapsed);
  const showBriefButton = !startingWorkspace || contextOpen ||
    originalInputs.some((input) => input.trim());
  const similarity = useSimilarityCheck(
    project,
    selectedCharacter?.lineIndex ?? null,
    similarityFetchImpl
  );
  const imagery = useImageryCheck(
    project,
    selectedCharacter?.lineIndex ?? null,
    imageryFetchImpl
  );
  // The AI review button is only offered once `/v1/assistant/config` says the
  // backend has a key; an unknown answer must not turn into a disabled button.
  const imageryAi = useAiConfiguration({
    ...(imageryFetchImpl ? { fetchImpl: imageryFetchImpl } : {}),
    enabled: imagery.state.target !== null
  });
  const checkBusy =
    similarity.state.status === "loading" || imagery.state.status === "loading";
  const activeCheckMessage =
    checkMode === "imagery"
      ? imagery.state.message
      : similarity.state.status === "loading"
        ? checkMode === "poem"
          ? "正在检查全篇…"
          : "正在检查当前句…"
        : similarity.state.message;

  function chooseCheckMode(mode: CheckMode): void {
    setCheckMode(mode);
    if (mode === "imagery") {
      void imagery.check();
    } else if (mode === "poem") {
      void similarity.checkPoem();
    } else {
      void similarity.check();
    }
  }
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
    askOpeningQuestions,
    saveOpeningThought,
    selectContextDirection,
    submitContextInterpretation,
    continueContextQuestions,
    refreshContextDirections,
    regenerateContextSkeleton,
    cancelContextEvolution,
    contextEvolutionLoading,
    contextEvolutionError,
    contextEvolutionNotice,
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

  function openAi(lineIndex?: number): void {
    if (lineIndex !== undefined) {
      setLineSelection({ lineIndex, selection: { start: 0, end: 0 } });
    }
    setContextOpen(false);
    setMeterOpen(false);
    setAiOpen(true);
  }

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
      document
        .getElementById(
          `check-module-option-${similarity.state.scope === "poem" ? "poem" : "line"}`
        )
        ?.focus();
    }
  }, [
    similarity.state.matches.length,
    similarity.state.scope,
    similarity.state.status
  ]);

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
      {!project && <h1 id="workspace-title">创作工作台</h1>}
      {project ? (
        <>
          <TrialDesk ref={trial} project={project} repository={repository} counts={setTrialCounts}
            onRequestAi={openAi}
            focus={focusPoemLine} adopt={async next => {
              await queueProjectSave(next, "备选已采用。", true);
              commitProject(next);
            }} />
          <header className="workbench-header">
            <div className="workbench-identity">
              <h1 id="workspace-title">创作工作台</h1>
              {startingWorkspace && emptyDraft
                ? <h2 className="workbench-start-title">新诗稿</h2>
                : <ProjectTitleEditor onSave={updateTitle} title={project.title} />}
            </div>
            <WorkspaceStatusBar
              canRedo={canRedo}
              canUndo={canUndo}
              compact={startingWorkspace}
              hasSnapshot={project.snapshots.length > 0}
              onRedo={performRedo}
              onRestoreSnapshot={restoreSnapshot}
              onUndo={performUndo}
              saveState={saveState}
            />
          </header>
          {saveState.kind === "conflict" && (
            <SaveConflictPanel project={project} repository={repository}
              onOpenCopy={(copyId) => navigate(`/workspace/${copyId}`)} />
          )}
        </>
      ) : null}

      {loadState === "loading" ? <p role="status">正在读取本地草稿…</p> : null}
      {loadState === "missing" ? <p role="alert">本地没有找到这份草稿。</p> : null}
      {loadState === "error" ? (
        <p role="alert">草稿读取失败。当前存储没有被清空，请稍后重试。</p>
      ) : null}

      {project ? (
        <>
          <div className={aiOpen ? "writing-desk with-assistant" : "writing-desk"}>
          <WorkspaceLayout
            contextRef={contextPanel}
            contextPanel={meterOpen && meterReport ? (
              <MeterPanel emptyDraft={emptyDraft} report={meterReport}
                selectedPosition={selectedCharacter ?? undefined} onLocate={focusPoemLine} onTrial={openTrial}
                selectedCharacter={selectedCharacter
                  ? meterReport.characters[selectedCharacter.lineIndex]?.[selectedCharacter.charIndex]
                  : undefined} />
            ) : contextOpen ? (
                <WorkspaceContextSidebar
                  allusionRecommendations={analogyRecommendations}
                  contextEvolutionError={contextEvolutionError}
                  contextEvolutionLoading={contextEvolutionLoading}
                  contextEvolutionNotice={contextEvolutionNotice}
                  onCancelEvolution={cancelContextEvolution}
                  onFindMoreAllusions={() =>
                    navigate(
                      buildLibraryPath("allusions", allusionSearchQuery)
                    )
                  }
                  onPinAllusion={pinAllusionRecommendation}
                  onRejectAllusion={rejectAllusionRecommendation}
                  onAnswerQuestion={answerContextQuestion}
                  onContinueQuestions={() => void continueContextQuestions()}
                  onClose={() => {
                    setContextOpen(false);
                    contextToggle.current?.focus();
                  }}
                  onOpenAi={() => openAi()}
                  onRefreshDirections={() => void refreshContextDirections()}
                  onRegenerateSkeleton={() => void regenerateContextSkeleton()}
                  onSelectDirection={selectContextDirection}
                  onSubmitInterpretation={submitContextInterpretation}
                  project={project}
                >
                  <BriefEditor compact brief={project.brief} form={project.form?.type ?? null} onChange={updateBrief}
                    originalInputs={originalInputs} />
                  <button className="workspace-context-save secondary-action button-reset" type="button" onClick={() => void saveBrief()}>
                    保存题意
                  </button>
                </WorkspaceContextSidebar>
            ) : null}
          >
            <div className="editor-column">
              {(!startingWorkspace || showBriefButton) && <div className="writing-actions">
                {!startingWorkspace && <>
                <button type="button" className="secondary-action button-reset" onClick={() => trial.current?.read()}>回读全诗</button>
                <button type="button" className="secondary-action button-reset" onClick={() => trial.current?.all()}>全部备选</button>
                </>}
                {showBriefButton && <button type="button" className="secondary-action button-reset" ref={contextToggle}
                  data-testid="workspace-context-summary" aria-expanded={contextOpen}
                  aria-controls={contextOpen ? "workspace-side-panel" : undefined}
                  onClick={() => {
                    setMeterOpen(false);
                    setAiOpen(false);
                    setContextOpen(!contextOpen);
                  }}>题意</button>}
                {!startingWorkspace && <>
                <button type="button" className="secondary-action button-reset" aria-expanded={meterOpen}
                  aria-controls={meterOpen ? "workspace-side-panel" : undefined}
                  onClick={() => {
                    setContextOpen(false);
                    setAiOpen(false);
                    setMeterOpen(!meterOpen);
                  }}>格律详情</button>
                <details className="writing-more">
                  <summary>工具</summary>
                  <div>
                    <button type="button" className="secondary-action button-reset" onClick={() => openAi()}>AI 助手</button>
                    <Link className="text-action" to="/compose">用简报另起一稿</Link>
                  </div>
                </details>
                </>}
              </div>}
              {project.form && guide && <WritingGuide key={project.id} project={project} progress={guide}
                loading={contextEvolutionLoading} error={contextEvolutionError}
                onProgress={(value) => { saveGuide(project.id, value); setUpdatedGuide({ id: project.id, value }); }}
                onAsk={askOpeningQuestions} onSaveThought={saveOpeningThought} onAnswer={answerContextQuestion}
                onImport={updateLines} onTrial={openTrial} onRead={() => trial.current?.read()} onAi={() => openAi()} />}
              {!guide && project.creationContext && <StartingPrompt
                context={project.creationContext}
                empty={emptyDraft}
                hidden={contextOpen || meterOpen || aiOpen}
                loading={contextEvolutionLoading}
                error={contextEvolutionError}
                onAnswer={answerContextQuestion}
                onSaveThought={saveOpeningThought}
                onAsk={askOpeningQuestions}
                onCancel={cancelContextEvolution}
                onWrite={() => focusPoemLine(0)}
              />}
              {project.form && (
                <PoemGrid
                  compact={startingWorkspace}
                  meterReport={meterReport ?? undefined}
                  alternativesByLine={trialCounts}
                  onTrial={openTrial}
                  project={project}
                  currentSelection={lineSelection}
                  onSelectionChange={(lineIndex, selection) =>
                    setLineSelection({ lineIndex, selection })
                  }
                  onLinesChange={updateLines}
                  onLockChanges={updateLocks}
                />
              )}
              {!startingWorkspace && <section className="workbench-options" aria-labelledby="workbench-options-title">
              <div className="workbench-options-heading">
                <h2 id="workbench-options-title">诗体与资料</h2>
                <p>贴入已有诗句，或调整诗体与韵书；预览确认前不会改动正文。</p>
              </div>
              {project.form && <DraftPaste project={project} onImport={updateLines} />}
              <div className="transform-toolbar">
                <label className="transform-option">
                  <span className="transform-option-label">目标诗体</span>
                  <small className="transform-option-note">
                    五绝 / 七绝 / 五律 / 七律
                  </small>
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
                  className="transform-option transform-option-action"
                  disabled={Boolean(
                    project.form && formTarget === project.form.type
                  )}
                  onClick={handleFormAction}
                  type="button"
                >
                  <span className="transform-option-label">
                    {project.form
                      ? "预览改体"
                      : `按${workspaceFormTargetLabels[formTarget]}开始`}
                  </span>
                  <small className="transform-option-note">
                    {project.form
                      ? "先看句数与字数变化"
                      : "进入所选诗体的逐句网格"}
                  </small>
                </button>
                <label className="transform-option">
                  <span className="transform-option-label">目标韵书</span>
                  <small className="transform-option-note">
                    平水韵 / 中华新韵 / 中华通韵
                  </small>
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
                  className="transform-option transform-option-action"
                  disabled={
                    !project.form || rhymeTarget === project.form.rhymeBook
                  }
                  onClick={() => void previewRhymeBookChange()}
                  type="button"
                >
                  <span className="transform-option-label">预览改韵</span>
                  <small className="transform-option-note">
                    先看逐句韵脚影响
                  </small>
                </button>
              </div>
              </section>}

              {!project.form && (
                <div className="editor-placeholder" aria-label="诗句编辑区">
                  <h2>尚未选择诗体</h2>
                  <p>
                    在上方选择目标诗体，然后点“按
                    {workspaceFormTargetLabels[formTarget]}
                    开始”，即可进入按字位录入的诗句网格。
                  </p>
                </div>
              )}
              {!startingWorkspace ? (
                <CheckModule
                  busy={checkBusy}
                  message={activeCheckMessage}
                  mode={checkMode}
                  onChoose={chooseCheckMode}
                >
                  {checkMode === "line" &&
                  similarity.state.status === "ready" &&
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
                  {checkMode === "poem" &&
                  similarity.state.status === "ready" &&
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
                  {checkMode === "imagery" &&
                  (imagery.state.status === "ready" ||
                (imagery.state.status === "loading" &&
                  imagery.state.matches.length > 0)) &&
              imagery.state.target ? (
                <ImageryDialog
                  ai={imagery.state.ai}
                  aiConfigured={imageryAi.configurationState === "configured"}
                  matches={imagery.state.matches}
                  onClose={() => imagery.invalidate()}
                  onRequestAiReview={() => void imagery.check({ useAi: true })}
                  queryMoods={imagery.state.queryMoods}
                  queryTerms={imagery.state.queryTerms}
                  target={imagery.state.target}
                />
              ) : null}
                </CheckModule>
              ) : null}
            </div>
          </WorkspaceLayout>

          <WorkspaceAiPanel
            open={aiOpen}
            project={project}
            targetLineIndex={selectedCharacter?.lineIndex ?? 0}
            selection={lineSelection?.selection}
            onUndoAdoption={canUndo && saveState.kind === "saved" && saveState.adoption ? performUndo : undefined}
            onTrial={request => trial.current?.open(request.lineIndex, request)}
            onAdopt={adoptAi}
            onGlobalAnalysisSynced={syncGlobalAnalysis}
            onTargetLineChange={(lineIndex) =>
              setLineSelection({
                lineIndex,
                selection: { start: 0, end: 0 }
              })
            }
            onClose={() => {
              setAiOpen(false);
              focusPoemLine(selectedCharacter?.lineIndex ?? 0);
            }}
            onOpenSettings={() =>
              navigate(
                `/settings?returnTo=${encodeURIComponent(`/workspace/${project.id}`)}`
              )
            }
          />

          </div>

          {!startingWorkspace && <div className="workspace-export-actions">
            <ExportDialog project={project} loadAlternatives={() => repository.listAlternatives?.(project.id) ?? Promise.resolve(project.alternatives ?? [])} />
          </div>}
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
