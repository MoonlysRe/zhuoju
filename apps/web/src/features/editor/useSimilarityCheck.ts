import { useCallback, useEffect, useRef, useState } from "react";

import type { PoemProject } from "@zhuoju/poetry-core";

import type {
  SimilarityMatch,
  SimilarityTarget
} from "./SimilarityDialog";

export type { SimilarityTarget } from "./SimilarityDialog";

export type SimilarityScope = "line" | "poem";

export interface SimilarityLineResult {
  target: SimilarityTarget;
  matches: SimilarityMatch[];
}

export interface SimilarityCheckState {
  status: "idle" | "loading" | "ready" | "error";
  scope: SimilarityScope | null;
  target: SimilarityTarget | null;
  matches: SimilarityMatch[];
  lineResults: SimilarityLineResult[];
  expiredLineIds: string[];
  message: string | null;
}

const EMPTY_STATE: SimilarityCheckState = {
  status: "idle",
  scope: null,
  target: null,
  matches: [],
  lineResults: [],
  expiredLineIds: [],
  message: null
};

export function useSimilarityCheck(
  project: PoemProject | null,
  activeLineIndex: number | null,
  fetchImpl?: typeof fetch
): {
  state: SimilarityCheckState;
  check: () => Promise<void>;
  checkPoem: () => Promise<void>;
  invalidate: () => void;
  resolve: {
    (match: SimilarityMatch, message?: string): void;
    (match: SimilarityMatch, target?: SimilarityTarget, message?: string): void;
  };
} {
  const [state, setState] = useState<SimilarityCheckState>(EMPTY_STATE);
  const abortRef = useRef<AbortController | null>(null);
  const activeRequestScopeRef = useRef<SimilarityScope | null>(null);
  const requestTokenRef = useRef(0);
  const previousLineTextsRef = useRef<Map<string, string> | null>(null);
  const latestLineTextsRef = useRef<Map<string, string>>(new Map());
  latestLineTextsRef.current = new Map(
    (project?.lines ?? []).map((projectLine) => [
      projectLine.id,
      projectLine.text
    ])
  );
  const fallbackLineIndex =
    project?.lines.findIndex((line) => line.text.trim().length > 0) ?? -1;
  const lineIndex = activeLineIndex ?? fallbackLineIndex;
  const line = project?.lines[lineIndex];
  const lineId = line?.id;
  const lineText = line?.text;

  const invalidate = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    activeRequestScopeRef.current = null;
    requestTokenRef.current += 1;
    setState(EMPTY_STATE);
  }, []);

  useEffect(() => {
    if (activeRequestScopeRef.current === "line") {
      abortRef.current?.abort();
      abortRef.current = null;
      activeRequestScopeRef.current = null;
      requestTokenRef.current += 1;
    }
    setState((current) =>
      current.scope === "line" ? EMPTY_STATE : current
    );
  }, [lineId, lineText]);

  useEffect(() => {
    const nextLineTexts = latestLineTextsRef.current;
    const previousLineTexts = previousLineTextsRef.current;
    previousLineTextsRef.current = nextLineTexts;
    if (!previousLineTexts) {
      return;
    }

    const changedLineIds = [...previousLineTexts].flatMap(([id, text]) =>
      nextLineTexts.get(id) !== text ? [id] : []
    );
    if (changedLineIds.length === 0) {
      return;
    }

    setState((current) => {
      if (current.scope !== "poem" || current.lineResults.length === 0) {
        return current;
      }
      return {
        ...current,
        expiredLineIds: [
          ...new Set([...current.expiredLineIds, ...changedLineIds])
        ],
        message: "正文已变化；标为过期的逐句结果需要重新检查。"
      };
    });
  }, [project?.lines]);

  useEffect(
    () => () => {
      abortRef.current?.abort();
    },
    []
  );

  const requestLine = useCallback(
    async (
      target: SimilarityTarget,
      signal: AbortSignal
    ): Promise<SimilarityMatch[]> => {
      const response = await (fetchImpl ?? globalThis.fetch)("/v1/similarity", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          text: target.text,
          limit: 8
        }),
        signal
      });
      if (!response.ok) {
        throw new Error(`相似古句检查失败（${response.status}）。`);
      }
      const payload = (await response.json()) as {
        data?: {
          matches?: SimilarityMatch[];
        };
      };
      if (!Array.isArray(payload.data?.matches)) {
        throw new Error("相似古句结果格式不正确。");
      }
      return payload.data.matches;
    },
    [fetchImpl]
  );

  const check = useCallback(async () => {
    abortRef.current?.abort();
    abortRef.current = null;
    activeRequestScopeRef.current = null;
    const requestToken = ++requestTokenRef.current;

    if (!lineId || !lineText?.trim()) {
      setState({
        status: "error",
        scope: "line",
        target: null,
        matches: [],
        lineResults: [],
        expiredLineIds: [],
        message: "先写入一句诗，再检查相似古句。"
      });
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    activeRequestScopeRef.current = "line";
    const target: SimilarityTarget = {
      lineId,
      lineNumber: lineIndex + 1,
      text: lineText
    };

    setState({
      status: "loading",
      scope: "line",
      target,
      matches: [],
      lineResults: [],
      expiredLineIds: [],
      message: null
    });

    try {
      const matches = await requestLine(target, controller.signal);
      if (requestToken !== requestTokenRef.current) {
        return;
      }
      activeRequestScopeRef.current = null;

      setState({
        status: "ready",
        scope: "line",
        target,
        matches,
        lineResults: [],
        expiredLineIds: [],
        message:
          matches.length > 0
            ? "检查已完成。请逐条选择处理方式，正文不会自动变化。"
            : "检查已完成，没有发现需要处理的相似句。"
      });
    } catch (error) {
      if (
        requestToken !== requestTokenRef.current ||
        controller.signal.aborted
      ) {
        return;
      }
      activeRequestScopeRef.current = null;
      setState({
        status: "error",
        scope: "line",
        target,
        matches: [],
        lineResults: [],
        expiredLineIds: [],
        message:
          error instanceof Error ? error.message : "相似古句检查暂时不可用。"
      });
    }
  }, [lineId, lineIndex, lineText, requestLine]);

  const checkPoem = useCallback(async () => {
    abortRef.current?.abort();
    abortRef.current = null;
    activeRequestScopeRef.current = null;
    const requestToken = ++requestTokenRef.current;
    const targets = (project?.lines ?? []).flatMap((line, index) =>
      line.text.trim()
        ? [
            {
              lineId: line.id,
              lineNumber: index + 1,
              text: line.text
            }
          ]
        : []
    );
    if (targets.length === 0) {
      setState({
        status: "error",
        scope: "poem",
        target: null,
        matches: [],
        lineResults: [],
        expiredLineIds: [],
        message: "先写入至少一句诗，再检查全篇相似古句。"
      });
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    activeRequestScopeRef.current = "poem";

    setState({
      status: "loading",
      scope: "poem",
      target: null,
      matches: [],
      lineResults: [],
      expiredLineIds: [],
      message: null
    });

    try {
      const lineResults = await Promise.all(
        targets.map(async (target) => ({
          target,
          matches: await requestLine(target, controller.signal)
        }))
      );
      if (requestToken !== requestTokenRef.current) {
        return;
      }
      activeRequestScopeRef.current = null;
      const expiredLineIds = lineResults.flatMap(({ target }) =>
        latestLineTextsRef.current.get(target.lineId) === target.text
          ? []
          : [target.lineId]
      );

      setState({
        status: "ready",
        scope: "poem",
        target: null,
        matches: [],
        lineResults,
        expiredLineIds,
        message:
          expiredLineIds.length > 0
            ? "全篇检查已完成；检查期间正文有变化，标为过期的结果需要重新检查。"
            : "全篇相似古句检查已完成。正文不会自动变化。"
      });
    } catch (error) {
      if (
        requestToken !== requestTokenRef.current ||
        controller.signal.aborted
      ) {
        return;
      }
      activeRequestScopeRef.current = null;
      setState({
        status: "error",
        scope: "poem",
        target: null,
        matches: [],
        lineResults: [],
        expiredLineIds: [],
        message:
          error instanceof Error ? error.message : "全篇相似古句检查暂时不可用。"
      });
    }
  }, [project, requestLine]);

  const resolve = useCallback(
    (
      match: SimilarityMatch,
      targetOrMessage?: SimilarityTarget | string,
      message?: string
    ) => {
      const target =
        typeof targetOrMessage === "string" ? undefined : targetOrMessage;
      const resolvedMessage =
        typeof targetOrMessage === "string" ? targetOrMessage : message;
      const matchesWithoutResolved = (matches: SimilarityMatch[]) =>
        matches.filter(
          (item) =>
            item.source.id !== match.source.id || item.level !== match.level
        );

      setState((current) => {
        if (current.scope === "poem" && target) {
          return {
            ...current,
            lineResults: current.lineResults.map((lineResult) =>
              lineResult.target.lineId === target.lineId
                ? {
                    ...lineResult,
                    matches: matchesWithoutResolved(lineResult.matches)
                  }
                : lineResult
            ),
            message: resolvedMessage ?? current.message
          };
        }

        if (
          current.scope === "line" &&
          target &&
          current.target?.lineId !== target.lineId
        ) {
          return current;
        }

        return {
          ...current,
          matches: matchesWithoutResolved(current.matches),
          message: resolvedMessage ?? current.message
        };
      });
    },
    []
  );

  return {
    state,
    check,
    checkPoem,
    invalidate,
    resolve
  };
}
