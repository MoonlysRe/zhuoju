import { useEffect, useRef, useState } from "react";

import type {
  AiPromptSnapshot,
  PoemProject,
  TextRange
} from "@zhuoju/poetry-core";

import { LineSourceInspector } from "../editor/LineSourceInspector.js";
import { getGlobalAnalysisState } from "../editor/contextSync.js";
import { humanizeAiErrorMessage } from "./aiErrorMessages.js";
import { CandidatePanel } from "./CandidatePanel.js";
import { buildAiCreationContextSnapshot } from "./creationContextSnapshot.js";
import type {
  CandidateItem,
  CandidateValidationRequest
} from "./candidateValidation.js";
import { CritiquePanel, type CritiqueReport } from "./CritiquePanel.js";
import {
  DraftComparePanel,
  type DraftLineAdoption,
  type DraftVariant
} from "./DraftComparePanel.js";
import { literalPoemConstraints } from "./poemConstraints.js";
import { projectSessionPreferences } from "./sessionPreference.js";

export interface AiAdoptionRequest {
  lineIndex: number;
  text: string;
  start?: number;
  end?: number;
  mode: "adopt" | "rewrite";
  provider: string;
  model: string;
  evidenceIds?: string[] | undefined;
  promptSnapshot: AiPromptSnapshot;
}

interface WorkspaceAiPanelProps {
  project: PoemProject;
  targetLineIndex: number;
  selection?: TextRange | undefined;
  onAdopt: (request: AiAdoptionRequest) => Promise<boolean>;
  fetchImpl?: typeof fetch;
  open?: boolean;
  onClose?: (() => void) | undefined;
  onOpenSettings?: (() => void) | undefined;
  onTargetLineChange?: ((lineIndex: number) => void) | undefined;
  onGlobalAnalysisSynced?:
    | ((kind: "drafts" | "critique", bodyRevision: number) => void)
    | undefined;
}

interface CandidateResponse {
  candidates: CandidateItem[];
}

interface DraftResponse {
  variants: DraftVariant[];
}

type AiAction = "candidates" | "drafts" | "critique";
type ConfigurationState =
  | "checking"
  | "configured"
  | "unconfigured"
  | "error";
type CompatibilityField = "creationContext" | "avoidRoutes";

const compatibilityFields: CompatibilityField[] = [
  "creationContext",
  "avoidRoutes"
];

const formLineLengths = {
  wujue: 5,
  qijue: 7,
  wulv: 5,
  qilv: 7
} as const;

function hashPromptSeed(seed: string): string {
  const bytes = new TextEncoder().encode(seed);
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  let hash = 0xcbf29ce484222325n;

  for (const byte of bytes) {
    hash ^= BigInt(byte);
    hash = (hash * prime) & mask;
  }

  return `fnv1a64:${hash.toString(16).padStart(16, "0")}`;
}

function normalizeSelection(
  selection: TextRange | undefined,
  textLength: number
): TextRange | null {
  if (
    !selection ||
    !Number.isInteger(selection.start) ||
    !Number.isInteger(selection.end) ||
    selection.start < 0 ||
    selection.end > textLength ||
    selection.end <= selection.start
  ) {
    return null;
  }
  return selection;
}

function candidateLevelForSelection(
  lineText: string,
  selection: TextRange | null
): CandidateValidationRequest["level"] {
  if (!selection) {
    return "line";
  }
  if (
    lineText.length > 0 &&
    selection.start === 0 &&
    selection.end === lineText.length
  ) {
    return "line";
  }
  return selection.end - selection.start === 1 ? "character" : "word";
}

