import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createBlankProject } from "@zhuoju/poetry-core";

import { REJECTED_ROUTES_STORAGE_KEY } from "./sessionPreference.js";
import { WorkspaceAiPanel } from "./WorkspaceAiPanel.js";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const project = createBlankProject({
  id: "project-1",
  form: "qijue",
  now: "2026-11-17T00:00:00Z"
});

function withConfiguredConfig(
  handler: (
    input: RequestInfo | URL,
    init?: RequestInit
  ) => Promise<Response>
) {
  return vi.fn<typeof fetch>(async (input, init) =>
    String(input).endsWith("/assistant/config")
      ? new Response(
          JSON.stringify({
            data: { configured: true, model: "deepseek-v4-pro" }
          }),
          { status: 200 }
        )
      : handler(input, init)
  );
}

describe("WorkspaceAiPanel", () => {
  const contextualProject: typeof project = {
    ...project,
    brief: {
      ...project.brief,
      theme: "孤灯待归"
    },
    creationContext: {
      schemaVersion: 1,
      stage: "skeleton",
      seed: "孤灯",
      questions: [],
      directions: [],
      skeleton: [],
      references: [],
      revision: 3,
      updatedAt: "2026-11-21T15:00:00.000Z"
    }
  };

  it("checks configuration on open but does not request AI until the user clicks", async () => {
    const fetchImpl = vi.fn<typeof fetch>(
      async (input) =>
        String(input).endsWith("/assistant/config")
          ? new Response(
              JSON.stringify({
                data: { configured: true, model: "deepseek-v4-pro" }
              }),
              { status: 200 }
            )
          : new Response("{}", { status: 500 })
    );
    render(
      <WorkspaceAiPanel
        project={project}
        targetLineIndex={0}
        fetchImpl={fetchImpl}
        onAdopt={vi.fn()}
      />
    );

    await screen.findByText("DeepSeek 已配置");
    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(screen.queryByLabelText("AI API Key")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "请求局部候选" }));

    await waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(2));
    const requestBody = JSON.parse(
      String(fetchImpl.mock.calls[1]?.[1]?.body)
    ) as Record<string, unknown>;
    expect(requestBody).not.toHaveProperty("providerName");
    expect(requestBody).not.toHaveProperty("baseUrl");
    expect(requestBody).not.toHaveProperty("model");
  });

  it("records the current body revision when a global draft succeeds", async () => {
    const onGlobalAnalysisSynced = vi.fn();
    const versionedProject = {
      ...contextualProject,
      creationContext: {
        ...contextualProject.creationContext!,
        bodyRevision: 3
      }
    };
    const fetchImpl = withConfiguredConfig(async () =>
      new Response(
        JSON.stringify({
          data: {
            variants: [
              {
                kind: "safe",
                lines: ["秋色满江天欲晚", "", "", ""],
                rationale: "稳妥"
              }
            ]
          }
        }),
        { status: 200 }
      )
    );
    render(
      <WorkspaceAiPanel
        project={versionedProject}
        targetLineIndex={0}
        fetchImpl={fetchImpl}
        onAdopt={vi.fn()}
        onGlobalAnalysisSynced={onGlobalAnalysisSynced}
      />
    );

    await screen.findByText("DeepSeek 已配置");
    fireEvent.click(screen.getByRole("button", { name: "生成三份初稿" }));
    expect(
      await screen.findByRole("heading", { name: "三份独立初稿" })
    ).toBeTruthy();
    expect(onGlobalAnalysisSynced).toHaveBeenCalledWith("drafts", 3, 3);
  });

  it("drops a global response when the body changes during generation", async () => {
    let resolveDrafts!: (response: Response) => void;
    const onGlobalAnalysisSynced = vi.fn();
    const fetchImpl = withConfiguredConfig(
      async () =>
        new Promise<Response>((resolve) => {
          resolveDrafts = resolve;
        })
    );
    const versionedProject = {
      ...contextualProject,
      creationContext: {
        ...contextualProject.creationContext!,
        bodyRevision: 3
      }
    };
    const { rerender } = render(
      <WorkspaceAiPanel
        project={versionedProject}
        targetLineIndex={0}
        fetchImpl={fetchImpl}
        onAdopt={vi.fn()}
        onGlobalAnalysisSynced={onGlobalAnalysisSynced}
      />
    );

    await screen.findByText("DeepSeek 已配置");
    fireEvent.click(screen.getByRole("button", { name: "生成三份初稿" }));
    rerender(
      <WorkspaceAiPanel
        project={{
          ...versionedProject,
          lines: versionedProject.lines.map((line, index) =>
            index === 0 ? { ...line, text: "秋色已经改变" } : line
          ),
          creationContext: {
            ...versionedProject.creationContext!,
            bodyRevision: 4
          }
        }}
        targetLineIndex={0}
        fetchImpl={fetchImpl}
        onAdopt={vi.fn()}
        onGlobalAnalysisSynced={onGlobalAnalysisSynced}
      />
    );
    resolveDrafts(
      new Response(
        JSON.stringify({
          data: {
            variants: [
              {
                kind: "safe",
                lines: ["旧正文生成结果", "", "", ""],
                rationale: "旧结果"
              }
            ]
          }
        }),
        { status: 200 }
      )
    );

    await waitFor(() =>
      expect(screen.getByText(/本次旧初稿结果已丢弃/)).toBeTruthy()
    );
    expect(
      screen.queryByRole("heading", { name: "三份独立初稿" })
    ).toBeNull();
    expect(onGlobalAnalysisSynced).not.toHaveBeenCalled();
  });

  it("shows the selected material name for a candidate evidence id", async () => {
    const sourcedProject = {
      ...project,
      sourcesUsed: [
        {
          id: "s1",
          originalText: "月落乌啼霜满天",
          sourceName: "维基文库",
          sourceTier: "web" as const,
          isAiSummary: false
        }
      ]
    };
    const fetchImpl = withConfiguredConfig(
      async () =>
        new Response(
          JSON.stringify({
            data: {
              candidates: [
                {
                  text: "月落乌啼霜满天",
                  route: "safe",
                  reason: "沿用所选材料",
                  constraintState: "valid",
                  evidenceIds: ["s1"],
                  isAiAssociation: false
                }
              ]
            }
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" }
          }
        )
    );
    render(
      <WorkspaceAiPanel
        project={sourcedProject}
        targetLineIndex={0}
        fetchImpl={fetchImpl}
        onAdopt={vi.fn()}
      />
    );

    await screen.findByText("DeepSeek 已配置");
    fireEvent.click(screen.getByRole("button", { name: "请求局部候选" }));

    expect(await screen.findByText("依据：维基文库")).toBeTruthy();
  });

  it("passes the configured model and prompt audit snapshot when adopting", async () => {
    const auditProject = {
      ...contextualProject,
      sourcesUsed: [
        {
          id: "s1",
          originalText: "月落乌啼霜满天",
          sourceName: "维基文库",
          sourceTier: "web" as const,
          isAiSummary: false
        }
      ],
      creationContext: {
        ...contextualProject.creationContext!,
        revision: 7
      }
    };
    const onAdopt = vi.fn().mockResolvedValue(true);
    const fetchImpl = vi.fn<typeof fetch>(async (input) => {
      const path = String(input);
      if (path.endsWith("/assistant/config")) {
        return new Response(
          JSON.stringify({
            data: { configured: true, model: "deepseek-v4-pro" }
          }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({
          data: {
            candidates: [
              {
                text: "月落乌啼霜满天",
                route: "safe",
                reason: "沿用所选材料",
                constraintState: "valid",
                evidenceIds: ["s1"],
                isAiAssociation: false
              }
            ]
          }
        }),
        { status: 200 }
      );
    });
    render(
      <WorkspaceAiPanel
        project={auditProject}
        targetLineIndex={0}
        fetchImpl={fetchImpl}
        onAdopt={onAdopt}
      />
    );

    await screen.findByText("DeepSeek 已配置");
    fireEvent.click(screen.getByRole("button", { name: "请求局部候选" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "采用到第 1 句" })
    );

    expect(onAdopt).toHaveBeenCalledWith({
      lineIndex: 0,
      text: "月落乌啼霜满天",
      mode: "adopt",
      provider: "deepseek",
      model: "deepseek-v4-pro",
      evidenceIds: ["s1"],
      promptSnapshot: {
        schemaVersion: 1,
        revision: 7,
        seedHash: "fnv1a64:e5bb90319d587bda",
        briefTheme: "孤灯待归"
      }
    });
  });

  it("sends rejected directions as avoidRoutes on later candidate requests", async () => {
    const fetchImpl = withConfiguredConfig(async () =>
      new Response(
        JSON.stringify({
          data: {
            candidates: [
              {
                text: "秋色满江天欲晚",
                route: "safe",
                reason: "稳妥候选",
                constraintState: "valid",
                evidenceIds: [],
                isAiAssociation: false
              },
              {
                text: "孤灯犹照未归人",
                route: "novel",
                reason: "创新候选",
                constraintState: "valid",
                evidenceIds: [],
                isAiAssociation: false
              }
            ]
          }
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" }
        }
      )
    );
    render(
      <WorkspaceAiPanel
        project={project}
        targetLineIndex={0}
        fetchImpl={fetchImpl}
        onAdopt={vi.fn()}
      />
    );

    await screen.findByText("DeepSeek 已配置");
    fireEvent.click(screen.getByRole("button", { name: "请求局部候选" }));
    await screen.findByText("秋色满江天欲晚");
    fireEvent.click(
      screen.getAllByRole("button", { name: "减少此类方向" })[0]!
    );
    fireEvent.click(screen.getByRole("button", { name: "请求局部候选" }));

    await waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(3));
    const requestBody = JSON.parse(
      String(fetchImpl.mock.calls[2]?.[1]?.body)
    ) as Record<string, unknown>;
    expect(requestBody.avoidRoutes).toEqual(["safe"]);
  });

  it("disables AI actions and links to settings when DeepSeek is not configured", async () => {
    const onOpenSettings = vi.fn();
    const fetchImpl = vi.fn<typeof fetch>(
      async () =>
        new Response(
          JSON.stringify({ data: { configured: false } }),
          { status: 200 }
        )
    );
    render(
      <WorkspaceAiPanel
        project={project}
        targetLineIndex={0}
        fetchImpl={fetchImpl}
        onAdopt={vi.fn()}
        onOpenSettings={onOpenSettings}
      />
    );

    expect(await screen.findByText(/AI 尚未配置/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "打开设置" }));
    expect(onOpenSettings).toHaveBeenCalledOnce();
    expect(
      (screen.getByRole("button", { name: "请求局部候选" }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("shows elapsed AI wait time and a slow-response hint", async () => {
    const fetchImpl = withConfiguredConfig(
      async () =>
        new Promise<Response>(() => {
          // Keep the request pending for timer assertions.
        })
    );
    render(
      <WorkspaceAiPanel
        project={project}
        targetLineIndex={0}
        fetchImpl={fetchImpl}
        onAdopt={vi.fn()}
      />
    );

    await screen.findByText("DeepSeek 已配置");
    vi.useFakeTimers();
    try {
      fireEvent.click(screen.getByRole("button", { name: "请求局部候选" }));
      act(() => vi.advanceTimersByTime(3_000));
      expect(screen.getByText(/已等待 3 秒/)).toBeTruthy();
      act(() => vi.advanceTimersByTime(7_000));
      expect(screen.getByText(/响应较慢，仍可取消/)).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows candidate, draft, and critique results one at a time", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input) => {
      const path = String(input);
      if (path.endsWith("/assistant/config")) {
        return new Response(
          JSON.stringify({
            data: { configured: true, model: "deepseek-v4-pro" }
          }),
          { status: 200 }
        );
      }
      if (path.endsWith("/assist/candidates")) {
        return new Response(
          JSON.stringify({
            data: {
              candidates: [
                {
                  text: "秋色满江天欲晚",
                  route: "safe",
                  reason: "候选",
                  constraintState: "valid",
                  evidenceIds: [],
                  isAiAssociation: false
                }
              ]
            }
          }),
          { status: 200 }
        );
      }
      if (path.endsWith("/assist/drafts")) {
        return new Response(
          JSON.stringify({
            data: {
              variants: [
                {
                  kind: "safe",
                  lines: ["秋色满江天欲晚", "", "", ""],
                  rationale: "稳妥"
                }
              ]
            }
          }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({
          data: {
            meaning: "意脉",
            structure: "结构",
            imagery: "意象",
            language: "语言",
            allusion: "典故",
            form: "格律"
          }
        }),
        { status: 200 }
      );
    });
    render(
      <WorkspaceAiPanel
        project={project}
        targetLineIndex={0}
        fetchImpl={fetchImpl}
        onAdopt={vi.fn()}
      />
    );

    await screen.findByText("DeepSeek 已配置");
    fireEvent.click(screen.getByRole("button", { name: "请求局部候选" }));
    expect(
      await screen.findByRole("heading", { name: "第 1 句候选" })
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "生成三份初稿" }));
    expect(
      await screen.findByRole("heading", { name: "三份独立初稿" })
    ).toBeTruthy();
    expect(
      screen.queryByRole("heading", { name: "第 1 句候选" })
    ).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "整体鉴赏" }));
    expect(
      await screen.findByRole("heading", { name: "整体鉴赏" })
    ).toBeTruthy();
    expect(
      screen.queryByRole("heading", { name: "三份独立初稿" })
    ).toBeNull();
    expect(
      screen.getByRole("heading", {
        name: "第 1 句候选",
        hidden: true
      })
    ).toBeTruthy();
    expect(
      screen.getByRole("heading", {
        name: "三份独立初稿",
        hidden: true
      })
    ).toBeTruthy();
  });

  it("keeps candidate filters and adopted draft marks across result tabs", async () => {
    const draftLines = [
      "江天一色无纤尘",
      "皎皎空中孤月轮",
      "江畔何人初见月",
      "江月何年初照人"
    ];
    const onTargetLineChange = vi.fn();
    const fetchImpl = withConfiguredConfig(async (input) => {
      const path = String(input);
      if (path.endsWith("/assist/candidates")) {
        return new Response(
          JSON.stringify({
            data: {
              candidates: [
                {
                  text: "秋色满江天欲晚",
                  route: "safe",
                  reason: "稳妥候选",
                  constraintState: "valid",
                  evidenceIds: [],
                  isAiAssociation: false
                },
                {
                  text: "孤灯犹照未归人",
                  route: "novel",
                  reason: "创新候选",
                  constraintState: "valid",
                  evidenceIds: [],
                  isAiAssociation: false
                }
              ]
            }
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" }
          }
        );
      }
      return new Response(
        JSON.stringify({
          data: {
            variants: [
              {
                kind: "safe",
                lines: draftLines,
                rationale: "稳妥"
              },
              {
                kind: "novel",
                lines: draftLines.map((line) => `新${line.slice(1)}`),
                rationale: "创新"
              },
              {
                kind: "contrarian",
                lines: draftLines.map((line) => `反${line.slice(1)}`),
                rationale: "反向"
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
    render(
      <WorkspaceAiPanel
        project={project}
        targetLineIndex={0}
        fetchImpl={fetchImpl}
        onAdopt={vi.fn().mockResolvedValue(true)}
        onTargetLineChange={onTargetLineChange}
      />
    );

    await screen.findByText("DeepSeek 已配置");
    fireEvent.click(screen.getByRole("button", { name: "请求局部候选" }));
    await screen.findByText("秋色满江天欲晚");
    fireEvent.click(
      screen.getAllByRole("button", { name: "减少此类方向" })[0]!
    );

    fireEvent.click(screen.getByRole("button", { name: "生成三份初稿" }));
    await screen.findByRole("heading", { name: "三份独立初稿" });
    fireEvent.click(screen.getAllByRole("button", { name: "采用此句" })[0]!);
    expect(await screen.findByText("已采用 · 稳妥稿")).toBeTruthy();
    await waitFor(() =>
      expect(onTargetLineChange).toHaveBeenCalledWith(1)
    );

    fireEvent.click(screen.getByRole("tab", { name: "局部候选" }));
    expect(screen.queryByText("秋色满江天欲晚")).toBeNull();
    expect(screen.getByText("孤灯犹照未归人")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "三份初稿" }));
    expect(screen.getByText("已采用 · 稳妥稿")).toBeTruthy();
  });

  it("keeps drafts after adoption, marks them stale, and advances to the next line", async () => {
    const activeProject = {
      ...project,
      lines: project.lines.map((line) => ({ ...line, text: "" }))
    };
    const onAdopt = vi.fn().mockResolvedValue(true);
    const onTargetLineChange = vi.fn();
    const draftLines = [
      "一二三四五六七",
      "二二三四五六七",
      "三二三四五六七",
      "四二三四五六七"
    ];
    const fetchImpl = withConfiguredConfig(
      async () =>
        new Response(
          JSON.stringify({
            data: {
              variants: [
                {
                  kind: "safe",
                  lines: draftLines,
                  rationale: "稳妥"
                },
                {
                  kind: "novel",
                  lines: draftLines.map((line) => `新${line.slice(1)}`),
                  rationale: "创新"
                },
                {
                  kind: "contrarian",
                  lines: draftLines.map((line) => `反${line.slice(1)}`),
                  rationale: "反向"
                }
              ]
            }
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" }
          }
        )
    );
    const { rerender } = render(
      <WorkspaceAiPanel
        project={activeProject}
        targetLineIndex={0}
        fetchImpl={fetchImpl}
        onAdopt={onAdopt}
        onTargetLineChange={onTargetLineChange}
      />
    );

    await screen.findByText("DeepSeek 已配置");
    fireEvent.click(screen.getByRole("button", { name: "生成三份初稿" }));
    expect(
      await screen.findByRole("heading", { name: "三份独立初稿" })
    ).toBeTruthy();

    fireEvent.click(screen.getAllByRole("button", { name: "采用此句" })[0]!);
    expect(onAdopt).toHaveBeenCalledWith(
      expect.objectContaining({ lineIndex: 0, text: draftLines[0] })
    );
    await waitFor(() =>
      expect(onTargetLineChange).toHaveBeenCalledWith(1)
    );

    rerender(
      <WorkspaceAiPanel
        project={{
          ...activeProject,
          lines: activeProject.lines.map((line, index) =>
            index === 0 ? { ...line, text: draftLines[0]! } : line
          )
        }}
        targetLineIndex={1}
        fetchImpl={fetchImpl}
        onAdopt={onAdopt}
        onTargetLineChange={onTargetLineChange}
      />
    );

    expect(
      screen.getByRole("heading", { name: "三份独立初稿" })
    ).toBeTruthy();
    expect(screen.getByText(/结果可能已过期/)).toBeTruthy();
    expect(screen.getByText("当前处理：第 2 句“空白句”")).toBeTruthy();
  });

  it("marks an existing critique as potentially stale after the poem changes", async () => {
    const fetchImpl = withConfiguredConfig(
      async () =>
        new Response(
          JSON.stringify({
            data: {
              meaning: "意脉",
              structure: "结构",
              imagery: "意象",
              language: "语言",
              allusion: "典故",
              form: "格律"
            }
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" }
          }
        )
    );
    const { rerender } = render(
      <WorkspaceAiPanel
        project={project}
        targetLineIndex={0}
        fetchImpl={fetchImpl}
        onAdopt={vi.fn()}
      />
    );

    await screen.findByText("DeepSeek 已配置");
    fireEvent.click(screen.getByRole("button", { name: "整体鉴赏" }));
    expect(
      await screen.findByRole("heading", { name: "整体鉴赏" })
    ).toBeTruthy();

    rerender(
      <WorkspaceAiPanel
        project={{
          ...project,
          lines: project.lines.map((line, index) =>
            index === 0 ? { ...line, text: "秋色满江天欲晚" } : line
          )
        }}
        targetLineIndex={0}
        fetchImpl={fetchImpl}
        onAdopt={vi.fn()}
      />
    );

    expect(screen.getByRole("heading", { name: "整体鉴赏" })).toBeTruthy();
    expect(screen.getByText(/这份鉴赏可能已过期/)).toBeTruthy();
  });

  it.each([
    [
      "the brief",
      {
        ...contextualProject,
        brief: {
          ...contextualProject.brief,
          theme: "归人看见旧灯"
        }
      }
    ],
    [
      "poem controls",
      {
        ...contextualProject,
        form: contextualProject.form
          ? { ...contextualProject.form, rhymeBook: "xinyun" as const }
          : null
      }
    ]
  ])(
    "marks an existing critique as potentially stale after %s changes",
    async (_label, changedProject) => {
      const fetchImpl = withConfiguredConfig(
        async () =>
          new Response(
            JSON.stringify({
              data: {
                meaning: "意脉",
                structure: "结构",
                imagery: "意象",
                language: "语言",
                allusion: "典故",
                form: "格律"
              }
            }),
            {
              status: 200,
              headers: { "Content-Type": "application/json" }
            }
          )
      );
      const { rerender } = render(
        <WorkspaceAiPanel
          project={contextualProject}
          targetLineIndex={0}
          fetchImpl={fetchImpl}
          onAdopt={vi.fn()}
        />
      );

      await screen.findByText("DeepSeek 已配置");
      fireEvent.click(screen.getByRole("button", { name: "整体鉴赏" }));
      expect(
        await screen.findByRole("heading", { name: "整体鉴赏" })
      ).toBeTruthy();

      rerender(
        <WorkspaceAiPanel
          project={changedProject}
          targetLineIndex={0}
          fetchImpl={fetchImpl}
          onAdopt={vi.fn()}
        />
      );

      expect(
        await screen.findByText(/这份鉴赏可能已过期/)
      ).toBeTruthy();
    }
  );

  it("clears candidates when the snapshot brief changes", async () => {
    const fetchImpl = withConfiguredConfig(
      async () =>
        new Response(
          JSON.stringify({
            data: {
              candidates: [
                {
                  text: "旧灯犹照未归人",
                  route: "safe",
                  reason: "候选甲",
                  constraintState: "valid",
                  evidenceIds: [],
                  isAiAssociation: false
                }
              ]
            }
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" }
          }
        )
    );
    const { rerender } = render(
      <WorkspaceAiPanel
        project={contextualProject}
        targetLineIndex={0}
        fetchImpl={fetchImpl}
        onAdopt={vi.fn()}
      />
    );

    await screen.findByText("DeepSeek 已配置");
    fireEvent.click(screen.getByRole("button", { name: "请求局部候选" }));
    await screen.findByText("旧灯犹照未归人");

    rerender(
      <WorkspaceAiPanel
        project={{
          ...contextualProject,
          brief: {
            ...contextualProject.brief,
            theme: "归人看见旧灯"
          }
        }}
        targetLineIndex={0}
        fetchImpl={fetchImpl}
        onAdopt={vi.fn()}
      />
    );

    await waitFor(() =>
      expect(screen.queryByText("旧灯犹照未归人")).toBeNull()
    );
  });

  it("keeps the project unchanged when the AI request fails", async () => {
    const onAdopt = vi.fn();
    const fetchImpl = withConfiguredConfig(
      async () =>
        new Response(
          JSON.stringify({
            error: {
              code: "MODEL_PROVIDER_ERROR",
              message: "模型接口不存在（404）。请检查 Base URL。"
            }
          }),
          {
            status: 502,
            headers: { "Content-Type": "application/json" }
          }
        )
    );
    render(
      <WorkspaceAiPanel
        project={project}
        targetLineIndex={0}
        fetchImpl={fetchImpl}
        onAdopt={onAdopt}
      />
    );

    await screen.findByText("DeepSeek 已配置");
    fireEvent.click(screen.getByRole("button", { name: "请求局部候选" }));

    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain("Base URL")
    );
    expect(onAdopt).not.toHaveBeenCalled();
  });

  it("labels and requests candidates for the active line", async () => {
    const activeProject = {
      ...project,
      lines: project.lines.map((line, index) =>
        index === 1
          ? {
              ...line,
              text: "孤帆一片日边来"
            }
          : line
      )
    };
    const fetchImpl = withConfiguredConfig(async (input) => {
      const path = String(input);
      const data = path.endsWith("/assist/candidates")
        ? { candidates: [] }
        : path.endsWith("/assist/drafts")
          ? {
              variants: [
                { kind: "safe", lines: ["", "", "", ""], rationale: "稳妥" }
              ]
            }
          : {
              meaning: "意脉",
              structure: "结构",
              imagery: "意象",
              language: "语言",
              allusion: "典故",
              form: "格律"
            };
      return new Response(JSON.stringify({ data }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    });
    render(
      <WorkspaceAiPanel
        project={activeProject}
        targetLineIndex={1}
        fetchImpl={fetchImpl}
        onAdopt={vi.fn()}
      />
    );

    expect(
      screen.getByText("当前处理：第 2 句“孤帆一片日边来”")
    ).toBeTruthy();
    await screen.findByText("DeepSeek 已配置");
    fireEvent.click(screen.getByRole("button", { name: "请求局部候选" }));

    await waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(2));
    const requestBody = JSON.parse(
      String(fetchImpl.mock.calls[1]?.[1]?.body)
    ) as Record<string, unknown>;
    expect(requestBody.lineIndex).toBe(1);
    expect(requestBody.currentText).toBe("孤帆一片日边来");
  });

  it("requests word candidates for the current selection", async () => {
    const selectedProject = {
      ...project,
      lines: project.lines.map((line, index) =>
        index === 0 ? { ...line, text: "春风又绿江南岸" } : line
      )
    };
    const fetchImpl = withConfiguredConfig(
      async () =>
        new Response(JSON.stringify({ data: { candidates: [] } }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        })
    );
    render(
      <WorkspaceAiPanel
        project={selectedProject}
        targetLineIndex={0}
        selection={{ start: 2, end: 5 }}
        fetchImpl={fetchImpl}
        onAdopt={vi.fn()}
      />
    );

    await screen.findByText("DeepSeek 已配置");
    fireEvent.click(screen.getByRole("button", { name: "请求局部候选" }));

    await waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(2));
    const requestBody = JSON.parse(
      String(fetchImpl.mock.calls[1]?.[1]?.body)
    ) as Record<string, unknown>;
    expect(requestBody).toMatchObject({
      level: "word",
      currentText: "又绿江",
      locks: []
    });
  });

  it("converts partially overlapping line locks to selection-relative locks", async () => {
    const selectedProject = {
      ...project,
      lines: project.lines.map((line, index) =>
        index === 0
          ? {
              ...line,
              text: "春风又绿江南岸",
              locks: [{ start: 1, end: 6, level: "word" as const }]
            }
          : line
      )
    };
    const fetchImpl = withConfiguredConfig(
      async () =>
        new Response(JSON.stringify({ data: { candidates: [] } }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        })
    );
    render(
      <WorkspaceAiPanel
        project={selectedProject}
        targetLineIndex={0}
        selection={{ start: 0, end: 3 }}
        fetchImpl={fetchImpl}
        onAdopt={vi.fn()}
      />
    );

    await screen.findByText("DeepSeek 已配置");
    fireEvent.click(screen.getByRole("button", { name: "请求局部候选" }));

    await waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(2));
    const requestBody = JSON.parse(
      String(fetchImpl.mock.calls[1]?.[1]?.body)
    ) as Record<string, unknown>;
    expect(requestBody.locks).toEqual([
      { start: 1, end: 3, level: "word" }
    ]);
  });

  it("fills the unlocked middle when the selected character is locked", async () => {
    const selectedProject = {
      ...project,
      lines: project.lines.map((line, index) =>
        index === 0
          ? {
              ...line,
              text: "忽闻檐角风铃语",
              locks: [
                { start: 0, end: 4, level: "word" as const },
                { start: 6, end: 7, level: "character" as const }
              ]
            }
          : line
      )
    };
    const onAdopt = vi.fn().mockResolvedValue(true);
    const fetchImpl = withConfiguredConfig(
      async () =>
        new Response(
          JSON.stringify({
            data: {
              candidates: [
                {
                  text: "清寒",
                  route: "safe",
                  reason: "补足未锁定的中间两字",
                  constraintState: "valid",
                  evidenceIds: [],
                  isAiAssociation: false
                }
              ]
            }
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" }
          }
        )
    );
    render(
      <WorkspaceAiPanel
        project={selectedProject}
        targetLineIndex={0}
        selection={{ start: 6, end: 7 }}
        fetchImpl={fetchImpl}
        onAdopt={onAdopt}
      />
    );

    await screen.findByText("DeepSeek 已配置");
    expect(screen.getByText(/候选范围：第 5–6 字“风铃”/)).toBeTruthy();
    expect(
      screen.getByText(/当前选区已锁定，已自动改为最近的未锁定部分/)
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "请求局部候选" }));

    await waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(2));
    const requestBody = JSON.parse(
      String(fetchImpl.mock.calls[1]?.[1]?.body)
    ) as Record<string, unknown>;
    expect(requestBody).toMatchObject({
      level: "word",
      currentText: "风铃",
      locks: []
    });
    expect(requestBody.neighboringLines).toEqual(
      expect.arrayContaining([
        expect.stringContaining(
          "目标句（仅供上下文，不是候选返回文本）：忽闻檐角风铃语"
        )
      ])
    );

    fireEvent.click(
      await screen.findByRole("button", { name: "采用到第 1 句" })
    );
    expect(onAdopt).toHaveBeenCalledWith(
      expect.objectContaining({
        text: "清寒",
        start: 4,
        end: 6
      })
    );
  });

  it("adopts a selected candidate back into the same range", async () => {
    const selectedProject = {
      ...project,
      lines: project.lines.map((line, index) =>
        index === 0 ? { ...line, text: "春风又绿江南岸" } : line
      )
    };
    const onAdopt = vi.fn();
    const fetchImpl = withConfiguredConfig(
      async () =>
        new Response(
          JSON.stringify({
            data: {
              candidates: [
                {
                  text: "入青山",
                  route: "safe",
                  reason: "保持同一局部替换",
                  constraintState: "valid",
                  evidenceIds: [],
                  isAiAssociation: false
                }
              ]
            }
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" }
          }
        )
    );
    render(
      <WorkspaceAiPanel
        project={selectedProject}
        targetLineIndex={0}
        selection={{ start: 2, end: 5 }}
        fetchImpl={fetchImpl}
        onAdopt={onAdopt}
      />
    );

    await screen.findByText("DeepSeek 已配置");
    fireEvent.click(screen.getByRole("button", { name: "请求局部候选" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "采用到第 1 句" })
    );

    expect(onAdopt).toHaveBeenCalledWith({
      lineIndex: 0,
      text: "入青山",
      start: 2,
      end: 5,
      mode: "adopt",
      provider: "deepseek",
      model: "deepseek-v4-pro",
      evidenceIds: [],
      promptSnapshot: {
        schemaVersion: 1,
        revision: 0,
        seedHash: "fnv1a64:cbf29ce484222325",
        briefTheme: ""
      }
    });
  });

  it("does not send descriptive brief guidance as literal must-include text", async () => {
    const guidedProject = {
      ...project,
      brief: {
        ...project.brief,
        mustInclude: [
          "保留“平地—碧霄”的上下空间对照、围绕仰望与被仰望的关系展开"
        ]
      }
    };
    const fetchImpl = withConfiguredConfig(
      async () =>
        new Response(
          JSON.stringify({
            data: {
              candidates: []
            }
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" }
          }
        )
    );
    render(
      <WorkspaceAiPanel
        project={guidedProject}
        targetLineIndex={0}
        fetchImpl={fetchImpl}
        onAdopt={vi.fn()}
      />
    );

    await screen.findByText("DeepSeek 已配置");
    fireEvent.click(screen.getByRole("button", { name: "请求局部候选" }));

    await waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(2));
    const requestBody = JSON.parse(
      String(fetchImpl.mock.calls[1]?.[1]?.body)
    ) as Record<string, unknown>;
    expect(requestBody.mustInclude).toEqual([]);
  });

  it("keeps descriptive constraints out of local candidate validation", async () => {
    const guidedProject = {
      ...project,
      brief: {
        ...project.brief,
        mustInclude: ["保留上下空间关系"]
      }
    };
    const fetchImpl = withConfiguredConfig(
      async () =>
        new Response(
          JSON.stringify({
            data: {
              candidates: [
                {
                  text: "秋色满江天欲晚",
                  route: "safe",
                  reason: "候选甲",
                  constraintState: "valid",
                  evidenceIds: [],
                  isAiAssociation: false
                }
              ]
            }
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" }
          }
        )
    );
    render(
      <WorkspaceAiPanel
        project={guidedProject}
        targetLineIndex={0}
        fetchImpl={fetchImpl}
        onAdopt={vi.fn()}
      />
    );

    await screen.findByText("DeepSeek 已配置");
    fireEvent.click(screen.getByRole("button", { name: "请求局部候选" }));

    expect(await screen.findByText("秋色满江天欲晚")).toBeTruthy();
    expect(screen.getByText("描述性要求仅用于构思，不逐字校验")).toBeTruthy();
  });

  it("sends the confirmed creation context with every AI action", async () => {
    const contextualProject: typeof project = {
      ...project,
      creationContext: {
        schemaVersion: 1,
        stage: "skeleton",
        seed: "孤灯",
        questions: [],
        directions: [
          {
            id: "direction-1",
            title: "灯在，人未归",
            structure: "起灯，承夜，转人，合未归",
            materialDirections: ["门扉", "更漏"],
            risk: "避免俗套",
            status: "selected",
            origin: "ai",
            basisRevision: 2
          }
        ],
        skeleton: [
          {
            id: "skeleton-1",
            role: "起",
            purpose: "孤灯照夜",
            materialDirection: "门扉",
            selected: true
          }
        ],
        references: [],
        revision: 2,
        updatedAt: "2026-11-21T15:00:00.000Z"
      }
    };
    const fetchImpl = withConfiguredConfig(async (input) => {
      const path = String(input);
      const data = path.endsWith("/assist/candidates")
        ? { candidates: [] }
        : path.endsWith("/assist/drafts")
          ? {
              variants: [
                { kind: "safe", lines: ["", "", "", ""], rationale: "稳妥" }
              ]
            }
          : {
              meaning: "意脉",
              structure: "结构",
              imagery: "意象",
              language: "语言",
              allusion: "典故",
              form: "格律"
            };
      return new Response(JSON.stringify({ data }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    });
    render(
      <WorkspaceAiPanel
        project={contextualProject}
        targetLineIndex={0}
        fetchImpl={fetchImpl}
        onAdopt={vi.fn()}
      />
    );

    await screen.findByText("DeepSeek 已配置");
    fireEvent.click(screen.getByRole("button", { name: "请求局部候选" }));

    await waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(2));
    const requestBody = JSON.parse(
      String(fetchImpl.mock.calls[1]?.[1]?.body)
    ) as {
      creationContext?: {
        seed?: string;
        selectedDirection?: { title?: string };
        skeleton?: Array<{ role?: string }>;
      };
    };
    expect(requestBody.creationContext?.seed).toBe("孤灯");
    expect(requestBody.creationContext?.selectedDirection?.title).toBe(
      "灯在，人未归"
    );
    expect(requestBody.creationContext?.skeleton?.[0]?.role).toBe("起");

    fireEvent.click(screen.getByRole("button", { name: "生成三份初稿" }));
    await waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(3));
    const draftBody = JSON.parse(
      String(fetchImpl.mock.calls[2]?.[1]?.body)
    ) as {
      creationContext?: { selectedDirection?: { title?: string } };
    };
    expect(draftBody.creationContext?.selectedDirection?.title).toBe(
      "灯在，人未归"
    );

    fireEvent.click(screen.getByRole("button", { name: "整体鉴赏" }));
    await waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(4));
    const critiqueBody = JSON.parse(
      String(fetchImpl.mock.calls[3]?.[1]?.body)
    ) as {
      creationContext?: { skeleton?: Array<{ purpose?: string }> };
    };
    expect(critiqueBody.creationContext?.skeleton?.[0]?.purpose).toBe(
      "孤灯照夜"
    );
  });

  it("retries without context when a running API predates the context field", async () => {
    const contextualProject: typeof project = {
      ...project,
      creationContext: {
        schemaVersion: 1,
        stage: "seed",
        seed: "孤灯",
        questions: [],
        directions: [],
        skeleton: [],
        references: [],
        revision: 1,
        updatedAt: "2026-11-21T15:00:00.000Z"
      }
    };
    let candidateCalls = 0;
    const fetchImpl = withConfiguredConfig(async () => {
      candidateCalls += 1;
      if (candidateCalls === 1) {
        return new Response(
          JSON.stringify({
            error: {
              code: "VALIDATION_ERROR",
              message: "请求参数校验失败。",
              details: [
                {
                  loc: ["body", "creationContext"],
                  msg: "Extra inputs are not permitted"
                }
              ]
            }
          }),
          {
            status: 422,
            headers: { "Content-Type": "application/json" }
          }
        );
      }
      return new Response(
        JSON.stringify({ data: { candidates: [] } }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" }
        }
      );
    });
    render(
      <WorkspaceAiPanel
        project={contextualProject}
        targetLineIndex={0}
        fetchImpl={fetchImpl}
        onAdopt={vi.fn()}
      />
    );

    await screen.findByText("DeepSeek 已配置");
    fireEvent.click(screen.getByRole("button", { name: "请求局部候选" }));

    await waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(3));
    const firstBody = JSON.parse(
      String(fetchImpl.mock.calls[1]?.[1]?.body)
    ) as Record<string, unknown>;
    const retryBody = JSON.parse(
      String(fetchImpl.mock.calls[2]?.[1]?.body)
    ) as Record<string, unknown>;
    expect(firstBody.creationContext).toBeTruthy();
    expect(retryBody).not.toHaveProperty("creationContext");
  });

  it("retries without avoidRoutes when a running API predates direction feedback", async () => {
    localStorage.setItem(
      REJECTED_ROUTES_STORAGE_KEY,
      JSON.stringify({ [project.id]: ["safe"] })
    );
    let candidateCalls = 0;
    const fetchImpl = withConfiguredConfig(async () => {
      candidateCalls += 1;
      if (candidateCalls === 1) {
        return new Response(
          JSON.stringify({
            error: {
              code: "VALIDATION_ERROR",
              message: "请求参数校验失败。",
              details: [
                {
                  loc: ["body", "avoidRoutes"],
                  msg: "Extra inputs are not permitted"
                }
              ]
            }
          }),
          {
            status: 422,
            headers: { "Content-Type": "application/json" }
          }
        );
      }
      return new Response(
        JSON.stringify({
          data: {
            candidates: [
              {
                text: "孤灯犹照未归人",
                route: "novel",
                reason: "旧后台重试候选",
                constraintState: "valid",
                evidenceIds: [],
                isAiAssociation: false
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
    render(
      <WorkspaceAiPanel
        project={project}
        targetLineIndex={0}
        fetchImpl={fetchImpl}
        onAdopt={vi.fn()}
      />
    );

    await screen.findByText("DeepSeek 已配置");
    fireEvent.click(screen.getByRole("button", { name: "请求局部候选" }));

    expect(await screen.findByText("孤灯犹照未归人")).toBeTruthy();
    expect(
      screen.getByText(/当前后台版本尚未接收减少方向/)
    ).toBeTruthy();
    await waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(3));
    const firstBody = JSON.parse(
      String(fetchImpl.mock.calls[1]?.[1]?.body)
    ) as Record<string, unknown>;
    const retryBody = JSON.parse(
      String(fetchImpl.mock.calls[2]?.[1]?.body)
    ) as Record<string, unknown>;
    expect(firstBody.avoidRoutes).toEqual(["safe"]);
    expect(retryBody).not.toHaveProperty("avoidRoutes");
  });

  it("clears the old-backend notice when restored preferences are no longer sent", async () => {
    const candidateBodies: Array<Record<string, unknown>> = [];
    const fetchImpl = withConfiguredConfig(async (_input, init) => {
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      candidateBodies.push(body);
      if (Array.isArray(body.avoidRoutes)) {
        return new Response(
          JSON.stringify({
            error: {
              code: "VALIDATION_ERROR",
              message: "请求参数校验失败。",
              details: [
                {
                  loc: ["body", "avoidRoutes"],
                  msg: "Extra inputs are not permitted"
                }
              ]
            }
          }),
          {
            status: 422,
            headers: { "Content-Type": "application/json" }
          }
        );
      }
      return new Response(
        JSON.stringify({
          data: {
            candidates:
              candidateBodies.length === 1
                ? [
                    {
                      text: "秋色满江天欲晚",
                      route: "safe",
                      reason: "稳妥候选",
                      constraintState: "valid",
                      evidenceIds: [],
                      isAiAssociation: false
                    },
                    {
                      text: "孤灯犹照未归人",
                      route: "novel",
                      reason: "创新候选",
                      constraintState: "valid",
                      evidenceIds: [],
                      isAiAssociation: false
                    }
                  ]
                : [
                    {
                      text: "江月何年初照人",
                      route: "novel",
                      reason: "恢复后的新候选",
                      constraintState: "valid",
                      evidenceIds: [],
                      isAiAssociation: false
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
    render(
      <WorkspaceAiPanel
        project={project}
        targetLineIndex={0}
        fetchImpl={fetchImpl}
        onAdopt={vi.fn()}
      />
    );

    await screen.findByText("DeepSeek 已配置");
    fireEvent.click(screen.getByRole("button", { name: "请求局部候选" }));
    await screen.findByText("秋色满江天欲晚");
    fireEvent.click(
      screen.getAllByRole("button", { name: "减少此类方向" })[0]!
    );

    fireEvent.click(screen.getByRole("button", { name: "请求局部候选" }));
    expect(
      await screen.findByText(/当前后台版本尚未接收减少方向/)
    ).toBeTruthy();
    expect(candidateBodies[1]).toHaveProperty("avoidRoutes", ["safe"]);
    expect(candidateBodies[2]).not.toHaveProperty("avoidRoutes");

    fireEvent.click(screen.getByRole("button", { name: "恢复全部方向" }));
    fireEvent.click(screen.getByRole("button", { name: "请求局部候选" }));

    expect(await screen.findByText("江月何年初照人")).toBeTruthy();
    await waitFor(() => expect(candidateBodies).toHaveLength(4));
    expect(candidateBodies[3]).not.toHaveProperty("avoidRoutes");
    expect(
      screen.queryByText(/当前后台版本尚未接收减少方向/)
    ).toBeNull();
  });

  it("clears candidates when the active line changes", async () => {
    const activeProject = {
      ...project,
      lines: project.lines.map((line, index) =>
        index === 0
          ? { ...line, text: "秋色满江天欲暮" }
          : index === 1
            ? { ...line, text: "孤帆一片日边来" }
            : line
      )
    };
    const fetchImpl = withConfiguredConfig(
      async () =>
        new Response(
          JSON.stringify({
            data: {
              candidates: [
                {
                  text: "秋色满江天欲晚",
                  route: "safe",
                  reason: "候选甲",
                  constraintState: "valid",
                  evidenceIds: [],
                  isAiAssociation: false
                }
              ]
            }
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" }
          }
        )
    );
    const { rerender } = render(
      <WorkspaceAiPanel
        project={activeProject}
        targetLineIndex={0}
        fetchImpl={fetchImpl}
        onAdopt={vi.fn()}
      />
    );

    await screen.findByText("DeepSeek 已配置");
    fireEvent.click(screen.getByRole("button", { name: "请求局部候选" }));
    await screen.findByText("秋色满江天欲晚");

    rerender(
      <WorkspaceAiPanel
        project={activeProject}
        targetLineIndex={1}
        fetchImpl={fetchImpl}
        onAdopt={vi.fn()}
      />
    );
    expect(screen.queryByText("秋色满江天欲晚")).toBeNull();
  });

  it("discards a late candidate even if the transport ignores cancellation", async () => {
    let finish!: (response: Response) => void;
    const fetchImpl = withConfiguredConfig(() => new Promise<Response>(resolve => { finish = resolve; }));
    const props = { project, fetchImpl, onAdopt: vi.fn() };
    const { rerender } = render(<WorkspaceAiPanel {...props} targetLineIndex={1} />);
    await screen.findByText("DeepSeek 已配置");
    fireEvent.click(screen.getByRole("button", { name: "请求局部候选" }));
    rerender(<WorkspaceAiPanel {...props} targetLineIndex={3} />);
    await act(async () => {
      finish(Response.json({ data: { candidates: [{ text: "薄雪初明见履痕", reason: "迟到的结果",
        evidenceIds: [], route: "safe", constraintState: "valid", isAiAssociation: false }] } }));
    });
    expect(screen.queryByText("薄雪初明见履痕")).toBeNull();
    expect(screen.queryByRole("button", { name: "采用到第 4 句" })).toBeNull();
  });

  it("explains that changing the active line cancelled a pending request", async () => {
    const fetchImpl = withConfiguredConfig(
      async (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        })
    );
    const { rerender } = render(
      <WorkspaceAiPanel
        project={project}
        targetLineIndex={0}
        fetchImpl={fetchImpl}
        onAdopt={vi.fn()}
      />
    );

    await screen.findByText("DeepSeek 已配置");
    fireEvent.click(screen.getByRole("button", { name: "请求局部候选" }));
    expect(screen.getByText(/已等待/)).toBeTruthy();

    rerender(
      <WorkspaceAiPanel
        project={project}
        targetLineIndex={1}
        fetchImpl={fetchImpl}
        onAdopt={vi.fn()}
      />
    );

    expect(
      await screen.findByText(/已切换当前句，原 AI 请求已取消/)
    ).toBeTruthy();
    expect(screen.queryByText(/已等待/)).toBeNull();
  });

  it("explains that editing the poem cancelled a pending request", async () => {
    const fetchImpl = withConfiguredConfig(
      async (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        })
    );
    const { rerender } = render(
      <WorkspaceAiPanel
        project={project}
        targetLineIndex={0}
        fetchImpl={fetchImpl}
        onAdopt={vi.fn()}
      />
    );

    await screen.findByText("DeepSeek 已配置");
    fireEvent.click(screen.getByRole("button", { name: "请求局部候选" }));
    expect(screen.getByText(/已等待/)).toBeTruthy();

    rerender(
      <WorkspaceAiPanel
        project={{
          ...project,
          lines: project.lines.map((line, index) =>
            index === 0 ? { ...line, text: "秋色满江天欲晚" } : line
          )
        }}
        targetLineIndex={0}
        fetchImpl={fetchImpl}
        onAdopt={vi.fn()}
      />
    );

    expect(
      await screen.findByText(/正文或创作上下文已变化，原 AI 请求已取消/)
    ).toBeTruthy();
    expect(screen.queryByText(/已等待/)).toBeNull();
  });

  it("clears AI results when the poem text changes", async () => {
    const activeProject = {
      ...project,
      lines: project.lines.map((line, index) =>
        index === 0 ? { ...line, text: "秋色满江天欲暮" } : line
      )
    };
    const fetchImpl = withConfiguredConfig(
      async () =>
        new Response(
          JSON.stringify({
            data: {
              candidates: [
                {
                  text: "秋色满江天欲晚",
                  route: "safe",
                  reason: "候选甲",
                  constraintState: "valid",
                  evidenceIds: [],
                  isAiAssociation: false
                }
              ]
            }
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" }
          }
        )
    );
    const { rerender } = render(
      <WorkspaceAiPanel
        project={activeProject}
        targetLineIndex={0}
        fetchImpl={fetchImpl}
        onAdopt={vi.fn()}
      />
    );

    await screen.findByText("DeepSeek 已配置");
    fireEvent.click(screen.getByRole("button", { name: "请求局部候选" }));
    await screen.findByText("秋色满江天欲晚");

    rerender(
      <WorkspaceAiPanel
        project={{
          ...activeProject,
          lines: activeProject.lines.map((line, index) =>
            index === 0 ? { ...line, text: "秋色满江天已暮" } : line
          )
        }}
        targetLineIndex={0}
        fetchImpl={fetchImpl}
        onAdopt={vi.fn()}
      />
    );

    expect(screen.queryByText("秋色满江天欲晚")).toBeNull();
  });

  it("shows action-specific progress and cancels a pending request", async () => {
    const fetchImpl = withConfiguredConfig(
      async (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        })
    );
    render(
      <WorkspaceAiPanel
        project={project}
        targetLineIndex={0}
        fetchImpl={fetchImpl}
        onAdopt={vi.fn()}
      />
    );

    await screen.findByText("DeepSeek 已配置");
    fireEvent.click(screen.getByRole("button", { name: "请求局部候选" }));
    expect(
      screen.getByRole("button", { name: "正在生成局部候选…" })
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "取消请求" }));

    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain("已取消")
    );
    expect(
      (screen.getByRole("button", { name: "请求局部候选" }) as HTMLButtonElement)
        .disabled
    ).toBe(false);
  });
});
