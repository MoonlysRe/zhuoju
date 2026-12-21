import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { createBlankProject, type PoemProject } from "@zhuoju/poetry-core";

import { ApiRequestError } from "../../lib/api/client.js";
import {
  imageryErrorMessage,
  useImageryCheck
} from "./useImageryCheck.js";

// Pinned on purpose: this copy is a product statement about what the check can
// and cannot claim, so a silent wording change should fail the suite.
const INDEX_UNAVAILABLE_MESSAGE =
  "意象检查需要本机诗词语料索引：当前没有找到可用的资料包，因此不会用空结果冒充“没有相近意象”。";

function createProjectWithLines(lines: string[]): PoemProject {
  const project = createBlankProject({
    id: "imagery-project",
    title: "意象检查测试",
    form: "qijue",
    now: "2026-12-09T00:00:00.000Z"
  });

  return {
    ...project,
    lines: project.lines.map((line, index) => ({
      ...line,
      text: lines[index] ?? ""
    }))
  };
}

function imageryResponse(
  aiStatus: "disabled" | "applied" = "disabled"
): Response {
  return new Response(
    JSON.stringify({
      data: {
        queryTerms: [
          { term: "雪", category: "天象" },
          { term: "孤舟", category: "人事" }
        ],
        queryMoods: ["孤寂", "羁旅"],
        matches: [
          {
            score: 0.72,
            sharedTerms: ["雪", "孤舟", "寒江"],
            sharedCategories: ["天象", "山水"],
            moods: ["孤寂"],
            source: {
              id: "jiangxue-1",
              lineText: "孤舟蓑笠翁",
              title: "江雪",
              author: "柳宗元",
              dynasty: "唐",
              sourceName: "全唐诗",
              sourceUrl: "https://example.org/jiangxue"
            }
          }
        ],
        ai: { status: aiStatus }
      }
    }),
    {
      status: 200,
      headers: { "Content-Type": "application/json" }
    }
  );
}