export function WorkspaceAiPanel({
  project,
  targetLineIndex,
  selection,
  onAdopt,
  fetchImpl = fetch,
  open = true,
  onClose,
  onOpenSettings,
  onTargetLineChange,
  onGlobalAnalysisSynced
}: WorkspaceAiPanelProps) {
  const [candidates, setCandidates] = useState<CandidateItem[]>([]);
  const [drafts, setDrafts] = useState<DraftVariant[]>([]);
  const [critique, setCritique] = useState<CritiqueReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cancelNotice, setCancelNotice] = useState<string | null>(null);
  const [loadingAction, setLoadingAction] = useState<AiAction | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [activeResult, setActiveResult] = useState<AiAction | null>(null);
  const [resultsStale, setResultsStale] = useState(false);
  const [contextCompatibilityNotice, setContextCompatibilityNotice] =
    useState(false);
  const [avoidRoutesCompatibilityNotice, setAvoidRoutesCompatibilityNotice] =
    useState(false);
  const [configurationState, setConfigurationState] =
    useState<ConfigurationState>("checking");
  const [configuredModel, setConfiguredModel] = useState<string | null>(null);
  const abortController = useRef<AbortController | null>(null);
  const previousResultSignature = useRef("");
  const latestResultSignature = useRef("");
  const loading = loadingAction !== null;
  const targetLine = project.lines[targetLineIndex];
  const contentSignature = project.lines.map((line) => line.text).join("\u0000");
  const creationContextSnapshot = buildAiCreationContextSnapshot(project);
  const resultSignature = JSON.stringify([
    contentSignature,
    creationContextSnapshot
      ? { ...creationContextSnapshot, revision: 0 }
      : null
  ]);
  latestResultSignature.current = resultSignature;
  const globalAnalysisState = project.creationContext
    ? getGlobalAnalysisState(project.creationContext)
    : null;
  const promptSnapshot: AiPromptSnapshot = {
    schemaVersion: 1,
    revision: project.creationContext?.revision ?? 0,
    seedHash: hashPromptSeed(project.creationContext?.seed ?? ""),
    briefTheme: project.brief.theme?.trim() ?? ""
  };
  const lineLayoutLength = targetLine?.tonePattern.length ?? 7;
  const selectionRange = normalizeSelection(selection, targetLine?.text.length ?? 0);
  const selectionSignature = selectionRange
    ? `${selectionRange.start}:${selectionRange.end}`
    : "whole-line";
  const candidateLevel = candidateLevelForSelection(
    targetLine?.text ?? "",
    selectionRange
  );
  const candidateText = selectionRange
    ? targetLine!.text.slice(selectionRange.start, selectionRange.end)
    : targetLine?.text ?? "";
  const candidateLocks: CandidateValidationRequest["locks"] = selectionRange
    ? (targetLine?.locks ?? []).flatMap((lock) => {
        const start = Math.max(lock.start, selectionRange.start);
        const end = Math.min(lock.end, selectionRange.end);
        return end > start
          ? [{
              start: start - selectionRange.start,
              end: end - selectionRange.start,
              level: lock.level
            }]
          : [];
      })
    : targetLine?.locks ?? [];
  const expectedLength =
    candidateLevel === "line" ? lineLayoutLength : candidateText.length;
  const candidateMustInclude = literalPoemConstraints(
    project.brief.mustInclude,
    expectedLength
  );
  const candidateForbidden = literalPoemConstraints(
    project.brief.forbidden,
    expectedLength
  );
  const draftLineLength = project.form
    ? formLineLengths[project.form.type]
    : 7;
  const draftMustInclude = literalPoemConstraints(
    project.brief.mustInclude,
    draftLineLength
  );
  const draftForbidden = literalPoemConstraints(
    project.brief.forbidden,
    draftLineLength
  );
  const ignoredCandidateConstraints = [
    ...project.brief.mustInclude.filter(
      (constraint) => !candidateMustInclude.includes(constraint.trim())
    ),
    ...project.brief.forbidden.filter(
      (constraint) => !candidateForbidden.includes(constraint.trim())
    )
  ];
  const validationRequest: CandidateValidationRequest = {
    level: candidateLevel,
    expectedLength,
    currentText: candidateText,
    locks: candidateLocks,
    mustInclude: candidateMustInclude,
    forbidden: candidateForbidden,
    ignoredConstraints: ignoredCandidateConstraints
  };
  const rankedCandidates = projectSessionPreferences
    .rank(
      project.id,
      candidates.map((candidate) => ({
        ...candidate,
        tags: [candidate.route]
      }))
    )
    .map((candidate) => ({
      text: candidate.text,
      route: candidate.route,
      reason: candidate.reason,
      constraintState: candidate.constraintState,
      evidenceIds: candidate.evidenceIds,
      isAiAssociation: candidate.isAiAssociation
    }));
  const rejectedCandidateRoutes =
    projectSessionPreferences.rejectedRoutes(project.id);
  const displayedResult =
    activeResult ??
    (candidates.length > 0
      ? "candidates"
      : drafts.length > 0
        ? "drafts"
        : critique
          ? "critique"
          : null);

  useEffect(() => {
    const hadPendingRequest = abortController.current !== null;
    abortController.current?.abort();
    abortController.current = null;
    setCandidates([]);
    setActiveResult((current) =>
      current === "candidates" ? null : current
    );
    setError(null);
    setLoadingAction(null);
    if (hadPendingRequest) {
      setCancelNotice("已切换当前句，原 AI 请求已取消。");
    }
  }, [selectionSignature, targetLineIndex]);

  useEffect(() => {
    const hadPendingRequest = abortController.current !== null;
    abortController.current?.abort();
    abortController.current = null;
    setCandidates([]);
    if (
      previousResultSignature.current &&
      previousResultSignature.current !== resultSignature
    ) {
      setResultsStale(true);
      if (hadPendingRequest) {
        setCancelNotice("正文或创作上下文已变化，原 AI 请求已取消。");
      }
    }
    previousResultSignature.current = resultSignature;
    setActiveResult((current) =>
      current === "candidates" ? null : current
    );
    setError(null);
    setLoadingAction(null);
  }, [resultSignature]);

  useEffect(() => {
    if (!loading) {
      setElapsedSeconds(0);
      return;
    }
    setElapsedSeconds(0);
    const timer = window.setInterval(
      () => setElapsedSeconds((seconds) => seconds + 1),
      1_000
    );
    return () => window.clearInterval(timer);
  }, [loading]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const controller = new AbortController();
    setConfigurationState("checking");
    setConfiguredModel(null);
    fetchImpl("/v1/assistant/config", {
      headers: { Accept: "application/json" },
      signal: controller.signal
    })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error("配置状态不可用");
        }
        const payload = (await response.json()) as {
          data?: {
            configured?: boolean;
            model?: string;
          };
        };
        const configured = payload.data?.configured === true;
        const model =
          typeof payload.data?.model === "string"
            ? payload.data.model.trim()
            : "";
        if (configured && !model) {
          throw new Error("配置状态缺少模型");
        }
        setConfiguredModel(configured ? model : null);
        setConfigurationState(configured ? "configured" : "unconfigured");
      })
      .catch((configError: unknown) => {
        if (
          controller.signal.aborted ||
          (typeof configError === "object" &&
            configError !== null &&
            "name" in configError &&
            configError.name === "AbortError")
        ) {
          return;
        }
        setConfigurationState("error");
        setConfiguredModel(null);
      });
    return () => controller.abort();
  }, [fetchImpl, open]);

  async function request<T>(
    path: string,
    body: Record<string, unknown>,
    signal: AbortSignal,
    fallbackFields: Set<CompatibilityField> = new Set(compatibilityFields)
  ): Promise<T> {
    const response = await fetchImpl(path, {
      method: "POST",
      signal,
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body)
    });
    if (!response.ok) {
      let message = `AI 请求失败（${response.status}）。`;
      let payload: {
        error?: {
          message?: string;
        };
      } = {};
      try {
        payload = (await response.json()) as typeof payload;
        if (payload.error?.message?.trim()) {
          message = humanizeAiErrorMessage(payload.error.message);
        }
      } catch {
        // Non-JSON errors keep the status-only fallback.
      }
      const rejectedField =
        response.status === 422
          ? compatibilityFields.find(
              (field) =>
                fallbackFields.has(field) &&
                field in body &&
                JSON.stringify(payload).includes(field)
            )
          : undefined;
      if (rejectedField) {
        const legacyBody = { ...body };
        delete legacyBody[rejectedField];
        if (rejectedField === "creationContext") {
          setContextCompatibilityNotice(true);
        } else {
          setAvoidRoutesCompatibilityNotice(true);
        }
        const remainingFallbacks = new Set(fallbackFields);
        remainingFallbacks.delete(rejectedField);
        return request(path, legacyBody, signal, remainingFallbacks);
      }
      throw new Error(message);
    }
    if ("creationContext" in body) {
      setContextCompatibilityNotice(false);
    }
    if ("avoidRoutes" in body) {
      setAvoidRoutesCompatibilityNotice(false);
    }
    const payload = (await response.json()) as { data: T };
    return payload.data;
  }

  async function runAction(
    actionName: AiAction,
    action: (signal: AbortSignal) => Promise<void>
  ): Promise<void> {
    if (configurationState !== "configured") {
      setError("DeepSeek 尚未配置。请先到设置页填写并保存 API Key。");
      return;
    }
    if (!project.form || !targetLine) {
      setError("请先确认诗体并选择要修改的句子。");
      return;
    }
    const controller = new AbortController();
    abortController.current = controller;
    setLoadingAction(actionName);
    setError(null);
    setCancelNotice(null);
    try {
      await action(controller.signal);
    } catch (requestError) {
      if (controller.signal.aborted && abortController.current !== controller) {
        return;
      }
      const isAbort =
        typeof requestError === "object" &&
        requestError !== null &&
        "name" in requestError &&
        requestError.name === "AbortError";
      setError(
        isAbort
          ? "请求已取消，诗稿没有变化。"
          : requestError instanceof Error
            ? requestError.message
            : "AI 请求失败。"
      );
    } finally {
      if (abortController.current === controller) {
        abortController.current = null;
        setLoadingAction(null);
      }
    }
  }

  async function requestCandidates(): Promise<void> {
    setAvoidRoutesCompatibilityNotice(false);
    await runAction("candidates", async (signal) => {
      const data = await request<CandidateResponse>("/v1/assist/candidates", {
        level: candidateLevel,
        form: project.form!.type,
        lineIndex: targetLineIndex,
        currentText: candidateText,
        neighboringLines: project.lines
          .filter((_, index) => index !== targetLineIndex)
          .map((line) => line.text),
        locks: candidateLocks,
        mustInclude: candidateMustInclude,
        forbidden: candidateForbidden,
        selectedEvidenceIds: project.sourcesUsed.map((source) => source.id),
        allowMaterialExpansion: false,
        ...(rejectedCandidateRoutes.length > 0
          ? { avoidRoutes: rejectedCandidateRoutes }
          : {}),
        ...(creationContextSnapshot
          ? { creationContext: creationContextSnapshot }
          : {})
      }, signal);
      setCandidates(data.candidates);
      setActiveResult("candidates");
    });
  }

  function rejectDirection(candidate: CandidateItem): void {
    projectSessionPreferences.reject(project.id, candidate.route);
    setCandidates((current) => [...current]);
  }

  async function requestDrafts(): Promise<void> {
    await runAction("drafts", async (signal) => {
      const requestSignature = resultSignature;
      const requestBodyRevision =
        project.creationContext?.bodyRevision ?? 0;
      const data = await request<DraftResponse>("/v1/assist/drafts", {
        form: project.form!.type,
        currentLines: project.lines.map((line) => line.text),
        locks: project.lines.flatMap((line, lineIndex) =>
          line.locks.map((lock) => ({ ...lock, lineIndex }))
        ),
        mustInclude: draftMustInclude,
        forbidden: draftForbidden,
        selectedEvidenceIds: project.sourcesUsed.map((source) => source.id),
        allowMaterialExpansion: false,
        ...(creationContextSnapshot
          ? { creationContext: creationContextSnapshot }
          : {})
      }, signal);
      if (latestResultSignature.current !== requestSignature) {
        setResultsStale(true);
        setCancelNotice(
          "正文或创作上下文已变化，本次旧初稿结果已丢弃。"
        );
        return;
      }
      setDrafts(data.variants);
      setResultsStale(false);
      setActiveResult("drafts");
      onGlobalAnalysisSynced?.("drafts", requestBodyRevision);
    });
  }

  async function requestCritique(): Promise<void> {
    await runAction("critique", async (signal) => {
      const requestSignature = resultSignature;
      const requestBodyRevision =
        project.creationContext?.bodyRevision ?? 0;
      const data = await request<CritiqueReport>("/v1/assist/critique", {
        lines: project.lines.map((line) => line.text),
        selectedEvidenceIds: project.sourcesUsed.map((source) => source.id),
        ...(creationContextSnapshot
          ? { creationContext: creationContextSnapshot }
          : {})
      }, signal);
      if (latestResultSignature.current !== requestSignature) {
        setResultsStale(true);
        setCancelNotice(
          "正文或创作上下文已变化，本次旧鉴赏结果已丢弃。"
        );
        return;
      }
      setCritique(data);
      setResultsStale(false);
      setActiveResult("critique");
      onGlobalAnalysisSynced?.("critique", requestBodyRevision);
    });
  }

  function cancelRequest(): void {
    abortController.current?.abort();
  }

  async function adoptDraft(adoption: DraftLineAdoption): Promise<boolean> {
    if (!configuredModel) {
      return false;
    }
    const succeeded = await onAdopt({
      lineIndex: adoption.lineIndex,
      text: adoption.text,
      mode: "adopt",
      provider: "deepseek",
      model: configuredModel,
      promptSnapshot
    });
    if (succeeded) {
      onTargetLineChange?.((adoption.lineIndex + 1) % project.lines.length);
    }
    return succeeded;
  }

  function adoptCandidate(candidate: CandidateItem): Promise<boolean> {
    if (!configuredModel) {
      return Promise.resolve(false);
    }
    return onAdopt({
      lineIndex: targetLineIndex,
      text: candidate.text,
      ...(selectionRange
        ? { start: selectionRange.start, end: selectionRange.end }
        : {}),
      mode: "adopt",
      provider: "deepseek",
      model: configuredModel,
      evidenceIds: [...candidate.evidenceIds],
      promptSnapshot
    });
  }

  return (
    <aside className="workspace-ai-panel" aria-label="AI 辅助" hidden={!open}>
      <div className="workspace-ai-heading">
        <h2>材料与 AI</h2>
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
      <p>后台统一使用 DeepSeek，API Key 不进入浏览器。</p>
      <p>所有 AI 动作只在点击后发送，失败不会改变诗稿。</p>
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
      <p className="ai-target-line" aria-live="polite">
        当前处理：第 {targetLineIndex + 1} 句
        {targetLine ? `“${targetLine.text || "空白句"}”` : ""}
      </p>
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
          disabled={loading || configurationState !== "configured"}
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
      {error ? <p role="alert">{error}</p> : null}

      <LineSourceInspector project={project} lineIndex={targetLineIndex} />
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
            request={validationRequest}
            candidates={rankedCandidates}
            sources={project.sourcesUsed}
            onRejectDirection={rejectDirection}
            onRestoreDirections={() => {
              projectSessionPreferences.clearProject(project.id);
              setCandidates((current) => [...current]);
            }}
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
          <DraftComparePanel variants={drafts} onAdoptLine={adoptDraft} />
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
    </aside>
  );
}
