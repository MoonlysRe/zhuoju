import { useCallback, useEffect, useRef, useState } from "react";

import type { PoemProject } from "@zhuoju/poetry-core";

import type {
  ImageryAiState,
  ImageryMatch,
  ImageryTarget,
  ImageryTerm
} from "./ImageryDialog";
import { ApiRequestError, postApiData } from "../../lib/api/client.js";

export type { ImageryTarget } from "./ImageryDialog";

export interface ImageryCheckState {
  status: "idle" | "loading" | "ready" | "error";
  target: ImageryTarget | null;
  queryTerms: ImageryTerm[];
  queryMoods: string[];
  matches: ImageryMatch[];
  ai: ImageryAiState;
  message: string | null;
}

interface ImageryPayload {
  queryTerms?: ImageryTerm[];
  queryMoods?: string[];
  matches?: ImageryMatch[];
  ai?: ImageryAiState;
}

const UNAVAILABLE_MESSAGE =
  "意象检查需要本机诗词语料索引：当前没有找到可用的资料包，因此不会用空结果冒充“没有相近意象”。";

// The API names this reason explicitly so the UI can explain what is missing
// instead of implying the imagery check itself failed.
const IMAGERY_INDEX_UNAVAILABLE = "IMAGERY_INDEX_UNAVAILABLE";

const DISABLED_AI: ImageryAiState = { status: "disabled" };

export function imageryErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.code === IMAGERY_INDEX_UNAVAILABLE) {
      // The API knows whether the pack is missing or unreadable, so keep that
      // detail instead of flattening every 503 into one sentence.
      const detail = error.message.trim();
      return detail && !detail.startsWith("接口请求失败")
        ? detail
        : UNAVAILABLE_MESSAGE;
    }
    if (error.status === 503 || error.status >= 500) {
      // A 503 without the code comes from something in front of the API (a
      // gateway, for example); it says nothing about the local pack.
      return "意象检查暂时不可用，请稍后重试。";
    }
  }
  return error instanceof Error && error.message.trim()
    ? error.message
    : "意象检查暂时不可用。";
}

const EMPTY_STATE: ImageryCheckState = {
  status: "idle",
  target: null,
  queryTerms: [],
  queryMoods: [],
  matches: [],
  ai: DISABLED_AI,
  message: null
};

export function useImageryCheck(
  project: PoemProject | null,
  activeLineIndex: number | null,
  fetchImpl?: typeof fetch
): {
  state: ImageryCheckState;
  check: (options?: { useAi?: boolean }) => Promise<void>;
  invalidate: () => void;
} {
  const [state, setState] = useState<ImageryCheckState>(EMPTY_STATE);
  const abortRef = useRef<AbortController | null>(null);
  const requestTokenRef = useRef(0);
  // The last completed result for the current line. An optional AI review may
  // not erase it: while the review is in flight and if its request fails.
  const lastReadyRef = useRef<ImageryCheckState | null>(null);
  const fallbackLineIndex =
    project?.lines.findIndex((line) => line.text.trim().length > 0) ?? -1;
  const lineIndex = activeLineIndex ?? fallbackLineIndex;
  const line = project?.lines[lineIndex];
  const lineId = line?.id;
  const lineText = line?.text;

  const invalidate = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    requestTokenRef.current += 1;
    lastReadyRef.current = null;
    setState(EMPTY_STATE);
  }, []);

  // The check is always about one focused line, so a new focus, a new line id
  // or edited text makes the displayed result wrong rather than merely stale.
  useEffect(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    requestTokenRef.current += 1;
    lastReadyRef.current = null;
    setState((current) => (current.status === "idle" ? current : EMPTY_STATE));
  }, [lineId, lineText]);

  useEffect(
    () => () => {
      abortRef.current?.abort();
    },
    []
  );

  const check = useCallback(
    async (options?: { useAi?: boolean }) => {
      abortRef.current?.abort();
      abortRef.current = null;
      const requestToken = ++requestTokenRef.current;
      const useAi = options?.useAi === true;

      if (!lineId || !lineText?.trim()) {
        lastReadyRef.current = null;
        setState({
          status: "error",
          target: null,
          queryTerms: [],
          queryMoods: [],
          matches: [],
          ai: DISABLED_AI,
          message: "先写入一句诗，再检查意象。"
        });
        return;
      }

      const controller = new AbortController();
      abortRef.current = controller;
      const target: ImageryTarget = {
        lineId,
        lineNumber: lineIndex + 1,
        text: lineText
      };

      const previous = lastReadyRef.current;
      const keepPrevious =
        useAi &&
        previous !== null &&
        previous.target?.lineId === lineId &&
        previous.target.text === lineText;

      if (keepPrevious && previous) {
        setState({
          ...previous,
          status: "loading",
          message: "正在让 AI 复核意境…"
        });
      } else {
        setState({
          status: "loading",
          target,
          queryTerms: [],
          queryMoods: [],
          matches: [],
          ai: DISABLED_AI,
          message: useAi ? "正在让 AI 复核意境…" : "正在按意象检查这句…"
        });
      }

      try {
        const payload = await postApiData<ImageryPayload>(
          "/v1/imagery",
          {
            text: target.text,
            limit: 6,
            useAi
          },
          {
            ...(fetchImpl ? { fetchImpl } : {}),
            signal: controller.signal
          }
        );
        if (requestToken !== requestTokenRef.current) {
          return;
        }
        abortRef.current = null;
        if (
          !Array.isArray(payload.queryTerms) ||
          !Array.isArray(payload.queryMoods) ||
          !Array.isArray(payload.matches)
        ) {
          throw new Error("意象相近结果格式不正确。");
        }

        const readyState: ImageryCheckState = {
          status: "ready",
          target,
          queryTerms: payload.queryTerms,
          queryMoods: payload.queryMoods,
          matches: payload.matches,
          ai: payload.ai ?? DISABLED_AI,
          message:
            payload.matches.length > 0
              ? "意象相近检查已完成。结果只作参考，正文不会自动变化。"
              : "意象相近检查已完成，没有找到写同类意象的前人句子。"
        };
        lastReadyRef.current = readyState;
        setState(readyState);
      } catch (error) {
        if (
          requestToken !== requestTokenRef.current ||
          controller.signal.aborted
        ) {
          return;
        }
        abortRef.current = null;
        if (keepPrevious && previous) {
          // A transport failure during the optional AI pass must not throw
          // away the vocabulary result the reader already has.
          setState({
            ...previous,
            ai: { status: "failed" },
            message: imageryErrorMessage(error)
          });
          return;
        }
        lastReadyRef.current = null;
        setState({
          status: "error",
          target,
          queryTerms: [],
          queryMoods: [],
          matches: [],
          ai: DISABLED_AI,
          message: imageryErrorMessage(error)
        });
      }
    },
    [fetchImpl, lineId, lineIndex, lineText]
  );

  return { state, check, invalidate };
}