describe("useImageryCheck", () => {
  it("reads the vocabulary terms, moods and matches from the API", async () => {
    const project = createProjectWithLines(["江天暮雪压孤篷", "", "", ""]);
    const requestBodies: unknown[] = [];
    const fetchMock = vi.fn<typeof fetch>(async (_input, init) => {
      requestBodies.push(JSON.parse(String(init?.body)));
      return imageryResponse();
    });
    const { result } = renderHook(() =>
      useImageryCheck(project, 0, fetchMock)
    );

    await act(async () => {
      await result.current.check();
    });

    expect(requestBodies).toEqual([
      { text: "江天暮雪压孤篷", limit: 6, useAi: false }
    ]);
    expect(result.current.state.status).toBe("ready");
    expect(result.current.state.target).toMatchObject({
      lineNumber: 1,
      text: "江天暮雪压孤篷"
    });
    expect(result.current.state.queryTerms).toEqual([
      { term: "雪", category: "天象" },
      { term: "孤舟", category: "人事" }
    ]);
    expect(result.current.state.queryMoods).toEqual(["孤寂", "羁旅"]);
    expect(result.current.state.matches).toHaveLength(1);
    expect(result.current.state.matches[0]).toMatchObject({
      score: 0.72,
      sharedTerms: ["雪", "孤舟", "寒江"],
      sharedCategories: ["天象", "山水"],
      source: { id: "jiangxue-1", lineText: "孤舟蓑笠翁", title: "江雪" }
    });
    expect(result.current.state.ai).toEqual({ status: "disabled" });
  });

  it("passes useAi through when asking the backend to review", async () => {
    const project = createProjectWithLines(["江天暮雪压孤篷", "", "", ""]);
    const requestBodies: unknown[] = [];
    const fetchMock = vi.fn<typeof fetch>(async (_input, init) => {
      requestBodies.push(JSON.parse(String(init?.body)));
      return imageryResponse("applied");
    });
    const { result } = renderHook(() =>
      useImageryCheck(project, 0, fetchMock)
    );

    await act(async () => {
      await result.current.check({ useAi: true });
    });

    expect(requestBodies).toEqual([
      { text: "江天暮雪压孤篷", limit: 6, useAi: true }
    ]);
    expect(result.current.state.ai).toEqual({ status: "applied" });
  });

  it("explains a missing local corpus index instead of showing a generic failure", async () => {
    const project = createProjectWithLines(["江天暮雪压孤篷", "", "", ""]);
    const detail = "未安装本地诗词资料包，无法进行意象检查。";
    const fetchMock = vi.fn<typeof fetch>(async () => {
      return new Response(
        JSON.stringify({
          error: {
            code: "IMAGERY_INDEX_UNAVAILABLE",
            message: detail
          }
        }),
        { status: 503, headers: { "Content-Type": "application/json" } }
      );
    });
    const { result } = renderHook(() =>
      useImageryCheck(project, 0, fetchMock)
    );

    await act(async () => {
      await result.current.check();
    });

    expect(result.current.state.status).toBe("error");
    expect(result.current.state.message).toBe(detail);
  });

  it("keeps the server reason for the index code and stays generic without it", () => {
    const detail = "未安装本地诗词资料包，无法进行意象检查。";
    expect(
      imageryErrorMessage(
        new ApiRequestError({
          status: 503,
          code: "IMAGERY_INDEX_UNAVAILABLE",
          message: detail
        })
      )
    ).toBe(detail);
    // A gateway answering before the API carries no application code; that is
    // "temporarily unavailable", not "the local pack is missing".
    expect(
      imageryErrorMessage(
        new ApiRequestError({
          status: 503,
          code: "HTTP_503",
          message: "请求未完成。"
        })
      )
    ).toBe("意象检查暂时不可用，请稍后重试。");
    expect(
      imageryErrorMessage(
        new ApiRequestError({
          status: 500,
          code: "INTERNAL_ERROR",
          message: "服务暂时不可用。"
        })
      )
    ).toBe("意象检查暂时不可用，请稍后重试。");
    expect(imageryErrorMessage(new Error("网络中断"))).toBe("网络中断");
    expect(imageryErrorMessage(new Error(""))).toBe("意象检查暂时不可用。");
  });

  it("falls back to the pinned explanation when the API omits its reason", () => {
    for (const message of ["", "接口请求失败（503）。"]) {
      expect(
        imageryErrorMessage(
          new ApiRequestError({
            status: 503,
            code: "IMAGERY_INDEX_UNAVAILABLE",
            message
          })
        )
      ).toBe(INDEX_UNAVAILABLE_MESSAGE);
    }
  });

  it("asks for a line before touching the network", async () => {
    const project = createProjectWithLines(["", "", "", ""]);
    const fetchMock = vi.fn<typeof fetch>();
    const { result } = renderHook(() =>
      useImageryCheck(project, 0, fetchMock)
    );

    await act(async () => {
      await result.current.check();
    });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.current.state).toMatchObject({
      status: "error",
      message: "先写入一句诗，再检查意象。"
    });
  });

  it("drops a finished result when the focused line changes", async () => {
    const project = createProjectWithLines(["江天暮雪压孤篷", "独钓寒江雪"]);
    const fetchMock = vi.fn<typeof fetch>(async () => imageryResponse());
    let activeLineIndex = 0;
    const { result, rerender } = renderHook(() =>
      useImageryCheck(project, activeLineIndex, fetchMock)
    );

    await act(async () => {
      await result.current.check();
    });
    expect(result.current.state.status).toBe("ready");

    activeLineIndex = 1;
    rerender();

    expect(result.current.state.status).toBe("idle");
    expect(result.current.state.matches).toEqual([]);
    expect(result.current.state.queryTerms).toEqual([]);
  });

  it("aborts an in-flight request when the focused line changes", async () => {
    const project = createProjectWithLines(["江天暮雪压孤篷", "独钓寒江雪"]);
    let signal: AbortSignal | undefined;
    const fetchMock = vi.fn<typeof fetch>((_input, init) => {
      signal = init?.signal ?? undefined;
      return new Promise<Response>((_resolve, reject) => {
        signal?.addEventListener("abort", () => {
          reject(new DOMException("Aborted", "AbortError"));
        });
      });
    });
    let activeLineIndex = 0;
    const { result, rerender } = renderHook(() =>
      useImageryCheck(project, activeLineIndex, fetchMock)
    );

    act(() => {
      void result.current.check();
    });
    expect(signal).toBeDefined();
    expect(signal?.aborted).toBe(false);

    activeLineIndex = 1;
    rerender();

    await waitFor(() => expect(signal?.aborted).toBe(true));
    expect(result.current.state.status).toBe("idle");
  });

  it("stops reporting a request that resolves after it was invalidated", async () => {
    const project = createProjectWithLines(["江天暮雪压孤篷", "", "", ""]);
    let resolveResponse: ((response: Response) => void) | undefined;
    const fetchMock = vi.fn<typeof fetch>(
      () =>
        new Promise<Response>((resolve) => {
          resolveResponse = resolve;
        })
    );
    const { result } = renderHook(() =>
      useImageryCheck(project, 0, fetchMock)
    );

    act(() => {
      void result.current.check();
    });
    expect(result.current.state.status).toBe("loading");

    act(() => {
      result.current.invalidate();
    });
    await act(async () => {
      resolveResponse?.(imageryResponse());
      await Promise.resolve();
    });

    expect(result.current.state.status).toBe("idle");
  });

  it("keeps the vocabulary result while AI reviews and after that request fails", async () => {
    const project = createProjectWithLines(["江天暮雪压孤篷", "", "", ""]);
    let rejectReview: ((reason?: unknown) => void) | undefined;
    let calls = 0;
    const fetchMock = vi.fn<typeof fetch>(async () => {
      calls += 1;
      if (calls === 1) {
        return imageryResponse();
      }
      return new Promise<Response>((_resolve, reject) => {
        rejectReview = reject;
      });
    });
    const { result } = renderHook(() =>
      useImageryCheck(project, 0, fetchMock)
    );

    await act(async () => {
      await result.current.check();
    });
    expect(result.current.state.matches).toHaveLength(1);

    let pending: Promise<void> | undefined;
    act(() => {
      pending = result.current.check({ useAi: true });
    });

    expect(result.current.state.status).toBe("loading");
    expect(result.current.state.matches).toHaveLength(1);
    expect(result.current.state.message).toBe("正在让 AI 复核意境…");

    await act(async () => {
      rejectReview?.(new Error("网络中断"));
      await pending;
    });

    expect(result.current.state.status).toBe("ready");
    expect(result.current.state.matches).toHaveLength(1);
    expect(result.current.state.ai).toEqual({ status: "failed" });
    expect(result.current.state.message).toBe("网络中断");
  });
});
