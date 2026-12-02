import {
  useEffect,
  useRef,
  useState,
  type MutableRefObject
} from "react";

import {
  advanceCreationStage,
  initializeMeterRhymeBooks,
  updateLineText,
  type ContextUpdateTarget,
  type CreationBrief,
  type CreationContext,
  type Form,
  type PoemProject,
  type RhymeBook
} from "@zhuoju/poetry-core";

import type { AiAdoptionRequest } from "../features/ai/WorkspaceAiPanel.js";
import { preserveReplacedLine } from "../features/editor/alternativeAdoption.js";
import { adoptAiText } from "../features/ai/aiController.js";
import {
  addAllusionReference,
  answerQuestion,
  selectDirection,
  touchCreationContext
} from "../features/brief/creationContext.js";
import {
  applyContextEvolution,
  appendCreationInterpretation,
  buildInterpretationPromptView,
  buildQuestionPromptView,
  recoverInterruptedInterpretations,
  updateInterpretationStatus
} from "../features/brief/contextEvolution.js";
import {
  contextLinesVersion,
  isUnsupportedContextEvolution,
  requestContextEvolution
} from "../features/brief/contextEvolutionClient.js";
import type { AllusionRecommendation } from "../features/brief/allusionRecommendations.js";
import {
  applyFormChange,
  applyRhymeChange,
  changeForm,
  previewRhymeChange,
  type ChangePreview
} from "../features/editor/formChange.js";
import { markGlobalAnalysisSynced } from "../features/editor/contextSync.js";
import type {
  LineLockChange,
  LineTextChange
} from "../features/editor/PoemGrid.js";

const formTargetLabels: Record<Form, string> = {
  wujue: "五绝",
  qijue: "七绝",
  wulv: "五律",
  qilv: "七律"
};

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

function withOriginalInput(brief: CreationBrief, input: string): CreationBrief {
  return brief.rawInputs.some((saved) => saved.trim() === input)
    ? brief
    : { ...brief, rawInputs: [...brief.rawInputs, input] };
}

interface UseWorkspaceOperationsOptions {
  project: PoemProject | null;
  latestProjectRef: MutableRefObject<PoemProject | null>;
  changePreview: ChangePreview | null;
  formTarget: Form;
  rhymeTarget: RhymeBook;
  commitProject: (project: PoemProject) => void;
  queueProjectSave: (
    project: PoemProject,
    successMessage: string,
    adoption?: boolean
  ) => Promise<void>;
  reportSaveError: (message: string) => void;
  setChangePreview: (preview: ChangePreview | null) => void;
}

