import { useEffect, useRef, useState } from "react";

import type {
  AiPromptSnapshot,
  PoemProject,
  TextRange
} from "@zhuoju/poetry-core";

import {
  ApiRequestError,
  getApiData,
  postApiData
} from "../../lib/api/client.js";
import { getGlobalAnalysisState } from "../editor/contextSync.js";
import type {
  AiAction,
  AiAdoptionRequest,
  AiConfigurationState
} from "./aiAssistantTypes.js";
import { humanizeAiErrorMessage } from "./aiErrorMessages.js";
import { buildAiCreationContextSnapshot } from "./creationContextSnapshot.js";
import type {
  CandidateItem,
  CandidateValidationRequest
} from "./candidateValidation.js";
import {
  findNearestUnlockedRange,
  isRangeFullyLocked
} from "./candidateValidation.js";
import type { CritiqueReport } from "./CritiquePanel.js";
import type {
  DraftLineAdoption,
  DraftVariant
} from "./DraftComparePanel.js";
import { literalPoemConstraints } from "./poemConstraints.js";
import { projectSessionPreferences } from "./sessionPreference.js";

interface CandidateResponse {
  candidates: CandidateItem[];
}

interface DraftResponse {
  variants: DraftVariant[];
}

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

interface UseWorkspaceAiOptions {
  project: PoemProject;
  targetLineIndex: number;
  selection?: TextRange | undefined;
  onAdopt: (request: AiAdoptionRequest) => Promise<boolean>;
  fetchImpl?: typeof fetch;
  open?: boolean;
  onTargetLineChange?: ((lineIndex: number) => void) | undefined;
  onGlobalAnalysisSynced?:
    | ((
        kind: "drafts" | "critique",
        bodyRevision: number,
        contextRevision: number
      ) => void)
    | undefined;
}

