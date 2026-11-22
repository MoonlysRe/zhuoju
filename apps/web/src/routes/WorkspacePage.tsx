import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import {
  advanceCreationStage,
  updateLineText,
  checkPoem,
  initializeMeterRhymeBooks,
  markAdaptation,
  markExactQuote,
  type CreationBrief,
  type CreationContext,
  type EvidenceItem,
  type Form,
  type PoemProject,
  type RhymeBook,
  type TextRange
} from "@zhuoju/poetry-core";

import { BriefEditor } from "../features/brief/BriefEditor";
import { CreationContextPanel } from "../features/brief/CreationContextPanel";
import {
  answerQuestion,
  isDirectStartContext,
  selectDirection,
  touchCreationContext
} from "../features/brief/creationContext";
import {
  PoemGrid,
  type LineLockChange,
  type LineTextChange
} from "../features/editor/PoemGrid";
import { WorkspaceLayout } from "../features/editor/WorkspaceLayout";
import { FormChangeDialog } from "../features/editor/FormChangeDialog";
import { ProjectTitleEditor } from "../features/editor/ProjectTitleEditor";
import {
  WorkspaceStatusBar,
  type SaveState
} from "../features/editor/WorkspaceStatusBar";
import { useProjectHistory } from "../features/editor/useProjectHistory";
import {
  getGlobalAnalysisState,
  markGlobalAnalysisSynced
} from "../features/editor/contextSync";
import {
  SimilarityDialog,
  type SimilarityMatch,
  type SimilarityTarget
} from "../features/editor/SimilarityDialog";
import { PoemSimilarityReport } from "../features/editor/PoemSimilarityReport";
import { useSimilarityCheck } from "../features/editor/useSimilarityCheck";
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
import { LAST_PROJECT_ID_KEY } from "../features/evidence/libraryReference";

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

const creationStageLabels = {
  seed: "种子",
  intent: "意图",
  skeleton: "骨架",
  partial: "半稿",
  full: "全篇"
} as const;

function sameStringArray(left: string[], right: string[]): boolean {
  return (
    left.length === right.length &&
    left.every((value, index) => value === right[index])
  );
}

function sameBrief(left: CreationBrief, right: CreationBrief): boolean {
  return (
    left.theme === right.theme &&
    left.scene === right.scene &&
    left.emotion === right.emotion &&
    left.audience === right.audience &&
    left.season === right.season &&
    left.notes === right.notes &&
    sameStringArray(left.rawInputs, right.rawInputs) &&
    sameStringArray(left.mustInclude, right.mustInclude) &&
    sameStringArray(left.forbidden, right.forbidden)
  );
}

interface WorkspacePageProps {
  similarityFetchImpl?: typeof fetch;
}

