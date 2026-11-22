import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { createBlankProject, type PoemProject } from "@zhuoju/poetry-core";

import {
  similarityErrorMessage,
  useSimilarityCheck
} from "./useSimilarityCheck.js";

function createProjectWithLines(lines: string[]): PoemProject {
  const project = createBlankProject({
    id: "similarity-project",
    title: "相似检查测试",
    form: "qijue",
    now: "2026-11-22T00:00:00.000Z"
  });

  return {
    ...project,
    lines: project.lines.map((line, index) => ({
      ...line,
      text: lines[index] ?? ""
    }))
  };
}

function createSimilarityFetch() {
  const requestBodies: string[] = [];
  const fetchMock = vi.fn<typeof fetch>(async (_input, init) => {
    const body = JSON.parse(String(init?.body)) as { text: string };
    requestBodies.push(body.text);

    return new Response(
      JSON.stringify({
        data: {
          matches: [
            {
              level: "thematic",
              score: 0.5,
              source: {
                id: `source-${body.text}`,
                lineText: `古句-${body.text}`,
                title: "测试篇",
                author: "佚名",
                dynasty: "宋",
                sourceName: "测试语料"
              }
            }
          ]
        }
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" }
      }
    );
  });

  return { fetchMock, requestBodies };
}

describe("useSimilarityCheck", () => {
  it("explains that server-side similarity is unavailable instead of showing a generic failure", async () => {
    const project = createProjectWithLines(["秋色满江天欲暮", "", "", ""]);
    const fetchMock = vi.fn<typeof fetch>(async () => {
      return new Response(
        JSON.stringify({
          error: {
            code: "SERVICE_UNAVAILABLE",
            message: "Similarity database unavailable."
          }
        }),
        { status: 503, headers: { "Content-Type": "application/json" } }
      );
    });
    const { result } = renderHook(() =>
      useSimilarityCheck(project, 0, fetchMock)
    );

    await act(async () => {
      await result.current.check();
    });

    expect(result.current.state.status).toBe("error");
    expect(result.current.state.message).toContain("服务端相似索引");
  });

  it("keeps an actionable message for other request failures", () => {
    expect(similarityErrorMessage(new Error("网络中断"))).toBe("网络中断");
    expect(similarityErrorMessage(new Error(""))).toBe(
      "相似古句检查暂时不可用。"
    );
  });

  it("checks every non-empty line and groups poem results by source line", async () => {
    const project = createProjectWithLines([
      "秋色满江天欲暮",
      "孤帆一片日边来",
      "长风吹起芦花雪",
      ""
    ]);
    const { fetchMock, requestBodies } = createSimilarityFetch();
    const { result } = renderHook(() =>
      useSimilarityCheck(project, 0, fetchMock)
    );

    await act(async () => {
      await result.current.checkPoem();
    });

    expect(requestBodies).toEqual([
      "秋色满江天欲暮",
      "孤帆一片日边来",
      "长风吹起芦花雪"
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(result.current.state).toMatchObject({
      status: "ready",
      scope: "poem"
    });
    expect(
      result.current.state.lineResults.map(({ target }) => ({
        lineNumber: target.lineNumber,
        text: target.text
      }))
    ).toEqual([
      { lineNumber: 1, text: "秋色满江天欲暮" },
      { lineNumber: 2, text: "孤帆一片日边来" },
      { lineNumber: 3, text: "长风吹起芦花雪" }
    ]);
    expect(
      result.current.state.lineResults.map(
        ({ matches }) => matches[0]?.source.lineText
      )
    ).toEqual([
      "古句-秋色满江天欲暮",
      "古句-孤帆一片日边来",
      "古句-长风吹起芦花雪"
    ]);
  });

  it("keeps poem results across focus changes and expires only a changed line", async () => {
    const project = createProjectWithLines([
      "秋色满江天欲暮",
      "孤帆一片日边来",
      "长风吹起芦花雪",
      ""
    ]);
    const { fetchMock } = createSimilarityFetch();
    let activeLineIndex = 0;
    let currentProject = project;
    const { result, rerender } = renderHook(() =>
      useSimilarityCheck(currentProject, activeLineIndex, fetchMock)
    );

    await act(async () => {
      await result.current.checkPoem();
    });
    const completedResults = result.current.state.lineResults;

    activeLineIndex = 1;
    rerender();

    expect(result.current.state.lineResults).toEqual(completedResults);

    currentProject = {
      ...project,
      lines: project.lines.map((line, index) =>
        index === 1 ? { ...line, text: "孤帆远影碧空尽" } : line
      )
    };
    rerender();

    await waitFor(() =>
      expect(result.current.state.expiredLineIds).toEqual([
        "similarity-project-line-2"
      ])
    );
    expect(
      result.current.state.lineResults.map(({ target }) => target.text)
    ).toEqual([
      "秋色满江天欲暮",
      "孤帆一片日边来",
      "长风吹起芦花雪"
    ]);
    expect(
      result.current.state.lineResults.map(
        ({ matches }) => matches[0]?.source.lineText
      )
    ).toEqual([
      "古句-秋色满江天欲暮",
      "古句-孤帆一片日边来",
      "古句-长风吹起芦花雪"
    ]);
  });

  it("resolves a match only in the supplied poem result group", async () => {
    const project = createProjectWithLines([
      "秋色满江天欲暮",
      "孤帆一片日边来",
      "长风吹起芦花雪",
      ""
    ]);
    const { fetchMock } = createSimilarityFetch();
    const { result } = renderHook(() =>
      useSimilarityCheck(project, 0, fetchMock)
    );

    await act(async () => {
      await result.current.checkPoem();
    });
    const firstResult = result.current.state.lineResults[0]!;

    act(() => {
      result.current.resolve(
        firstResult.matches[0]!,
        firstResult.target,
        "已处理第 1 句。"
      );
    });

    expect(result.current.state.lineResults[0]?.matches).toEqual([]);
    expect(result.current.state.lineResults[1]?.matches).toHaveLength(1);
    expect(result.current.state.lineResults[2]?.matches).toHaveLength(1);
    expect(result.current.state.message).toBe("已处理第 1 句。");
  });

  it("marks lines changed while a poem check is pending as expired", async () => {
    const project = createProjectWithLines([
      "秋色满江天欲暮",
      "孤帆一片日边来",
      "长风吹起芦花雪",
      ""
    ]);
    const pendingResponses: Array<() => void> = [];
    const fetchMock = vi.fn<typeof fetch>(
      (_input, init) =>
        new Promise<Response>((resolve) => {
          const body = JSON.parse(String(init?.body)) as { text: string };
          pendingResponses.push(() =>
            resolve(
              new Response(
                JSON.stringify({
                  data: {
                    matches: [
                      {
                        level: "thematic",
                        score: 0.5,
                        source: {
                          id: `source-${body.text}`,
                          lineText: `古句-${body.text}`,
                          title: "测试篇",
                          author: "佚名",
                          dynasty: "宋",
                          sourceName: "测试语料"
                        }
                      }
                    ]
                  }
                }),
                {
                  status: 200,
                  headers: { "Content-Type": "application/json" }
                }
              )
            )
          );
        })
    );
    let currentProject = project;
    const { result, rerender } = renderHook(() =>
      useSimilarityCheck(currentProject, 0, fetchMock)
    );

    let pendingCheck!: Promise<void>;
    act(() => {
      pendingCheck = result.current.checkPoem();
    });
    expect(pendingResponses).toHaveLength(3);

    currentProject = {
      ...project,
      lines: project.lines.map((line, index) =>
        index === 1 ? { ...line, text: "孤帆远影碧空尽" } : line
      )
    };
    rerender();

    await act(async () => {
      for (const resolveResponse of pendingResponses) {
        resolveResponse();
      }
      await pendingCheck;
    });

    expect(result.current.state.status).toBe("ready");
    expect(result.current.state.lineResults).toHaveLength(3);
    expect(result.current.state.expiredLineIds).toEqual([
      "similarity-project-line-2"
    ]);
  });
});
