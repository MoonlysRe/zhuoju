import type { PoemProject, TextRange } from "@zhuoju/poetry-core";

import { LineSourceInspector } from "../editor/LineSourceInspector.js";
import type { AiAdoptionRequest } from "./aiAssistantTypes.js";
import { CandidatePanel } from "./CandidatePanel.js";
import { CritiquePanel } from "./CritiquePanel.js";
import { DraftComparePanel } from "./DraftComparePanel.js";
import { useWorkspaceAi } from "./useWorkspaceAi.js";

export type { AiAdoptionRequest } from "./aiAssistantTypes.js";

interface WorkspaceAiPanelProps {
  project: PoemProject;
  targetLineIndex: number;
  selection?: TextRange | undefined;
  onTrial?: (request: AiAdoptionRequest) => void;
  onAdopt: (request: AiAdoptionRequest) => Promise<boolean>;
  fetchImpl?: typeof fetch;
  open?: boolean;
  onUndoAdoption?: (() => void) | undefined;
  onClose?: (() => void) | undefined;
  onOpenSettings?: (() => void) | undefined;
  onTargetLineChange?: ((lineIndex: number) => void) | undefined;
  onGlobalAnalysisSynced?:
    | ((
        kind: "drafts" | "critique",
        bodyRevision: number,
        contextRevision: number
      ) => void)
    | undefined;
}