export function useWorkspaceOperations({
  project,
  latestProjectRef,
  changePreview,
  formTarget,
  rhymeTarget,
  commitProject,
  queueProjectSave,
  reportSaveError,
  setChangePreview
}: UseWorkspaceOperationsOptions) {
  const [contextEvolutionLoading, setContextEvolutionLoading] =
    useState(false);
  const [contextEvolutionError, setContextEvolutionError] =
    useState<string | null>(null);
  const [contextEvolutionNotice, setContextEvolutionNotice] =
    useState<string | null>(null);
  const contextEvolutionAbortRef = useRef<AbortController | null>(null);
  const recoveredPendingRef = useRef(new Set<string>());

  useEffect(
    () => () => {
      contextEvolutionAbortRef.current?.abort();
    },
    []
  );

  useEffect(() => {
    const current = latestProjectRef.current;
    const context = current?.creationContext;
    if (
      !current ||
      !context ||
      recoveredPendingRef.current.has(current.id) ||
      !context.interpretations?.some((item) => item.status === "pending")
    ) {
      return;
    }
    recoveredPendingRef.current.add(current.id);
    const recovered = recoverInterruptedInterpretations(context);
    const updated = {
      ...current,
      creationContext: recovered,
      updatedAt: recovered.updatedAt
    };
    commitProject(updated);
    void queueProjectSave(
      updated,
      "上次未完成的上下文更新已标记为失败。"
    ).catch(() => undefined);
  }, [commitProject, latestProjectRef, project, queueProjectSave]);

  function sameTargets(
    left: ContextUpdateTarget[],
    right: ContextUpdateTarget[]
  ): boolean {
    return (
      left.length === right.length &&
      left.every((target) => right.includes(target))
    );
  }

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
            creationContext: touchCreationContext(project.creationContext, now)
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
    const current = latestProjectRef.current;
    if (!current || creationContext === current.creationContext) {
      return;
    }
    const updated: PoemProject = {
      ...current,
      creationContext,
      updatedAt: creationContext.updatedAt
    };
    commitProject(updated);
    void queueProjectSave(updated, successMessage).catch(() => undefined);
  }

  async function evolveWorkspaceContext(
    targets: ContextUpdateTarget[],
    text?: string,
    openingQuestionId?: string
  ): Promise<boolean> {
    const startingProject = latestProjectRef.current;
    if (
      !startingProject ||
      !startingProject.creationContext ||
      contextEvolutionAbortRef.current
    ) {
      return false;
    }
    const note = text?.trim() ?? "";
    const now = new Date().toISOString();
    const storedContext = startingProject.creationContext;
    const opening = openingQuestionId
      ? storedContext.questions.find((item) => item.id === openingQuestionId)
      : undefined;
    const startingContext = opening && note && opening.answer !== note
      ? answerQuestion(storedContext, opening.id, note, now)
      : storedContext;
    const startingBrief = opening && note
      ? withOriginalInput(startingProject.brief, note)
      : startingProject.brief;
    let requestId: string = crypto.randomUUID();
    let interpretationId: string | undefined;
    let nextContext = startingContext;
    const controller = new AbortController();

    if (targets.length > 0) {
      contextEvolutionAbortRef.current = controller;
      setContextEvolutionLoading(true);
      setContextEvolutionError(null);
      setContextEvolutionNotice(null);
    }

    if (note) {
      const retryable = [...(startingContext.interpretations ?? [])]
        .reverse()
        .find(
          (item) =>
            item.status === "failed" &&
            item.text === note &&
            sameTargets(item.updateTargets, targets)
        );
      if (retryable) {
        requestId = retryable.requestId ?? requestId;
        interpretationId = retryable.id;
        nextContext = updateInterpretationStatus(
          startingContext,
          retryable.id,
          "pending",
          { requestId }
        );
      } else {
        nextContext = appendCreationInterpretation(startingContext, {
          text: note,
          updateTargets: targets,
          ...(targets.length > 0 ? { requestId } : {}),
          now
        });
        interpretationId = nextContext.interpretations?.at(-1)?.id;
      }
      const pendingProject = {
        ...startingProject,
        brief: startingBrief,
        creationContext: nextContext,
        updatedAt: now
      };
      commitProject(pendingProject);
      try {
        await queueProjectSave(pendingProject, "补充理解已保存。");
      } catch {
        if (contextEvolutionAbortRef.current === controller) {
          contextEvolutionAbortRef.current = null;
          setContextEvolutionLoading(false);
        }
        reportSaveError("补充理解保存失败。");
        return false;
      }
    }

    if (targets.length === 0) {
      setContextEvolutionError(null);
      setContextEvolutionNotice("补充理解已保存，未调用 AI。");
      return true;
    }

    const questionView = buildQuestionPromptView(nextContext);
    const interpretationView = buildInterpretationPromptView(nextContext);
    const selectedDirection = nextContext.directions.find(
      (direction) => direction.status === "selected"
    );
    const linesVersion = contextLinesVersion(
      startingProject.lines.map((line) => line.text)
    );

    try {
      controller.signal.throwIfAborted();
      const response = await requestContextEvolution(
        {
          requestId,
          projectId: startingProject.id,
          contextRevision: nextContext.revision,
          linesVersion,
          targets,
          ...(note ? { note } : {}),
          ...(targets.includes("questions")
            ? { questionMode: "deepen" as const }
            : {}),
          seed: nextContext.seed,
          brief: { ...startingBrief },
          form: startingProject.form?.type ?? null,
          rhymeBook: startingProject.form?.rhymeBook ?? null,
          lines: startingProject.lines.map((line) => line.text),
          questionPromptView: questionView.items,
          omittedQuestionCount: questionView.omittedCount,
          directions: nextContext.directions,
          selectedDirectionId: selectedDirection?.id ?? null,
          skeleton: nextContext.skeleton,
          interpretationPromptView: interpretationView.items,
          omittedInterpretationCount: interpretationView.omittedCount
        },
        { signal: controller.signal }
      );
      if (controller.signal.aborted) {
        return false;
      }
      const current = latestProjectRef.current;
      if (
        !current?.creationContext ||
        current.creationContext.revision !== nextContext.revision ||
        contextLinesVersion(current.lines.map((line) => line.text)) !==
          linesVersion
      ) {
        throw new Error("正文或上下文已变化，请重新提交。");
      }
      const updatedContext = applyContextEvolution(
        current.creationContext,
        { requestId, interpretationId, targets },
        response,
        new Date().toISOString()
      );
      if (updatedContext === current.creationContext) {
        throw new Error("AI 返回的上下文结果不完整。");
      }
      const updatedProject: PoemProject = {
        ...current,
        creationContext: updatedContext,
        updatedAt: updatedContext.updatedAt
      };
      commitProject(updatedProject);
      await queueProjectSave(updatedProject, "创作上下文已更新。");
      setContextEvolutionNotice("创作上下文已更新。");
      return true;
    } catch (evolutionError) {
      const aborted =
        controller.signal.aborted ||
        (evolutionError instanceof Error &&
          evolutionError.name === "AbortError");
      const current = latestProjectRef.current ?? startingProject;
      if (interpretationId && current.creationContext) {
        const failedContext = updateInterpretationStatus(
          current.creationContext,
          interpretationId,
          aborted ? "cancelled" : "failed",
          {
            appliedTargets: [],
            error: aborted
              ? "上下文更新已取消。"
              : isUnsupportedContextEvolution(evolutionError)
                ? "当前后台版本尚未支持上下文演进。"
                : evolutionError instanceof Error
                  ? evolutionError.message
                  : "上下文更新失败。"
          }
        );
        const failedProject = {
          ...current,
          creationContext: failedContext,
          updatedAt: failedContext.updatedAt
        };
        commitProject(failedProject);
        void queueProjectSave(failedProject, "上下文更新状态已保存。").catch(
          () => undefined
        );
      }
      setContextEvolutionError(
        aborted
          ? "上下文更新已取消。"
          : isUnsupportedContextEvolution(evolutionError)
            ? "当前后台版本尚未支持上下文演进；补充理解已本地保存。"
            : evolutionError instanceof Error
              ? evolutionError.message
              : "上下文更新失败。"
      );
      return false;
    } finally {
      if (contextEvolutionAbortRef.current === controller) {
        contextEvolutionAbortRef.current = null;
        setContextEvolutionLoading(false);
      }
    }
  }

  function submitContextInterpretation(
    text: string,
    targets: ContextUpdateTarget[]
  ): Promise<boolean> {
    return evolveWorkspaceContext(targets, text);
  }

  async function continueContextQuestions(): Promise<void> {
    await evolveWorkspaceContext(["questions"]);
  }

  function askOpeningQuestions(questionId: string, thought: string): Promise<boolean> {
    return evolveWorkspaceContext(["questions"], thought, questionId);
  }

  function saveOpeningThought(questionId: string, thought: string): void {
    const current = latestProjectRef.current;
    const note = thought.trim();
    if (!current?.creationContext || !note) return;
    const updatedAt = new Date().toISOString();
    const brief = withOriginalInput(current.brief, note);
    const context = current.creationContext;
    const question = context.questions.find((item) => item.id === questionId);
    if (!question || (brief === current.brief && question.answer === note)) return;
    const updated = {
      ...current,
      brief,
      creationContext: answerQuestion(context, questionId, note, updatedAt),
      updatedAt
    };
    commitProject(updated);
    void queueProjectSave(updated, "原始题意已保存。").catch(() => undefined);
  }

  async function refreshContextDirections(): Promise<void> {
    await evolveWorkspaceContext(["directions"]);
  }

  async function regenerateContextSkeleton(): Promise<void> {
    await evolveWorkspaceContext(["skeleton"]);
  }

  function cancelContextEvolution(): void {
    contextEvolutionAbortRef.current?.abort();
  }

  function answerContextQuestion(questionId: string, answer: string | null): void {
    const context = latestProjectRef.current?.creationContext;
    if (!context) {
      return;
    }
    persistCreationContext(
      answerQuestion(
        context,
        questionId,
        answer,
        new Date().toISOString()
      ),
      answer === null ? "已跳过这一问。" : "问题答案已保存。"
    );
  }

  function selectContextDirection(directionId: string): void {
    if (!project?.creationContext) {
      return;
    }
    persistCreationContext(
      selectDirection(
        project.creationContext,
        directionId,
        project.form?.type ?? null,
        new Date().toISOString()
      ),
      "创作方向已保存。"
    );
  }

  function pinAllusionRecommendation(
    recommendation: AllusionRecommendation
  ): void {
    if (!project?.creationContext) {
      return;
    }
    persistCreationContext(
      addAllusionReference(
        project.creationContext,
        recommendation.allusion,
        recommendation.reason,
        new Date().toISOString()
      ),
      "典故已固定到创作上下文。"
    );
  }

  function rejectAllusionRecommendation(
    recommendation: AllusionRecommendation
  ): void {
    if (!project?.creationContext) {
      return;
    }
    persistCreationContext(
      addAllusionReference(
        project.creationContext,
        recommendation.allusion,
        recommendation.reason,
        new Date().toISOString(),
        "rejected"
      ),
      "已记录不再推荐这条典故。"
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
      reportSaveError("简报保存失败，当前内容仍保留在页面中。");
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
      const updated = advanceCreationStage(
        {
          ...project,
          lines: nextLines,
          updatedAt: now
        },
        now
      );
      commitProject(updated);
      void queueProjectSave(updated, "正文已自动保存。").catch(() => undefined);
    } catch (error) {
      reportSaveError(
        error instanceof Error ? error.message : "这句内容无法修改。"
      );
    }
  }

  function updateLocks(changes: LineLockChange[]): void {
    if (!project) {
      return;
    }
    const locksById = new Map(
      changes.map((change) => [change.lineId, change.locks])
    );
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
    if (project) {
      setChangePreview(changeForm(project, formTarget));
    }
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
        `已按${formTargetLabels[formTarget]}开始写作。`
      );
    } catch (error) {
      reportSaveError(
        error instanceof Error ? error.message : "诗体未能启用。"
      );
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

  async function confirmChange(
    confirmedConflictIds: string[] = []
  ): Promise<void> {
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
        changePreview.kind === "form"
          ? "诗体已切换并保存快照。"
          : "韵书已切换并保存快照。"
      );
    } catch (error) {
      reportSaveError(
        error instanceof Error ? error.message : "这次转换没有完成。"
      );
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
      const updated = preserveReplacedLine(
        project, result.project, request.lineIndex,
        new Date().toISOString()
      );
      await queueProjectSave(
        updated,
        `已采用到第 ${request.lineIndex + 1} 句。`,
        true
      );
      if (latestProjectRef.current !== project) return false;
      commitProject(updated);
      return true;
    } catch (error) {
      reportSaveError(
        error instanceof Error ? error.message : "AI 文本未能采用。"
      );
      return false;
    }
  }

  function syncGlobalAnalysis(
    kind: "drafts" | "critique",
    bodyRevision: number,
    contextRevision: number
  ): void {
    const current = latestProjectRef.current;
    const context = current?.creationContext;
    if (
      !current ||
      !context ||
      (context.bodyRevision ?? 0) !== bodyRevision ||
      context.revision !== contextRevision
    ) {
      return;
    }
    const nextContext = markGlobalAnalysisSynced(
      context,
      kind,
      new Date().toISOString(),
      bodyRevision,
      contextRevision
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

  return {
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
    pinAllusionRecommendation,
    rejectAllusionRecommendation,
    saveBrief,
    updateTitle,
    updateLines,
    updateLocks,
    handleFormAction,
    previewRhymeBookChange,
    confirmChange,
    adoptAi,
    syncGlobalAnalysis
  };
}