export function WorkspacePage({ similarityFetchImpl }: WorkspacePageProps = {}) {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const repository = useProjectRepository();
  const {
    project,
    canUndo,
    canRedo,
    reset: resetProject,
    commit: commitProject,
    undo: undoProject,
    redo: redoProject,
    restoreLatestSnapshot
  } = useProjectHistory();
  const [loadState, setLoadState] = useState<"loading" | "ready" | "missing" | "error">(
    "loading"
  );
  const [saveState, setSaveState] = useState<SaveState>({
    kind: "idle",
    text: "更改会自动保存在此浏览器"
  });
  const [formTarget, setFormTarget] = useState<Form>("qijue");
  const [rhymeTarget, setRhymeTarget] = useState<RhymeBook>("pingshui");
  const [changePreview, setChangePreview] = useState<ChangePreview | null>(null);
  const [lineSelection, setLineSelection] = useState<{
    lineIndex: number;
    selection: TextRange;
  } | null>(null);
  const selectedCharacter = lineSelection
    ? {
        lineIndex: lineSelection.lineIndex,
        charIndex: lineSelection.selection.start
      }
    : null;
  const [aiOpen, setAiOpen] = useState(false);
  const [contextOpen, setContextOpen] = useState(false);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const latestProjectRef = useRef<PoemProject | null>(project);
  latestProjectRef.current = project;
  const similarityButtonRef = useRef<HTMLButtonElement>(null);
  const meterReport = useMemo(() => (project ? checkPoem(project) : null), [project]);
  const emptyDraft = Boolean(
    project && project.lines.every((line) => line.text.trim().length === 0)
  );
  const similarity = useSimilarityCheck(
    project,
    selectedCharacter?.lineIndex ?? null,
    similarityFetchImpl
  );

  const queueProjectSave = useCallback(
    (nextProject: PoemProject, successMessage: string): Promise<void> => {
      setSaveState({ kind: "saving", text: "保存最新修改…" });
      const operation = saveQueue.current
        .catch(() => undefined)
        .then(() => repository.saveProject(nextProject));
      const observed = operation
        .then(() => {
          setSaveState({ kind: "saved", text: successMessage });
        })
        .catch((error: unknown) => {
          setSaveState({
            kind: "error",
            text: error instanceof Error ? error.message : "本地保存失败。"
          });
          throw error;
        });
      saveQueue.current = observed.catch(() => undefined);
      return observed;
    },
    [repository]
  );

  const performUndo = useCallback(() => {
    const restored = undoProject();
    if (restored) {
      const updated = advanceCreationStage(
        restored,
        new Date().toISOString()
      );
      void queueProjectSave(updated, "已撤销上一次修改。").catch(() => undefined);
    }
  }, [queueProjectSave, undoProject]);

  const performRedo = useCallback(() => {
    const restored = redoProject();
    if (restored) {
      const updated = advanceCreationStage(
        restored,
        new Date().toISOString()
      );
      void queueProjectSave(updated, "已重做上一次修改。").catch(() => undefined);
    }
  }, [queueProjectSave, redoProject]);

  const restoreSnapshot = useCallback(() => {
    const restored = restoreLatestSnapshot();
    if (restored) {
      const updated = advanceCreationStage(
        restored,
        new Date().toISOString()
      );
      void queueProjectSave(updated, "已恢复最近快照。").catch(() => undefined);
    }
  }, [queueProjectSave, restoreLatestSnapshot]);

  useEffect(() => {
    if (similarity.state.status === "ready" && similarity.state.matches.length === 0) {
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

  useEffect(() => {
    let active = true;
    setLoadState("loading");
    resetProject(null);

    repository
      .getProject(id)
      .then((loaded) => {
        if (!active) {
          return;
        }
        const normalized = loaded
          ? advanceCreationStage(loaded, new Date().toISOString())
          : null;
        resetProject(normalized);
        setLoadState(normalized ? "ready" : "missing");
        if (normalized && normalized !== loaded) {
          void repository
            .saveProject(normalized)
            .catch(() => undefined);
        }
      })
      .catch(() => {
        if (active) {
          setLoadState("error");
        }
      });

    return () => {
      active = false;
    };
  }, [id, repository, resetProject]);

  useEffect(() => {
    if (project) {
      setFormTarget(project.form?.type ?? "qijue");
      setRhymeTarget(project.form?.rhymeBook ?? "pingshui");
      try {
        localStorage.setItem(LAST_PROJECT_ID_KEY, project.id);
      } catch {
        // A blocked storage API should not prevent the workspace from opening.
      }
    }
  }, [project]);

  function updateBrief(brief: CreationBrief): void {
    if (!project || sameBrief(project.brief, brief)) {
      return;
    }
    const now = new Date().toISOString();
    const updated = {
      ...project,
      brief,
      ...(project.creationContext
        ? {
            creationContext: touchCreationContext(
              project.creationContext,
              now
            )
          }
        : {}),
      updatedAt: now
    };
    commitProject(updated);
    void queueProjectSave(updated, "创作简报已自动保存。").catch(() => undefined);
  }

  function persistCreationContext(
    creationContext: CreationContext,
    successMessage: string
  ): void {
    if (!project || creationContext === project.creationContext) {
      return;
    }
    const updated: PoemProject = {
      ...project,
      creationContext,
      updatedAt: creationContext.updatedAt
    };
    commitProject(updated);
    void queueProjectSave(updated, successMessage).catch(() => undefined);
  }

  function answerContextQuestion(questionId: string, answer: string): void {
    if (!project?.creationContext) {
      return;
    }
    const now = new Date().toISOString();
    persistCreationContext(
      answerQuestion(project.creationContext, questionId, answer, now),
      "问题答案已保存。"
    );
  }

  function selectContextDirection(directionId: string): void {
    if (!project?.creationContext) {
      return;
    }
    const now = new Date().toISOString();
    persistCreationContext(
      selectDirection(
        project.creationContext,
        directionId,
        project.form?.type ?? null,
        now
      ),
      "创作方向已保存。"
    );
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
      await queueProjectSave(updated, "简报已保存到本地。");
    } catch {
      setSaveState({
        kind: "error",
        text: "简报保存失败，当前内容仍保留在页面中。"
      });
    }
  }

  async function updateTitle(title: string): Promise<void> {
    if (!project) {
      return;
    }
    const updated = {
      ...project,
      title,
      updatedAt: new Date().toISOString()
    };
    commitProject(updated);
    await queueProjectSave(updated, "草稿标题已保存。");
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
      const now = new Date().toISOString();
      const updated = advanceCreationStage({
        ...project,
        lines: nextLines,
        updatedAt: now
      }, now);
      commitProject(updated);
      void queueProjectSave(updated, "正文已自动保存。").catch(() => undefined);
    } catch (error) {
      setSaveState({
        kind: "error",
        text: error instanceof Error ? error.message : "这句内容无法修改。"
      });
    }
  }

  function updateLocks(changes: LineLockChange[]): void {
    if (!project) {
      return;
    }

    const locksById = new Map(changes.map((change) => [change.lineId, change.locks]));
    const updated: PoemProject = {
      ...project,
      lines: project.lines.map((line) => {
        const locks = locksById.get(line.id);
        return locks ? { ...line, locks } : line;
      }),
      updatedAt: new Date().toISOString()
    };
    commitProject(updated);
    void queueProjectSave(updated, "锁定范围已保存。").catch(() => undefined);
  }

  function previewFormChange(): void {
    if (!project) {
      return;
    }
    setChangePreview(changeForm(project, formTarget));
  }

  async function startWithSelectedForm(): Promise<void> {
    if (!project || project.form) {
      return;
    }

    try {
      const preview = changeForm(project, formTarget);
      if (preview.droppedLines.length > 0) {
        setChangePreview(preview);
        return;
      }
      const updated = applyFormChange(project, preview, true);
      const advanced = advanceCreationStage(updated, new Date().toISOString());
      commitProject(advanced);
      await queueProjectSave(
        advanced,
        `已按${workspaceFormTargetLabels[formTarget]}开始写作。`
      );
    } catch (error) {
      setSaveState({
        kind: "error",
        text: error instanceof Error ? error.message : "诗体未能启用。"
      });
    }
  }

  function handleFormAction(): void {
    if (!project) {
      return;
    }
    if (project.form) {
      previewFormChange();
      return;
    }
    void startWithSelectedForm();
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
      const advanced = advanceCreationStage(updated, new Date().toISOString());
      commitProject(advanced);
      setChangePreview(null);
      await queueProjectSave(
        advanced,
        changePreview.kind === "form" ? "诗体已切换并保存快照。" : "韵书已切换并保存快照。"
      );
    } catch (error) {
      setSaveState({
        kind: "error",
        text: error instanceof Error ? error.message : "这次转换没有完成。"
      });
    }
  }

  async function adoptAi(request: AiAdoptionRequest): Promise<boolean> {
    if (!project) {
      return false;
    }
    try {
      const result = adoptAiText(project, {
        lineIndex: request.lineIndex,
        text: request.text,
        ...(request.start !== undefined && request.end !== undefined
          ? { start: request.start, end: request.end }
          : {}),
        mode: request.mode,
        provider: request.provider,
        model: request.model,
        ...(request.evidenceIds
          ? { evidenceIds: request.evidenceIds }
          : {}),
        promptSnapshot: request.promptSnapshot
      });
      const now = new Date().toISOString();
      const updated = advanceCreationStage(result.project, now);
      await queueProjectSave(
        updated,
        request.mode === "rewrite" ? "AI 后改写已采用。" : "AI 候选已采用。"
      );
      commitProject(updated);
      return true;
    } catch (error) {
      setSaveState({
        kind: "error",
        text: error instanceof Error ? error.message : "AI 文本未能采用。"
      });
      return false;
    }
  }

  function syncGlobalAnalysis(
    kind: "drafts" | "critique",
    bodyRevision: number
  ): void {
    const current = latestProjectRef.current;
    const context = current?.creationContext;
    if (
      !current ||
      !context ||
      (context.bodyRevision ?? 0) !== bodyRevision
    ) {
      return;
    }
    const nextContext = markGlobalAnalysisSynced(
      context,
      kind,
      new Date().toISOString(),
      bodyRevision
    );
    if (nextContext === context) {
      return;
    }
    const updated: PoemProject = {
      ...current,
      creationContext: nextContext,
      updatedAt: nextContext.updatedAt
    };
    commitProject(updated);
    void queueProjectSave(
      updated,
      kind === "drafts"
        ? "三份初稿已按当前正文同步。"
        : "整体鉴赏已按当前正文同步。"
    ).catch(() => undefined);
  }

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

    const lineIndex = project.lines.findIndex((line) => line.id === target.lineId);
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

  const selectedCreationDirection = project?.creationContext?.directions.find(
    (direction) => direction.status === "selected"
  );
  const directStartContext =
    project?.creationContext &&
    isDirectStartContext(project.creationContext);
  const globalAnalysisState = project?.creationContext
    ? getGlobalAnalysisState(project.creationContext)
    : null;
  const creationContextPanel = project ? (
    project.creationContext ? (
      <details
        className="workspace-context-disclosure"
        data-testid="workspace-context-disclosure"
        onToggle={(event) => setContextOpen(event.currentTarget.open)}
        open={contextOpen}
      >
        <summary>
          <span>
            <h2>
              {directStartContext ? "从第一句开始" : "创作上下文"}
            </h2>
            <small>
              当前阶段 · {creationStageLabels[project.creationContext.stage]}
              {selectedCreationDirection
                ? ` · ${selectedCreationDirection.title}`
                : ""}
              {` · ${project.creationContext.references.length} 条材料`}
              {` · 正文第 ${project.creationContext.bodyRevision ?? 0} 版`}
              {globalAnalysisState === "current"
                ? " · 全局理解已同步"
                : globalAnalysisState === "stale"
                  ? " · 全局理解需同步"
                  : " · 尚未生成全局理解"}
            </small>
          </span>
          <span aria-hidden="true">{contextOpen ? "收起" : "展开"}</span>
        </summary>
        <CreationContextPanel
          context={project.creationContext}
          interactive
          onAnswerQuestion={answerContextQuestion}
          onSelectDirection={selectContextDirection}
        />
      </details>
    ) : (
      <section className="workspace-legacy-context" aria-labelledby="legacy-context-title">
        <div>
          <p className="eyebrow">创作上下文</p>
          <h2 id="legacy-context-title">旧项目没有正式创作上下文</h2>
          <p>以下信息从已有创作简报生成，仍可继续写作。</p>
        </div>
        <dl>
          {[
            ["主题", project.brief.theme],
            ["场景", project.brief.scene],
            ["情绪", project.brief.emotion],
            ["节令", project.brief.season]
          ]
            .filter((entry): entry is [string, string] => Boolean(entry[1]))
            .map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
        </dl>
      </section>
    )
  ) : null;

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
                {creationContextPanel}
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
                  disabled={!project.form || rhymeTarget === project.form.rhymeBook}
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
                    dismissSimilarity(match, "已保留当前表达，来源标记未改变。")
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
                    dismissSimilarity(match, "已关闭这条结果，可以继续修改正文。")
                  }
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
