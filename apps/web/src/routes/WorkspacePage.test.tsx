import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

import {
  advanceCreationStage,
  createBlankProject,
  type PoemProject
} from "@zhuoju/poetry-core";

import {
  addCorpusReferences,
  applyBriefRoutes,
  createSeedContext,
  selectDirection
} from "../features/brief/creationContext";
import { ProjectRepositoryProvider } from "../lib/db/ProjectRepositoryContext";
import { WorkspacePage } from "./WorkspacePage";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function createProjectWithText(): PoemProject {
  const project = createBlankProject({
    id: "project-selection",
    title: "选字测试",
    form: "qijue",
    now: "2026-11-17T00:00:00Z"
  });
  const lines = [
    "秋色满江天欲暮",
    "孤帆一片日边来",
    "长风吹起芦花雪",
    "归雁声声入客怀"
  ];
  return {
    ...project,
    lines: project.lines.map((line, index) => ({
      ...line,
      text: lines[index] ?? ""
    }))
  };
}

function createProjectWithContext(): PoemProject {
  const now = "2026-11-21T12:00:00.000Z";
  const routed = applyBriefRoutes(
    createSeedContext("孤灯", now),
    [
      {
        kind: "safe",
        title: "灯在，人未归",
        structure: "起灯，承夜，转人，合未归",
        materialDirections: ["门扉", "更漏"],
        risk: "避免直说孤独。"
      },
      {
        kind: "novel",
        title: "灯为旧证",
        structure: "起灯，承旧物，转时间，合现实",
        materialDirections: ["灯花", "窗纸"],
        risk: "象征不能过重。"
      },
      {
        kind: "contrarian",
        title: "并非为人守灯",
        structure: "起守候，承反转，转自守，合灯明",
        materialDirections: ["灯油", "空屋"],
        risk: "不要滑向说理。"
      }
    ],
    now
  );
  const withReferences = addCorpusReferences(
    routed,
    "孤灯不明思欲绝",
    [
      {
        source: {
          id: "workspace-source",
          lineText: "孤灯不明思欲绝",
          title: "《孤灯》",
          author: "李白",
          dynasty: "唐",
          sourceName: "本地诗词语料",
          sourceUrl: "https://example.com/poem"
        }
      }
    ],
    now
  );
  const context = selectDirection(
    withReferences,
    withReferences.directions[0]!.id,
    "qijue",
    now
  );
  const project = createBlankProject({
    id: "project-context",
    title: "孤灯",
    form: "qijue",
    creationContext: context,
    now
  });
  return {
    ...project,
    lines: project.lines.map((line, index) => ({
      ...line,
      text:
        ["秋色满江天欲暮", "孤帆一片日边来", "长风吹起芦花雪", "归雁声声入客怀"][
          index
        ] ?? ""
    }))
  };
}

function stubSimilarityFetch() {
  const fetchMock = vi.fn().mockImplementation(() =>
    Promise.resolve(
      new Response(
        JSON.stringify({
          data: {
            matches: [
              {
                level: "thematic",
                score: 0.5,
                source: {
                  id: "source-1",
                  lineText: "清霜九月天",
                  title: "雨",
                  author: "杜甫",
                  dynasty: "唐",
                  sourceName: "测试语料",
                  sourceUrl: null
                }
              }
            ]
          }
        }),
        { headers: { "Content-Type": "application/json" } }
      )
    )
  );
  return fetchMock;
}

function stubImageryFetch(configured = true) {
  const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
    if (String(input).endsWith("/assistant/config")) {
      return Response.json({
        data: {
          configured,
          model: configured ? "deepseek-v4-pro" : ""
        }
      });
    }

    const body = JSON.parse(String(init?.body)) as {
      text: string;
      useAi?: boolean;
    };
    return Response.json({
      data: {
        queryTerms: [
          { term: "雪", category: "天象" },
          { term: "孤舟", category: "人事" }
        ],
        queryMoods: ["孤寂"],
        matches: [
          {
            score: 0.72,
            sharedTerms: ["雪", "孤舟"],
            sharedCategories: ["天象", "人事"],
            moods: ["孤寂"],
            source: {
              id: "jiangxue-1",
              lineText: "孤舟蓑笠翁",
              title: "江雪",
              author: "柳宗元",
              dynasty: "唐",
              sourceName: "全唐诗"
            },
            ...(body.useAi
              ? { ai: { level: "same_imagery", reason: "同写江雪寒寂。" } }
              : {})
          }
        ],
        ai: { status: body.useAi ? "applied" : "disabled" }
      }
    });
  });
  return fetchMock;
}