export function useWorkspaceAi({
  project,
  targetLineIndex,
  selection,
  onAdopt,
  fetchImpl = fetch,
  open = true,
  onTargetLineChange,
  onGlobalAnalysisSynced
}: UseWorkspaceAiOptions) {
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
    useState<AiConfigurationState>("checking");
  const [configuredModel, setConfiguredModel] = useState<string | null>(null);
  const abortController = useRef<AbortController | null>(null);
  const previousResultSignature = useRef("");
  const latestResultSignature = useRef("");
  const loading = loadingAction !== null;
  const targetLine = project.lines[targetLineIndex];
  const contentSignature = project.lines.map((line) => line.text).join("\u0000");
  const creationContextSnapshot = buildAiCreationContextSnapshot(project);
  const resultSignature = JSON.stringify([
    project.id, project.form, project.brief, contentSignature,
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
  const selectionRange = normalizeSelection(
    selection,
    targetLine?.text.length ?? 0
  );
  const fullLineLocks = targetLine?.locks ?? [];
  const lockSignature = fullLineLocks
    .map((lock) => `${lock.start}:${lock.end}:${lock.level}`)
    .join("|");
  const selectionSignature = selectionRange
    ? `${selectionRange.start}:${selectionRange.end}@${lockSignature}`
    : `whole-line@${lockSignature}`;
  const targetSignature = JSON.stringify([resultSignature, targetLine?.id, targetLineIndex, selectionSignature]);
  const latestTarget = useRef(targetSignature);
  latestTarget.current = targetSignature;
  const requestedRange: TextRange | null =
    selectionRange ?? {
      start: 0,
      end: targetLine?.text.length ?? 0
    };
  const requestedRangeFullyLocked =
    requestedRange.end > requestedRange.start &&
    isRangeFullyLocked(
      fullLineLocks,
      targetLine?.text.length ?? 0,
      requestedRange
    );
  const nearestUnlockedRange = requestedRangeFullyLocked
    ? findNearestUnlockedRange(
        fullLineLocks,
        targetLine?.text.length ?? 0,
        requestedRange
      )
    : null;
  const candidateRange = requestedRangeFullyLocked
    ? nearestUnlockedRange
    : selectionRange;
  const candidateRangeFullyLocked =
    requestedRangeFullyLocked && candidateRange === null;
  const candidateRangeAdjusted =
    selectionRange !== null &&
    candidateRange !== null &&
    (candidateRange.start !== selectionRange.start ||
      candidateRange.end !== selectionRange.end);
  const candidateLevel = candidateLevelForSelection(
    targetLine?.text ?? "",
    candidateRange
  );
  const candidateStart = candidateRange?.start ?? 0;
  const candidateEnd =
    candidateRange?.end ?? targetLine?.text.length ?? 0;
  const candidateText = candidateRange
    ? targetLine!.text.slice(candidateRange.start, candidateRange.end)
    : targetLine?.text ?? "";
  const candidateLocks: CandidateValidationRequest["locks"] =
    fullLineLocks.flatMap((lock) => {
        const start = Math.max(lock.start, candidateStart);
        const end = Math.min(lock.end, candidateEnd);
        return end > start
          ? [
              {
                start: start - candidateStart,
                end: end - candidateStart,
                level: lock.level
              }
            ]
          : [];
      });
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

  useEffect(() => () => abortController.current?.abort(), []);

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
    getApiData<{ configured?: boolean; model?: string }>(
      "/v1/assistant/config",
      {
        fetchImpl,
        signal: controller.signal
      }
    )
      .then((payload) => {
        const configured = payload.configured === true;
        const model =
          typeof payload.model === "string" ? payload.model.trim() : "";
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
    try {
      const data = await postApiData<T>(path, body, { fetchImpl, signal });
      if ("creationContext" in body) {
        setContextCompatibilityNotice(false);
      }
      if ("avoidRoutes" in body) {
        setAvoidRoutesCompatibilityNotice(false);
      }
      return data;
    } catch (error) {
      if (!(error instanceof ApiRequestError)) {
        throw error;
      }
      const rejectedField =
        error.status === 422
          ? compatibilityFields.find(
              (field) =>
                fallbackFields.has(field) &&
                field in body &&
                JSON.stringify(error.rawPayload).includes(field)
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
      throw new Error(humanizeAiErrorMessage(error.message), { cause: error });
    }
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
    if (candidateRangeFullyLocked) {
      setCancelNotice(null);
      setError("当前句已全部锁定，请先解除任意锁定再请求局部候选。");
      return;
    }
    setAvoidRoutesCompatibilityNotice(false);
    await runAction("candidates", async (signal) => {
      const data = await request<CandidateResponse>("/v1/assist/candidates", {
        level: candidateLevel,
        form: project.form!.type,
        lineIndex: targetLineIndex,
        currentText: candidateText,
        neighboringLines: [
          `目标句（仅供上下文，不是候选返回文本）：${targetLine?.text ?? ""}${
            candidateRange
              ? `；本次候选范围：第 ${candidateRange.start + 1}–${candidateRange.end} 字“${candidateText}”，候选 text 必须恰好 ${expectedLength} 字，不得返回整句`
              : `；本次候选范围：整句，候选 text 必须恰好 ${expectedLength} 字`
          }`,
          ...project.lines
            .filter((_, index) => index !== targetLineIndex)
            .map((line) => line.text)
        ],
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
      if (signal.aborted || latestTarget.current !== targetSignature) return;
      setCandidates(data.candidates);
      setActiveResult("candidates");
    });
  }

  function rejectDirection(candidate: CandidateItem): void {
    projectSessionPreferences.reject(project.id, candidate.route);
    setCandidates((current) => [...current]);
  }

  function restoreDirections(): void {
    projectSessionPreferences.clearProject(project.id);
    setCandidates((current) => [...current]);
  }

  async function requestDrafts(): Promise<void> {
    await runAction("drafts", async (signal) => {
      const requestSignature = resultSignature;
      const requestBodyRevision = project.creationContext?.bodyRevision ?? 0;
      const requestContextRevision = project.creationContext?.revision ?? 0;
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
        setCancelNotice("正文或创作上下文已变化，本次旧初稿结果已丢弃。");
        return;
      }
      setDrafts(data.variants);
      setResultsStale(false);
      setActiveResult("drafts");
      onGlobalAnalysisSynced?.(
        "drafts",
        requestBodyRevision,
        requestContextRevision
      );
    });
  }

  async function requestCritique(): Promise<void> {
    await runAction("critique", async (signal) => {
      const requestSignature = resultSignature;
      const requestBodyRevision = project.creationContext?.bodyRevision ?? 0;
      const requestContextRevision = project.creationContext?.revision ?? 0;
      const data = await request<CritiqueReport>("/v1/assist/critique", {
        lines: project.lines.map((line) => line.text),
        selectedEvidenceIds: project.sourcesUsed.map((source) => source.id),
        ...(creationContextSnapshot
          ? { creationContext: creationContextSnapshot }
          : {})
      }, signal);
      if (latestResultSignature.current !== requestSignature) {
        setResultsStale(true);
        setCancelNotice("正文或创作上下文已变化，本次旧鉴赏结果已丢弃。");
        return;
      }
      setCritique(data);
      setResultsStale(false);
      setActiveResult("critique");
      onGlobalAnalysisSynced?.(
        "critique",
        requestBodyRevision,
        requestContextRevision
      );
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

  function candidateRequest(candidate: CandidateItem): AiAdoptionRequest | null {
    if (!configuredModel) {
      return null;
    }
    return {
      lineIndex: targetLineIndex,
      text: candidate.text,
      ...(candidateRange
        ? { start: candidateRange.start, end: candidateRange.end }
        : {}),
      mode: "adopt",
      provider: "deepseek",
      model: configuredModel,
      evidenceIds: [...candidate.evidenceIds],
      promptSnapshot
    };
  }

  function adoptCandidate(candidate: CandidateItem): Promise<boolean> {
    const request = candidateRequest(candidate);
    return request ? onAdopt(request) : Promise.resolve(false);
  }

  return {
    candidateRequest,
    candidates,
    drafts,
    critique,
    error,
    cancelNotice,
    loadingAction,
    elapsedSeconds,
    activeResult,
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
  };
}
