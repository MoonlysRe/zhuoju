import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { createBlankProject, type PoemProject } from "@zhuoju/poetry-core";

import { ApiRequestError } from "../../lib/api/client.js";
import {
  similarityErrorMessage,
  useSimilarityCheck
} from "./useSimilarityCheck.js";

// Pinned on purpose: this copy is a product statement about what the check can
// and cannot claim, so a silent wording change should fail the suite.
const INDEX_UNAVAILABLE_MESSAGE =
  "相似古句检查需要本机诗库索引：当前没有找到可用的资料包，因此不会用空结果冒充“没有相似句”。";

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
  it("explains a missing local poetry index instead of showing a generic failure", async () => {
    const project = createProjectWithLines(["秋色满江天欲暮", "", "", ""]);
    const detail = "未安装本地诗词资料包，无法进行相似度检查。";
    const fetchMock = vi.fn<typeof fetch>(async () => {
      return new Response(
        JSON.stringify({
          error: {
            code: "SIMILARITY_INDEX_UNAVAILABLE",
            message: detail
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
    expect(result.current.state.message).toBe(detail);
  });

  it("keeps the server reason for the index code and stays generic without it", () => {
    const detail = "未安装本地诗词资料包，无法进行相似度检查。";
    expect(
      similarityErrorMessage(
        new ApiRequestError({
          status: 503,
          code: "SIMILARITY_INDEX_UNAVAILABLE",
          message: detail
        })
      )
    ).toBe(detail);
    // A gateway answering before the API carries no application code; that is
    // "temporarily unavailable", not "the local pack is missing".
    expect(
      similarityErrorMessage(
        new ApiRequestError({
          status: 503,
          code: "HTTP_503",
          message: "请求未完成。"
        })
      )
    ).toBe("相似古句检查暂时不可用，请稍后重试。");
    expect(
      similarityErrorMessage(
        new ApiRequestError({
          status: 500,
          code: "INTERNAL_ERROR",
          message: "服务暂时不可用。"
        })
      )
    ).toBe("相似古句检查暂时不可用，请稍后重试。");
  });

  it("falls back to the pinned explanation when the API omits its reason", () => {
    for (const message of ["", "接口请求失败（503）。"]) {
      expect(
        similarityErrorMessage(
          new ApiRequestError({
            status: 503,
            code: "SIMILARITY_INDEX_UNAVAILABLE",
            message
          })
        )
      ).toBe(INDEX_UNAVAILABLE_MESSAGE);
    }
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