function stubWholePoemSimilarityFetch() {
  const sources = {
    秋色满江天欲暮: {
      id: "source-line-1",
      lineText: "秋色满江天欲暮",
      title: "秋江",
      author: "王维",
      dynasty: "唐",
      sourceName: "测试语料"
    },
    孤帆一片日边来: {
      id: "source-line-2",
      lineText: "孤帆一片日边来",
      title: "望天门山",
      author: "李白",
      dynasty: "唐",
      sourceName: "测试语料"
    },
    长风吹起芦花雪: {
      id: "source-line-3",
      lineText: "长风吹起芦花雪",
      title: "芦花",
      author: "刘长卿",
      dynasty: "唐",
      sourceName: "测试语料"
    }
  } as const;
  const pending: Array<{ text: string; resolve: () => void }> = [];
  const fetchMock = vi.fn<typeof fetch>(async (_input, init) => {
    const body = JSON.parse(String(init?.body)) as { text: string };
    return new Promise<Response>((resolve) => {
      pending.push({
        text: body.text,
        resolve: () =>
          resolve(
            new Response(
              JSON.stringify({
                data: {
                  matches: [
                    {
                      level: "exact",
                      score: 1,
                      source: sources[body.text as keyof typeof sources]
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
      });
    });
  });
  return { fetchMock, pending };
}

function createRepository(project: PoemProject) {
  return {
    createProject: vi.fn(),
    getProject: vi.fn().mockResolvedValue(project),
    listProjects: vi.fn(),
    saveProject: vi.fn().mockResolvedValue(undefined),
    deleteProject: vi.fn(),
    listDeletedProjects: vi.fn().mockResolvedValue([]),
    restoreProject: vi.fn(),
    purgeProject: vi.fn()
  };
}

function LocationProbe() {
  const location = useLocation();
  return (
    <p data-testid="location-probe">
      {location.pathname}
      {location.search}
    </p>
  );
}

describe("WorkspacePage character locking", () => {
  it("saves an interpretation without calling AI when no target is selected", async () => {
    const project = createProjectWithContext();
    const repository = createRepository(project);
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);
    render(
      <ProjectRepositoryProvider repository={repository}>
        <MemoryRouter initialEntries={[`/workspace/${project.id}`]}>
          <Routes>
            <Route path="/workspace/:id" element={<WorkspacePage />} />
          </Routes>
        </MemoryRouter>
      </ProjectRepositoryProvider>
    );

    fireEvent.click(await screen.findByTestId("workspace-context-summary"));
    fireEvent.click(
      screen.getByRole("button", { name: "补充理解并更新" })
    );
    fireEvent.change(
      screen.getByPlaceholderText(/后来觉得等待的不是某个人/),
      { target: { value: "等待的是时间本身。" } }
    );
    fireEvent.click(screen.getByRole("button", { name: "仅保存理解" }));

    await waitFor(() => expect(repository.saveProject).toHaveBeenCalled());
    const saved = repository.saveProject.mock.calls.at(-1)?.[0] as PoemProject;
    expect(saved.creationContext?.interpretations?.at(-1)).toMatchObject({
      text: "等待的是时间本身。",
      status: "saved",
      appliedTargets: []
    });
    expect(
      fetchMock.mock.calls.some(([input]) =>
        String(input).endsWith("/context/evolve")
      )
    ).toBe(false);
  });

  it("applies a selected multi-target context update while preserving the direction", async () => {
    const project = createProjectWithContext();
    const repository = createRepository(project);
    const selectedDirection = project.creationContext?.directions.find(
      (direction) => direction.status === "selected"
    );
    let evolveBody: Record<string, unknown> | null = null;
    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      if (!String(input).endsWith("/context/evolve")) {
        return Response.json({ data: { matches: [] } });
      }
      evolveBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return Response.json({
        data: {
          requestId: evolveBody.requestId,
          revision: Number(evolveBody.contextRevision) + 1,
          appliedTargets: ["directions", "questions"],
          directions: [
            {
              kind: "safe",
              title: "灯在旧城",
              structure: "起灯，承旧城，转人事，合余温",
              materialDirections: ["旧街"],
              risk: "避免泛写。"
            },
            {
              kind: "novel",
              title: "灯照空席",
              structure: "以物观人",
              materialDirections: ["空席"],
              risk: "避免刻意。"
            },
            {
              kind: "contrarian",
              title: "熄灯出门",
              structure: "先守后放",
              materialDirections: ["门扉"],
              risk: "收束要克制。"
            }
          ],
          questions: [
            {
              prompt: "时间过去以后，留灯还有必要吗？",
              options: ["保留", "熄灭"],
              whyItMatters: "决定结尾的动作。"
            }
          ]
        }
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    render(
      <ProjectRepositoryProvider repository={repository}>
        <MemoryRouter initialEntries={[`/workspace/${project.id}`]}>
          <Routes>
            <Route path="/workspace/:id" element={<WorkspacePage />} />
          </Routes>
        </MemoryRouter>
      </ProjectRepositoryProvider>
    );

    fireEvent.click(await screen.findByTestId("workspace-context-summary"));
    fireEvent.click(
      screen.getByRole("button", { name: "补充理解并更新" })
    );
    fireEvent.change(
      screen.getByPlaceholderText(/后来觉得等待的不是某个人/),
      { target: { value: "末句要落回动作。" } }
    );
    fireEvent.click(screen.getByRole("checkbox", { name: /方向路线/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /递进问题/ }));
    fireEvent.click(
      screen.getByRole("button", { name: "保存并更新所选内容" })
    );

    await waitFor(() => {
      expect(evolveBody).toMatchObject({
        targets: ["directions", "questions"],
        questionMode: "deepen",
        note: "末句要落回动作。"
      });
    });
    await waitFor(() => {
      const savedCalls = repository.saveProject.mock.calls.map(
        ([saved]) => saved as PoemProject
      );
      const applied = savedCalls.find((saved) =>
        saved.creationContext?.questions.some(
          (question) => question.round === 2
        )
      );
      expect(applied).toBeTruthy();
      expect(
        applied?.creationContext?.directions.find(
          (direction) => direction.status === "selected"
        )?.id
      ).toBe(selectedDirection?.id);
      expect(applied?.creationContext?.skeleton).toEqual(
        project.creationContext?.skeleton
      );
    });
  });

  it("opens allusion search on the allusions tab with the current seed", async () => {
    const project = createProjectWithContext();
    const repository = createRepository(project);
    const allusionLoader = vi.fn(async () => ({
      version: "test-v1",
      records: [],
      loadDetails: vi.fn()
    }));
    render(
      <ProjectRepositoryProvider repository={repository}>
        <MemoryRouter initialEntries={[`/workspace/${project.id}`]}>
          <Routes>
            <Route
              path="/workspace/:id"
              element={<WorkspacePage allusionLoader={allusionLoader} />}
            />
            <Route path="/library" element={<LocationProbe />} />
          </Routes>
        </MemoryRouter>
      </ProjectRepositoryProvider>
    );

    fireEvent.click(await screen.findByTestId("workspace-context-summary"));
    fireEvent.click(
      await screen.findByRole("button", { name: "查看更多典故" })
    );

    expect(
      (await screen.findByTestId("location-probe")).textContent
    ).toBe("/library?tab=allusions&q=%E7%81%AF");
  });

  it("opens context beside the editor on demand", async () => {
    const project = createProjectWithContext();
    const repository = createRepository(project);
    render(
      <ProjectRepositoryProvider repository={repository}>
        <MemoryRouter initialEntries={[`/workspace/${project.id}`]}>
          <Routes>
            <Route path="/workspace/:id" element={<WorkspacePage />} />
          </Routes>
        </MemoryRouter>
      </ProjectRepositoryProvider>
    );

    const toggle = await screen.findByRole("button", { name: /^题意$/ });
    const firstLine = await screen.findByLabelText("第 1 句，七言");
    expect(screen.queryByTestId("workspace-context-slot")).toBeNull();
    fireEvent.click(toggle);

    const contextSlot = screen.getByTestId("workspace-context-slot");
    const editorSlot = screen.getByTestId("workspace-editor-slot");
    expect(contextSlot.contains(screen.getByLabelText("主题"))).toBe(true);
    expect(editorSlot.contains(firstLine)).toBe(true);
    expect(screen.getByLabelText("第 1 句，七言")).toBe(firstLine);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(contextSlot.querySelector(".context-stage")?.textContent).toBe("全篇");
    expect(screen.getAllByText("灯在，人未归").length).toBeGreaterThan(0);
    for (const role of ["起", "承", "转", "合"]) {
      expect(screen.getAllByText(role).length).toBeGreaterThan(0);
    }
    expect(screen.getByRole("heading", { name: "本地古句" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "AI 联想" })).toBeTruthy();
  });

  it("shows local allusion recommendations and persists a pinned reference", async () => {
    const project = createProjectWithContext();
    const repository = createRepository(project);
    const allusionLoader = vi.fn(async () => ({
      version: "test-v1",
      records: [
        {
          id: "allusion-lamp",
          headword: "孤灯夜坐",
          aliases: ["孤灯"],
          category: "情思",
          summary: "写独夜与等待。",
          themes: ["等待", "夜"],
          emotions: ["孤独"],
          scenes: ["夜"],
          status: "verified" as const,
          sourceName: "测试原典",
          sourceUrl: "https://example.org/allusion",
          sourceTier: "secondary" as const,
          creationMethod: "human_verified",
          dataVersion: "test-v1"
        }
      ],
      loadDetails: vi.fn()
    }));
    render(
      <ProjectRepositoryProvider repository={repository}>
        <MemoryRouter initialEntries={[`/workspace/${project.id}`]}>
          <Routes>
            <Route
              path="/workspace/:id"
              element={<WorkspacePage allusionLoader={allusionLoader} />}
            />
          </Routes>
        </MemoryRouter>
      </ProjectRepositoryProvider>
    );

    fireEvent.click(await screen.findByRole("button", { name: /^题意$/ }));
    const recommendations = await screen.findByText("典故推荐", { exact: true });
    expect(recommendations.closest("details")?.open).toBe(false);
    fireEvent.click(recommendations);
    expect(recommendations.closest("details")?.open).toBe(true);
    expect(screen.getByText("孤灯夜坐")).toBeTruthy();

    fireEvent.click(
      screen.getByRole("button", { name: "固定典故“孤灯夜坐”" })
    );

    await waitFor(() => expect(repository.saveProject).toHaveBeenCalled());
    const saved = repository.saveProject.mock.calls.at(-1)?.[0] as PoemProject;
    expect(saved.creationContext?.references).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: "verified_allusion",
          referenceId: "allusion-lamp",
          status: "pinned"
        })
      ])
    );
  });

  it("persists a user answer and a different selected direction once each", async () => {
    const project = advanceCreationStage(
      createProjectWithContext(),
      "2026-11-21T12:01:00.000Z"
    );
    const context = project.creationContext!;
    const originalDirectionId = context.directions.find(
      (direction) => direction.status === "selected"
    )!.id;
    const nextDirection = context.directions[1]!;
    const repository = createRepository(project);
    render(
      <ProjectRepositoryProvider repository={repository}>
        <MemoryRouter initialEntries={[`/workspace/${project.id}`]}>
          <Routes>
            <Route path="/workspace/:id" element={<WorkspacePage />} />
          </Routes>
        </MemoryRouter>
      </ProjectRepositoryProvider>
    );

    fireEvent.click(await screen.findByRole("button", { name: /^题意$/ }));
    fireEvent.click(screen.getByText("方向问题", { exact: true }));
    fireEvent.click(screen.getByText("已选方向", { exact: true }));
    const answerButton = await screen.findByRole("radio", {
      name: "等待与未归"
    });
    const directionButton = screen.getByRole("button", {
      name: /灯为旧证/
    });
    expect((answerButton as HTMLInputElement).disabled).toBe(false);
    expect((directionButton as HTMLButtonElement).disabled).toBe(false);

    fireEvent.click(answerButton);
    await waitFor(() => expect(repository.saveProject).toHaveBeenCalledTimes(1));

    const answeredProject = repository.saveProject.mock.calls[0]?.[0] as PoemProject;
    expect(answeredProject.creationContext?.questions[0]).toMatchObject({
      status: "answered",
      answer: "等待与未归",
      origin: "user"
    });
    expect(
      answeredProject.creationContext?.directions.find(
        (direction) => direction.status === "selected"
      )?.id
    ).toBe(originalDirectionId);
    expect(answeredProject.creationContext?.revision).toBe(
      context.revision + 1
    );

    fireEvent.click(directionButton);
    await waitFor(() => expect(repository.saveProject).toHaveBeenCalledTimes(2));

    const selectedProject =
      repository.saveProject.mock.calls[1]?.[0] as PoemProject;
    expect(selectedProject.creationContext?.questions[0]).toMatchObject({
      status: "answered",
      answer: "等待与未归",
      origin: "user"
    });
    expect(
      selectedProject.creationContext?.directions.find(
        (direction) => direction.status === "selected"
      )?.id
    ).toBe(nextDirection.id);
    expect(selectedProject.creationContext?.revision).toBe(
      context.revision + 2
    );
  });

  it("shows a compact legacy brief fallback when context is absent", async () => {
    const project = createProjectWithText();
    const repository = createRepository(project);
    render(
      <ProjectRepositoryProvider repository={repository}>
        <MemoryRouter initialEntries={[`/workspace/${project.id}`]}>
          <Routes>
            <Route path="/workspace/:id" element={<WorkspacePage />} />
          </Routes>
        </MemoryRouter>
      </ProjectRepositoryProvider>
    );

    fireEvent.click(await screen.findByRole("button", { name: /^题意$/ }));
    expect(await screen.findByText(/旧项目没有正式创作上下文/)).toBeTruthy();
  });

  it("labels a direct-start context without calling it a legacy project", async () => {
    const now = "2026-11-22T08:00:00.000Z";
    const project = createBlankProject({
      id: "direct-start",
      title: "未命名诗稿",
      form: "qijue",
      creationContext: createSeedContext("尚无种子，直接起句", now),
      now
    });
    const repository = createRepository(project);
    render(
      <ProjectRepositoryProvider repository={repository}>
        <MemoryRouter initialEntries={[`/workspace/${project.id}`]}>
          <Routes>
            <Route path="/workspace/:id" element={<WorkspacePage />} />
          </Routes>
        </MemoryRouter>
      </ProjectRepositoryProvider>
    );

    fireEvent.click(await screen.findByRole("button", { name: /^题意$/ }));
    expect(screen.getByRole("heading", { name: "创作线索" })).toBeTruthy();
    expect(screen.queryByText("原始输入")).toBeNull();
    expect(screen.getByTestId("workspace-context-scroll").querySelector("blockquote")).toBeNull();
    expect(
      screen.queryByText(/旧项目没有正式创作上下文/)
    ).toBeNull();
  });

  it("opens and closes AI assistance without keeping it in the writing column", async () => {
    const project = createProjectWithText();
    const repository = createRepository(project);
    render(
      <ProjectRepositoryProvider repository={repository}>
        <MemoryRouter initialEntries={[`/workspace/${project.id}`]}>
          <Routes>
            <Route path="/workspace/:id" element={<WorkspacePage />} />
          </Routes>
        </MemoryRouter>
      </ProjectRepositoryProvider>
    );

    await screen.findByRole("heading", { name: "创作工作台" });
    expect(screen.queryByRole("heading", { name: "材料与 AI" })).toBeNull();

    fireEvent.click(await screen.findByText("工具", { exact: true }));
    fireEvent.click(screen.getByRole("button", { name: "AI 助手" }));
    expect(
      await screen.findByRole("heading", { name: "材料与 AI" })
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "关闭 AI 助手" }));
    expect(screen.queryByRole("heading", { name: "材料与 AI" })).toBeNull();
  });

  it("does not advance the AI target line when persisted adoption fails", async () => {
    const project = createProjectWithText();
    const repository = createRepository(project);
    repository.saveProject.mockRejectedValueOnce(new Error("本地磁盘已满。"));
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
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
            variants: [
              {
                kind: "safe",
                lines: ["一二三四五六七", "二二三四五六七", "三二三四五六七", "四二三四五六七"],
                rationale: "稳妥"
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
    vi.stubGlobal("fetch", fetchMock);
    render(
      <ProjectRepositoryProvider repository={repository}>
        <MemoryRouter initialEntries={[`/workspace/${project.id}`]}>
          <Routes>
            <Route path="/workspace/:id" element={<WorkspacePage />} />
          </Routes>
        </MemoryRouter>
      </ProjectRepositoryProvider>
    );

    fireEvent.click(await screen.findByText("工具", { exact: true }));
    fireEvent.click(await screen.findByRole("button", { name: "AI 助手" }));
    await screen.findByText("DeepSeek 已配置");
    fireEvent.click(screen.getByRole("button", { name: "生成三份初稿" }));
    fireEvent.click(
      (await screen.findAllByRole("button", { name: "采用此句" }))[0]!
    );

    expect(await screen.findByText("采用失败，请重试")).toBeTruthy();
    expect(screen.queryByText("已采用 · 稳妥稿")).toBeNull();
    expect(
      (screen.getByLabelText("第 1 句，七言") as HTMLInputElement).value
    ).toBe("秋色满江天欲暮");
    expect(
      screen.getByText("当前处理：第 1 句“秋色满江天欲暮”")
    ).toBeTruthy();
    expect(repository.saveProject).toHaveBeenCalledOnce();
  });

  it("advances the AI target line only after persisted adoption succeeds", async () => {
    const project = createProjectWithText();
    const repository = createRepository(project);
    let resolveSave!: () => void;
    repository.saveProject.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        resolveSave = resolve;
      })
    );
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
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
            variants: [
              {
                kind: "safe",
                lines: ["一二三四五六七", "二二三四五六七", "三二三四五六七", "四二三四五六七"],
                rationale: "稳妥"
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
    vi.stubGlobal("fetch", fetchMock);
    render(
      <ProjectRepositoryProvider repository={repository}>
        <MemoryRouter initialEntries={[`/workspace/${project.id}`]}>
          <Routes>
            <Route path="/workspace/:id" element={<WorkspacePage />} />
          </Routes>
        </MemoryRouter>
      </ProjectRepositoryProvider>
    );

    fireEvent.click(await screen.findByText("工具", { exact: true }));
    fireEvent.click(await screen.findByRole("button", { name: "AI 助手" }));
    await screen.findByText("DeepSeek 已配置");
    fireEvent.click(screen.getByRole("button", { name: "生成三份初稿" }));
    fireEvent.click(
      (await screen.findAllByRole("button", { name: "采用此句" }))[0]!
    );

    expect(screen.queryByText("已采用 · 稳妥稿")).toBeNull();
    expect(screen.getByText(/当前处理：第 1 句/)).toBeTruthy();
    await waitFor(() => expect(repository.saveProject).toHaveBeenCalledOnce());

    await act(async () => {
      resolveSave();
      await Promise.resolve();
    });

    expect(await screen.findByText("已采用 · 稳妥稿")).toBeTruthy();
    expect(
      screen.getByText("当前处理：第 2 句“孤帆一片日边来”")
    ).toBeTruthy();
  });

  it("keeps the selected character range when requesting local candidates", async () => {
    const project = createProjectWithText();
    project.lines[0] = {
      ...project.lines[0]!,
      text: "春风又绿江南岸"
    };
    const repository = createRepository(project);
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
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
        JSON.stringify({ data: { candidates: [] } }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" }
        }
      );
    });
    vi.stubGlobal("fetch", fetchMock);
    render(
      <ProjectRepositoryProvider repository={repository}>
        <MemoryRouter initialEntries={[`/workspace/${project.id}`]}>
          <Routes>
            <Route path="/workspace/:id" element={<WorkspacePage />} />
          </Routes>
        </MemoryRouter>
      </ProjectRepositoryProvider>
    );

    const thirdCharacter = await screen.findByRole("button", {
      name: "第 1 句第 3 字“又”"
    });
    thirdCharacter.focus();
    fireEvent.keyDown(thirdCharacter, { key: "ArrowRight", shiftKey: true });
    fireEvent.keyDown(
      screen.getByRole("button", { name: "第 1 句第 4 字“绿”" }),
      { key: "ArrowRight", shiftKey: true }
    );
    fireEvent.click(await screen.findByText("工具", { exact: true }));
    fireEvent.click(screen.getByRole("button", { name: "AI 助手" }));
    await screen.findByText("DeepSeek 已配置");
    fireEvent.click(screen.getByRole("button", { name: "请求局部候选" }));

    await waitFor(() => {
      const candidateCall = fetchMock.mock.calls.find(([input]) =>
        String(input).endsWith("/assist/candidates")
      );
      expect(candidateCall).toBeTruthy();
      expect(
        JSON.parse(String(candidateCall?.[1]?.body))
      ).toMatchObject({
        level: "word",
        currentText: "又绿江",
        locks: []
      });
    });
  });

  it("uses the unlocked middle when the selected character is locked", async () => {
    const project = createProjectWithText();
    project.lines[0] = {
      ...project.lines[0]!,
      text: "忽闻檐角风铃语",
      locks: [
        { start: 0, end: 4, level: "word" },
        { start: 6, end: 7, level: "character" }
      ]
    };
    const repository = createRepository(project);
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      if (String(input).endsWith("/assistant/config")) {
        return Response.json({
          data: { configured: true, model: "deepseek-v4-pro" }
        });
      }
      return Response.json({ data: { candidates: [] } });
    });
    vi.stubGlobal("fetch", fetchMock);
    render(
      <ProjectRepositoryProvider repository={repository}>
        <MemoryRouter initialEntries={[`/workspace/${project.id}`]}>
          <Routes>
            <Route path="/workspace/:id" element={<WorkspacePage />} />
          </Routes>
        </MemoryRouter>
      </ProjectRepositoryProvider>
    );

    fireEvent.click(
      await screen.findByLabelText(/第 1 句第 7 字“语”/)
    );
    fireEvent.click(await screen.findByText("工具", { exact: true }));
    fireEvent.click(screen.getByRole("button", { name: "AI 助手" }));
    await screen.findByText("DeepSeek 已配置");

    fireEvent.click(screen.getByRole("button", { name: "请求局部候选" }));

    await waitFor(() => {
      const candidateCall = fetchMock.mock.calls.find(([input]) =>
        String(input).endsWith("/assist/candidates")
      );
      expect(candidateCall).toBeTruthy();
      expect(JSON.parse(String(candidateCall?.[1]?.body))).toMatchObject({
        level: "word",
        currentText: "风铃",
        locks: []
      });
    });
  });

  it("starts with the brief collapsed and removes internal project IDs from view", async () => {
    const project = createProjectWithText();
    const repository = createRepository(project);
    render(
      <ProjectRepositoryProvider repository={repository}>
        <MemoryRouter initialEntries={[`/workspace/${project.id}`]}>
          <Routes>
            <Route path="/workspace/:id" element={<WorkspacePage />} />
          </Routes>
        </MemoryRouter>
      </ProjectRepositoryProvider>
    );

    const toggle = await screen.findByTestId("workspace-context-summary");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByTestId("workspace-context-disclosure")).toBeNull();
    expect(screen.queryByText(/项目 ID/)).toBeNull();

    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByTestId("workspace-context-disclosure")).toBeTruthy();
  });

  it("persists a brief change with exactly one creation-context revision bump", async () => {
    const project = advanceCreationStage(
      createProjectWithContext(),
      "2026-11-21T12:01:00.000Z"
    );
    const repository = createRepository(project);
    render(
      <ProjectRepositoryProvider repository={repository}>
        <MemoryRouter initialEntries={[`/workspace/${project.id}`]}>
          <Routes>
            <Route path="/workspace/:id" element={<WorkspacePage />} />
          </Routes>
        </MemoryRouter>
      </ProjectRepositoryProvider>
    );

    fireEvent.click(await screen.findByTestId("workspace-context-summary"));
    fireEvent.change(screen.getByLabelText("主题"), {
      target: { value: "旧灯照归人" }
    });

    await waitFor(() =>
      expect(repository.saveProject).toHaveBeenCalledWith(
        expect.objectContaining({
          brief: expect.objectContaining({ theme: "旧灯照归人" }),
          creationContext: expect.objectContaining({
            revision: project.creationContext!.revision + 1
          })
        }),
        expect.objectContaining({ id: project.id })
      )
    );
    expect(repository.saveProject).toHaveBeenCalledTimes(1);
  });

  it("does not create another revision when the brief is structurally unchanged", async () => {
    const project = advanceCreationStage(
      createProjectWithContext(),
      "2026-11-21T12:01:00.000Z"
    );
    const repository = createRepository(project);
    render(
      <ProjectRepositoryProvider repository={repository}>
        <MemoryRouter initialEntries={[`/workspace/${project.id}`]}>
          <Routes>
            <Route path="/workspace/:id" element={<WorkspacePage />} />
          </Routes>
        </MemoryRouter>
      </ProjectRepositoryProvider>
    );

    fireEvent.click(await screen.findByTestId("workspace-context-summary"));
    const themeInput = screen.getByLabelText("主题");
    fireEvent.change(themeInput, {
      target: { value: "旧灯照归人" }
    });
    await waitFor(() =>
      expect(repository.saveProject).toHaveBeenCalledTimes(1)
    );

    fireEvent.change(screen.getByLabelText("必含词"), {
      target: { value: "、" }
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(repository.saveProject).toHaveBeenCalledTimes(1);
  });

  it("renames the project title from the workspace", async () => {
    const project = createProjectWithText();
    const repository = createRepository(project);
    render(
      <ProjectRepositoryProvider repository={repository}>
        <MemoryRouter initialEntries={[`/workspace/${project.id}`]}>
          <Routes>
            <Route path="/workspace/:id" element={<WorkspacePage />} />
          </Routes>
        </MemoryRouter>
      </ProjectRepositoryProvider>
    );

    fireEvent.click(
      await screen.findByRole("button", { name: "重命名草稿" })
    );
    fireEvent.change(screen.getByLabelText("草稿标题"), {
      target: { value: "秋江晚望" }
    });
    fireEvent.click(screen.getByRole("button", { name: "保存标题" }));

    expect(
      await screen.findByRole("heading", { name: "秋江晚望", level: 2 })
    ).toBeTruthy();
    await waitFor(() =>
      expect(repository.saveProject).toHaveBeenCalledWith(
        expect.objectContaining({ title: "秋江晚望" }),
        expect.objectContaining({ id: project.id })
      )
    );
  });

  it("persists a character-range lock and can remove it", async () => {
    const project = createProjectWithText();
    const repository = createRepository(project);
    render(
      <ProjectRepositoryProvider repository={repository}>
        <MemoryRouter initialEntries={[`/workspace/${project.id}`]}>
          <Routes>
            <Route path="/workspace/:id" element={<WorkspacePage />} />
          </Routes>
        </MemoryRouter>
      </ProjectRepositoryProvider>
    );

    const firstCharacter = await screen.findByRole("button", {
      name: "第 2 句第 1 字“孤”"
    });
    fireEvent.click(firstCharacter);
    fireEvent.click(screen.getByRole("button", { name: "锁定此字" }));

    await waitFor(() => expect(repository.saveProject).toHaveBeenCalled());
    expect(repository.saveProject.mock.calls.at(-1)?.[0]).toMatchObject({
      lines: expect.arrayContaining([
        expect.objectContaining({
          text: "孤帆一片日边来",
          locks: [{ start: 0, end: 1, level: "character" }]
        })
      ])
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: "解除第 2 句第 1–1 字的锁定"
      })
    );
    await waitFor(() => expect(repository.saveProject).toHaveBeenCalledTimes(2));
    expect(repository.saveProject.mock.calls.at(-1)?.[0]).toMatchObject({
      lines: expect.arrayContaining([
        expect.objectContaining({
          text: "孤帆一片日边来",
          locks: []
        })
      ])
    });
  });

  it("undoes and redoes a line edit while reporting local save status", async () => {
    const project = createProjectWithText();
    const repository = createRepository(project);
    render(
      <ProjectRepositoryProvider repository={repository}>
        <MemoryRouter initialEntries={[`/workspace/${project.id}`]}>
          <Routes>
            <Route path="/workspace/:id" element={<WorkspacePage />} />
          </Routes>
        </MemoryRouter>
      </ProjectRepositoryProvider>
    );

    const input = await screen.findByLabelText("第 1 句，七言");
    fireEvent.change(input, { target: { value: "风清月白一江秋" } });

    await waitFor(() => expect(repository.saveProject).toHaveBeenCalled());
    expect(screen.getByText(/已保存到本地/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "撤销" }));
    expect((input as HTMLInputElement).value).toBe("秋色满江天欲暮");

    fireEvent.click(screen.getByRole("button", { name: "重做" }));
    expect((input as HTMLInputElement).value).toBe("风清月白一江秋");
  });

  it("advances the persisted creation stage when the poem becomes complete", async () => {
    const project = createProjectWithContext();
    const repository = createRepository(project);
    render(
      <ProjectRepositoryProvider repository={repository}>
        <MemoryRouter initialEntries={[`/workspace/${project.id}`]}>
          <Routes>
            <Route path="/workspace/:id" element={<WorkspacePage />} />
          </Routes>
        </MemoryRouter>
      </ProjectRepositoryProvider>
    );

    const input = await screen.findByLabelText("第 1 句，七言");
    fireEvent.change(input, { target: { value: "风清月白一江秋" } });

    await waitFor(() =>
      expect(repository.saveProject).toHaveBeenCalledWith(
        expect.objectContaining({
          creationContext: expect.objectContaining({
            stage: "full",
            revision: project.creationContext!.revision + 1
          })
        }),
        expect.objectContaining({ id: project.id })
      )
    );
    fireEvent.click(screen.getByTestId("workspace-context-summary"));
    expect(
      screen.getByTestId("workspace-context-scroll").querySelector(".context-stage")?.textContent
    ).toBe("全篇");
  });

  it("supports standard undo and redo keyboard shortcuts", async () => {
    const project = createProjectWithText();
    const repository = createRepository(project);
    render(
      <ProjectRepositoryProvider repository={repository}>
        <MemoryRouter initialEntries={[`/workspace/${project.id}`]}>
          <Routes>
            <Route path="/workspace/:id" element={<WorkspacePage />} />
          </Routes>
        </MemoryRouter>
      </ProjectRepositoryProvider>
    );

    const input = await screen.findByLabelText("第 1 句，七言");
    fireEvent.change(input, { target: { value: "风清月白一江秋" } });

    fireEvent.keyDown(window, { ctrlKey: true, key: "z" });
    expect((input as HTMLInputElement).value).toBe("秋色满江天欲暮");

    fireEvent.keyDown(window, { ctrlKey: true, key: "z", shiftKey: true });
    expect((input as HTMLInputElement).value).toBe("风清月白一江秋");
  });

  it("does not keep line-one similarity results after focusing line two", async () => {
    const project = createProjectWithText();
    const fetchMock = stubSimilarityFetch();
    const repository = createRepository(project);
    render(
      <ProjectRepositoryProvider repository={repository}>
        <MemoryRouter initialEntries={[`/workspace/${project.id}`]}>
          <Routes>
            <Route
              path="/workspace/:id"
              element={<WorkspacePage similarityFetchImpl={fetchMock} />}
            />
          </Routes>
        </MemoryRouter>
      </ProjectRepositoryProvider>
    );

    fireEvent.click(
      await screen.findByRole("button", { name: /当前句查重/ })
    );
    expect(
      await screen.findByText("清霜九月天", {}, { timeout: 10_000 })
    ).toBeTruthy();

    fireEvent.focus(screen.getByLabelText("第 2 句，七言"));

    await waitFor(() =>
      expect(screen.queryByText("清霜九月天")).toBeNull()
    );
    fireEvent.click(screen.getByRole("button", { name: /当前句查重/ }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenLastCalledWith(
        "/v1/similarity",
        expect.objectContaining({
          body: JSON.stringify({
            text: "孤帆一片日边来",
            limit: 8
          })
        })
      )
    );
    expect(await screen.findByText(/正在处理第 2 句/)).toBeTruthy();
  });

  it("keeps similarity results when selecting another character in the same line", async () => {
    const project = createProjectWithText();
    const fetchMock = stubSimilarityFetch();
    const repository = createRepository(project);
    render(
      <ProjectRepositoryProvider repository={repository}>
        <MemoryRouter initialEntries={[`/workspace/${project.id}`]}>
          <Routes>
            <Route
              path="/workspace/:id"
              element={<WorkspacePage similarityFetchImpl={fetchMock} />}
            />
          </Routes>
        </MemoryRouter>
      </ProjectRepositoryProvider>
    );

    fireEvent.click(
      await screen.findByRole("button", { name: /当前句查重/ })
    );
    expect(
      await screen.findByText("清霜九月天", {}, { timeout: 10_000 })
    ).toBeTruthy();

    fireEvent.click(
      screen.getByRole("button", { name: "第 1 句第 2 字“色”" })
    );
    expect(screen.getByText("清霜九月天")).toBeTruthy();
    expect(screen.getByText(/正在处理第 1 句/)).toBeTruthy();
  });

  it("switches the single check module between literal similarity and imagery", async () => {
    const project = createProjectWithText();
    const repository = createRepository(project);
    const similarityFetch = stubSimilarityFetch();
    const imageryFetch = stubImageryFetch(false);
    render(
      <ProjectRepositoryProvider repository={repository}>
        <MemoryRouter initialEntries={[`/workspace/${project.id}`]}>
          <Routes>
            <Route
              path="/workspace/:id"
              element={<WorkspacePage imageryFetchImpl={imageryFetch} similarityFetchImpl={similarityFetch} />}
            />
          </Routes>
        </MemoryRouter>
      </ProjectRepositoryProvider>
    );

    expect(
      await screen.findByRole("heading", { name: "查重与意象" })
    ).toBeTruthy();
    const currentLine = await screen.findByRole("button", { name: /当前句查重/ });
    expect(currentLine.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(currentLine);
    expect(
      await screen.findByText("清霜九月天", {}, { timeout: 10_000 })
    ).toBeTruthy();

    const imagery = screen.getByRole("button", { name: /意象相近/ });
    fireEvent.click(imagery);
    expect(await screen.findByRole("heading", { name: /意象相近/ }, { timeout: 5000 })).toBeTruthy();
    expect(imagery.getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByText("清霜九月天")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /当前句查重/ }));
    expect(
      await screen.findByText("清霜九月天", {}, { timeout: 10_000 })
    ).toBeTruthy();
  });

  it("opens the imagery panel for the focused line and asks AI to review", async () => {
    const project = createProjectWithText();
    const repository = createRepository(project);
    const fetchMock = stubImageryFetch();
    render(
      <ProjectRepositoryProvider repository={repository}>
        <MemoryRouter initialEntries={[`/workspace/${project.id}`]}>
          <Routes>
            <Route
              path="/workspace/:id"
              element={<WorkspacePage imageryFetchImpl={fetchMock} />}
            />
          </Routes>
        </MemoryRouter>
      </ProjectRepositoryProvider>
    );

    fireEvent.click(await screen.findByRole("button", { name: /意象相近/ }));

    expect(
      await screen.findByRole("heading", { name: /意象相近/ }, { timeout: 5000 })
    ).toBeTruthy();
    expect(screen.getByText(/正在处理第 1 句：“秋色满江天欲暮”/)).toBeTruthy();
    expect(screen.getByText("雪·天象")).toBeTruthy();
    expect(screen.getByText("孤舟·人事")).toBeTruthy();
    expect(screen.getByText("意境基调：孤寂")).toBeTruthy();
    expect(
      screen.getByText("孤舟蓑笠翁", { selector: "blockquote" })
    ).toBeTruthy();
    // Imagery recall is not a bibliographic hit, so no quotation action exists.
    expect(screen.queryByRole("button", { name: "标为明示集句" })).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith(
      "/v1/imagery",
      expect.objectContaining({
        body: JSON.stringify({
          text: "秋色满江天欲暮",
          limit: 6,
          useAi: false
        })
      })
    );

    fireEvent.click(
      await screen.findByRole("button", { name: "让 AI 复核意境" })
    );

    expect(await screen.findByText("AI 判断")).toBeTruthy();
    expect(screen.getByText("同写江雪寒寂。")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith(
      "/v1/imagery",
      expect.objectContaining({
        body: JSON.stringify({
          text: "秋色满江天欲暮",
          limit: 6,
          useAi: true
        })
      })
    );
  });

  it("checks every non-empty line from the whole-poem similarity button", async () => {
    const project = createProjectWithText();
    project.lines[3] = { ...project.lines[3]!, text: "" };
    const repository = createRepository(project);
    const { fetchMock, pending } = stubWholePoemSimilarityFetch();
    render(
      <ProjectRepositoryProvider repository={repository}>
        <MemoryRouter initialEntries={[`/workspace/${project.id}`]}>
          <Routes>
            <Route
              path="/workspace/:id"
              element={<WorkspacePage similarityFetchImpl={fetchMock} />}
            />
          </Routes>
        </MemoryRouter>
      </ProjectRepositoryProvider>
    );

    fireEvent.click(
      await screen.findByRole("button", { name: /全篇查重/ })
    );

    expect(screen.getByText("正在检查全篇…")).toBeTruthy();
    await waitFor(() => expect(pending).toHaveLength(3));
    expect(pending.map(({ text }) => text)).toEqual([
      "秋色满江天欲暮",
      "孤帆一片日边来",
      "长风吹起芦花雪"
    ]);

    await act(async () => {
      for (const request of pending) {
        request.resolve();
      }
      await Promise.resolve();
    });

    expect(
      await screen.findByRole("heading", {
        name: "全篇相似古句检查结果"
      })
    ).toBeTruthy();
    expect(
      screen.getAllByRole("region", { name: /^第 [123] 句：/ })
    ).toHaveLength(3);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("does not offer the imagery AI review when the backend has no key", async () => {
    const project = createProjectWithText();
    const repository = createRepository(project);
    const fetchMock = stubImageryFetch(false);
    render(
      <ProjectRepositoryProvider repository={repository}>
        <MemoryRouter initialEntries={[`/workspace/${project.id}`]}>
          <Routes>
            <Route
              path="/workspace/:id"
              element={<WorkspacePage imageryFetchImpl={fetchMock} />}
            />
          </Routes>
        </MemoryRouter>
      </ProjectRepositoryProvider>
    );

    fireEvent.click(await screen.findByRole("button", { name: /意象相近/ }));

    expect(
      await screen.findByRole("heading", { name: /意象相近/ }, { timeout: 5000 })
    ).toBeTruthy();
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([input]) =>
          String(input).endsWith("/v1/assistant/config")
        )
      ).toBe(true)
    );
    expect(screen.queryByRole("button", { name: "让 AI 复核意境" })).toBeNull();
  });

  it("writes an exact quote only to the selected poem result group", async () => {
    const project = createProjectWithText();
    project.lines[3] = { ...project.lines[3]!, text: "" };
    const repository = createRepository(project);
    const { fetchMock, pending } = stubWholePoemSimilarityFetch();
    render(
      <ProjectRepositoryProvider repository={repository}>
        <MemoryRouter initialEntries={[`/workspace/${project.id}`]}>
          <Routes>
            <Route
              path="/workspace/:id"
              element={<WorkspacePage similarityFetchImpl={fetchMock} />}
            />
          </Routes>
        </MemoryRouter>
      </ProjectRepositoryProvider>
    );

    fireEvent.click(
      await screen.findByRole("button", { name: /全篇查重/ })
    );
    await waitFor(() => expect(pending).toHaveLength(3));
    await act(async () => {
      for (const request of pending) {
        request.resolve();
      }
      await Promise.resolve();
    });

    const secondGroup = await screen.findByRole("region", {
      name: "第 2 句：“孤帆一片日边来”"
    });
    fireEvent.click(
      within(secondGroup).getByRole("button", { name: "标为明示集句" })
    );

    await waitFor(() => expect(repository.saveProject).toHaveBeenCalled());
    const savedProject = repository.saveProject.mock.calls.at(-1)?.[0] as PoemProject;
    expect(savedProject?.lines.map(({ spans }) => spans)).toEqual([
      [],
      [
        {
          start: 0,
          end: 7,
          origin: "exact_quote",
          sourceId: "source-line-2"
        }
      ],
      [],
      []
    ]);
    expect(savedProject?.sourcesUsed.map(({ id }) => id)).toEqual([
      "source-line-2"
    ]);
    await waitFor(() =>
      expect(
        within(
          screen.getByRole("region", {
            name: "第 2 句：“孤帆一片日边来”"
          })
        ).queryByText("完全一致")
      ).toBeNull()
    );
  });

  it("expires only the changed line while keeping the rest of a poem report", async () => {
    const project = createProjectWithText();
    project.lines[3] = { ...project.lines[3]!, text: "" };
    const repository = createRepository(project);
    const { fetchMock, pending } = stubWholePoemSimilarityFetch();
    render(
      <ProjectRepositoryProvider repository={repository}>
        <MemoryRouter initialEntries={[`/workspace/${project.id}`]}>
          <Routes>
            <Route
              path="/workspace/:id"
              element={<WorkspacePage similarityFetchImpl={fetchMock} />}
            />
          </Routes>
        </MemoryRouter>
      </ProjectRepositoryProvider>
    );

    fireEvent.click(
      await screen.findByRole("button", { name: /全篇查重/ })
    );
    await waitFor(() => expect(pending).toHaveLength(3));
    await act(async () => {
      for (const request of pending) {
        request.resolve();
      }
      await Promise.resolve();
    });

    fireEvent.change(await screen.findByLabelText("第 2 句，七言"), {
      target: { value: "孤帆远影碧空尽" }
    });

    const firstGroup = screen.getByRole("region", {
      name: "第 1 句：“秋色满江天欲暮”"
    });
    const secondGroup = screen.getByRole("region", {
      name: "第 2 句：“孤帆一片日边来”"
    });
    const thirdGroup = screen.getByRole("region", {
      name: "第 3 句：“长风吹起芦花雪”"
    });
    await waitFor(() =>
      expect(
        within(secondGroup).getByText("当前句已变化，结果已过期")
      ).toBeTruthy()
    );
    expect(
      within(firstGroup).queryByText("当前句已变化，结果已过期")
    ).toBeNull();
    expect(
      within(thirdGroup).queryByText("当前句已变化，结果已过期")
    ).toBeNull();
    expect(
      within(firstGroup).getByText("秋色满江天欲暮", {
        selector: "blockquote"
      })
    ).toBeTruthy();
    expect(
      within(thirdGroup).getByText("长风吹起芦花雪", {
        selector: "blockquote"
      })
    ).toBeTruthy();

    await waitFor(() => expect(repository.saveProject).toHaveBeenCalledTimes(1));
    const savesBeforeStaleAction = repository.saveProject.mock.calls.length;
    fireEvent.click(
      within(secondGroup).getByRole("button", { name: "标为明示集句" })
    );
    await waitFor(() =>
      expect(
        within(secondGroup).queryByText("完全一致")
      ).toBeNull()
    );
    expect(repository.saveProject).toHaveBeenCalledTimes(
      savesBeforeStaleAction
    );
    expect(within(firstGroup).getByText("完全一致")).toBeTruthy();
    expect(within(thirdGroup).getByText("完全一致")).toBeTruthy();
  });

  it("starts an existing no-form draft with the selected form", async () => {
    const project = createBlankProject({
      id: "no-form",
      title: "只有简报",
      form: null,
      now: "2026-11-21T00:00:00Z"
    });
    const repository = createRepository(project);
    render(
      <ProjectRepositoryProvider repository={repository}>
        <MemoryRouter initialEntries={[`/workspace/${project.id}`]}>
          <Routes>
            <Route path="/workspace/:id" element={<WorkspacePage />} />
          </Routes>
        </MemoryRouter>
      </ProjectRepositoryProvider>
    );

    fireEvent.click(
      await screen.findByRole("button", { name: "按七绝开始" })
    );

    expect(await screen.findByLabelText("第 1 句，七言")).toBeTruthy();
    await waitFor(() =>
      expect(repository.saveProject).toHaveBeenCalledWith(
        expect.objectContaining({
          form: expect.objectContaining({ type: "qijue" }),
          lines: expect.arrayContaining([
            expect.objectContaining({ text: "" })
          ])
        }),
        expect.objectContaining({ id: project.id })
      )
    );
  });
});
