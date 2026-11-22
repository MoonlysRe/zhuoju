import type { MutableRefObject } from "react";

import {
  advanceCreationStage,
  initializeMeterRhymeBooks,
  updateLineText,
  type CreationBrief,
  type CreationContext,
  type Form,
  type PoemProject,
  type RhymeBook
} from "@zhuoju/poetry-core";

import type { AiAdoptionRequest } from "../features/ai/WorkspaceAiPanel.js";
import { adoptAiText } from "../features/ai/aiController.js";
import {
  addAllusionReference,
  answerQuestion,
  selectDirection,
  touchCreationContext
} from "../features/brief/creationContext.js";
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

interface UseWorkspaceOperationsOptions {
  project: PoemProject | null;
  latestProjectRef: MutableRefObject<PoemProject | null>;
  changePreview: ChangePreview | null;
  formTarget: Form;
  rhymeTarget: RhymeBook;
  commitProject: (project: PoemProject) => void;
  queueProjectSave: (
    project: PoemProject,
    successMessage: string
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
    persistCreationContext(
      answerQuestion(
        project.creationContext,
        questionId,
        answer,
        new Date().toISOString()
      ),
      "问题答案已保存。"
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
      const updated = advanceCreationStage(
        result.project,
        new Date().toISOString()
      );
      await queueProjectSave(
        updated,
        request.mode === "rewrite" ? "AI 后改写已采用。" : "AI 候选已采用。"
      );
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
    selectContextDirection,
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