export function WorkspaceAiPanel({
  project,
  targetLineIndex,
  selection,
  onTrial,
  onAdopt,
  fetchImpl = fetch,
  open = true,
  onClose,
  onUndoAdoption,
  onOpenSettings,
  onTargetLineChange,
  onGlobalAnalysisSynced
}: WorkspaceAiPanelProps) {
  const {
    candidateRequest,
    candidates,
    drafts,
    critique,
    error,
    cancelNotice,
    loadingAction,
    elapsedSeconds,
    setActiveResult,
    resultsStale,
    contextCompatibilityNotice,
    avoidRoutesCompatibilityNotice,
    configurationState,
    targetLine,
    globalAnalysisState,
    ignoredCandidateConstraints,
    validationRequest,
    candidateRangeFullyLocked,
    candidateRangeAdjusted,
    candidateRange,
    candidateText,
    rankedCandidates,
    displayedResult,
    loading,
    requestCandidates,
    requestDrafts,
    requestCritique,
    cancelRequest,
    rejectDirection,
    restoreDirections,
    adoptDraft,
    adoptCandidate
  } = useWorkspaceAi({
    project,
    targetLineIndex,
    selection,
    onAdopt,
    fetchImpl,
    open,
    onTargetLineChange,
    onGlobalAnalysisSynced
  });

  return (
    <aside className="workspace-ai-panel" aria-label="AI 辅助" hidden={!open}>
      <div className="workspace-ai-heading">
        <div>
          <h2>材料与 AI</h2>
          <p className="ai-target-line" aria-live="polite">
            当前处理：第 {targetLineIndex + 1} 句
            {targetLine ? `“${targetLine.text || "空白句"}”` : ""}
          </p>
        </div>
        {onClose ? (
          <button
            aria-label="关闭 AI 助手"
            className="secondary-action button-reset"
            onClick={onClose}
            type="button"
          >
            关闭
          </button>
        ) : null}
      </div>
      {onUndoAdoption && (
        <button type="button" className="text-action" onClick={onUndoAdoption}>撤销本次采用</button>
      )}
      {ignoredCandidateConstraints.length > 0 ? (
        <p className="ai-constraint-note">
          描述性要求仅用于构思，不逐字校验
        </p>
      ) : null}
      {contextCompatibilityNotice ? (
        <p className="ai-constraint-note">
          当前后台版本尚未接收创作上下文；本次仅按简报、当前诗句和限制项生成。
        </p>
      ) : null}
      {avoidRoutesCompatibilityNotice ? (
        <p className="ai-constraint-note">
          当前后台版本尚未接收减少方向；本次候选未按已减少方向生成，仍可能包含这些方向。
        </p>
      ) : null}
      {configurationState === "checking" ? (
        <p role="status">正在检查 DeepSeek 配置…</p>
      ) : configurationState === "configured" ? (
        <p role="status">DeepSeek 已配置</p>
      ) : configurationState === "unconfigured" ? (
        <p role="alert">
          AI 尚未配置。
          {onOpenSettings ? (
            <button className="text-action" onClick={onOpenSettings} type="button">
              打开设置
            </button>
          ) : (
            <a className="text-action" href="/settings">
              打开设置
            </a>
          )}
        </p>
      ) : (
        <p role="alert">
          暂时无法确认 AI 配置状态。
          {onOpenSettings ? (
            <button className="text-action" onClick={onOpenSettings} type="button">
              打开设置
            </button>
          ) : (
            <a className="text-action" href="/settings">
              打开设置
            </a>
          )}
        </p>
      )}
      {targetLine?.text ? (
        <>
          <p className="ai-range-note">
            {candidateRangeFullyLocked
              ? "候选范围：本句已全部锁定"
              : candidateRange
                ? `候选范围：第 ${candidateRange.start + 1}–${candidateRange.end} 字“${candidateText}”`
                : "候选范围：整句"}
          </p>
          {candidateRangeAdjusted ? (
            <p className="ai-range-note">
              当前选区已锁定，已自动改为最近的未锁定部分。
            </p>
          ) : null}
        </>
      ) : null}
      {project.creationContext ? (
        <p className="ai-context-basis">
          正文第 {project.creationContext.bodyRevision ?? 0} 版 ·{" "}
          {globalAnalysisState === "current"
            ? "全局分析已同步"
            : globalAnalysisState === "stale"
              ? "正文已变化，全局分析需要重新生成"
              : "尚未生成全局分析，点击初稿或鉴赏后同步"}
        </p>
      ) : null}
      <div className="ai-actions">
        <button
          className="secondary-action button-reset"
          disabled={
            loading ||
            configurationState !== "configured" ||
            candidateRangeFullyLocked
          }
          onClick={() => void requestCandidates()}
          type="button"
        >
          {loadingAction === "candidates" ? "正在生成局部候选…" : "请求局部候选"}
        </button>
        <button
          className="secondary-action button-reset"
          disabled={loading || configurationState !== "configured"}
          onClick={() => void requestDrafts()}
          type="button"
        >
          {loadingAction === "drafts" ? "正在生成三份初稿…" : "生成三份初稿"}
        </button>
        <button
          className="secondary-action button-reset"
          disabled={loading || configurationState !== "configured"}
          onClick={() => void requestCritique()}
          type="button"
        >
          {loadingAction === "critique" ? "正在生成整体鉴赏…" : "整体鉴赏"}
        </button>
        {loading ? (
          <button
            className="secondary-action button-reset ai-cancel-action"
            onClick={cancelRequest}
            type="button"
          >
            取消请求
          </button>
        ) : null}
      </div>
      {candidateRangeFullyLocked ? (
        <p className="ai-constraint-note" role="status">
          当前句已全部锁定，请先解除任意锁定再请求局部候选。
        </p>
      ) : null}
      {loading ? (
        <p className="ai-progress" role="status" aria-live="polite">
          DeepSeek 正在生成，已等待 {elapsedSeconds} 秒。
          {elapsedSeconds >= 10 ? " 响应较慢，仍可取消。" : ""}
        </p>
      ) : null}
      {cancelNotice ? (
        <p className="ai-cancel-note" role="status">
          {cancelNotice}
        </p>
      ) : null}
      {error && !candidateRangeFullyLocked ? (
        <p role="alert">{error}</p>
      ) : null}

      {displayedResult ? (
        <div className="ai-result-tabs" role="tablist" aria-label="AI 结果">
          {candidates.length > 0 ? (
            <button
              aria-selected={displayedResult === "candidates"}
              onClick={() => setActiveResult("candidates")}
              role="tab"
              type="button"
            >
              局部候选
            </button>
          ) : null}
          {drafts.length > 0 ? (
            <button
              aria-selected={displayedResult === "drafts"}
              onClick={() => setActiveResult("drafts")}
              role="tab"
              type="button"
            >
              三份初稿
            </button>
          ) : null}
          {critique ? (
            <button
              aria-selected={displayedResult === "critique"}
              onClick={() => setActiveResult("critique")}
              role="tab"
              type="button"
            >
              整体鉴赏
            </button>
          ) : null}
        </div>
      ) : null}
      {candidates.length > 0 ? (
        <div hidden={displayedResult !== "candidates"}>
          <CandidatePanel
            project={project}
            lineIndex={targetLineIndex}
            range={candidateRange}
            request={validationRequest}
            candidates={rankedCandidates}
            sources={project.sourcesUsed}
            onRejectDirection={rejectDirection}
            onRestoreDirections={restoreDirections}
            onTrial={onTrial ? candidate => {
              const request = candidateRequest(candidate);
              if (request) onTrial(request);
            } : undefined}
            onAdopt={adoptCandidate}
          />
        </div>
      ) : null}
      {drafts.length > 0 ? (
        <div hidden={displayedResult !== "drafts"}>
          {resultsStale ? (
            <p className="ai-stale-note" role="status">
              正文或创作上下文已经变化，当前结果可能已过期；继续采用前请确认文本。
            </p>
          ) : null}
          <DraftComparePanel currentLines={project.lines.map((line) => line.text)} variants={drafts} onAdoptLine={adoptDraft} />
        </div>
      ) : null}
      {critique ? (
        <div hidden={displayedResult !== "critique"}>
          {resultsStale ? (
            <p className="ai-stale-note" role="status">
              正文或创作上下文已经变化，这份鉴赏可能已过期；请重新生成后再据此修改。
            </p>
          ) : null}
          <CritiquePanel report={critique} />
        </div>
      ) : null}
      <LineSourceInspector project={project} lineIndex={targetLineIndex} />
    </aside>
  );
}
