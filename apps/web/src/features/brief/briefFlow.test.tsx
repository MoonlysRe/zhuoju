import "fake-indexeddb/auto";

import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { App } from "../../app/App.js";
import { ZhuojuDatabase } from "../../lib/db/database.js";
import { ProjectRepository } from "../../lib/db/projectRepository.js";
import { CREATION_SESSION_STORAGE_KEY } from "./creationSession.js";

const databases: ZhuojuDatabase[] = [];

function createRepository(): ProjectRepository {
  const database = new ZhuojuDatabase(`brief-flow-${crypto.randomUUID()}`);
  databases.push(database);
  return new ProjectRepository(database);
}

function renderFlow(repository = createRepository(), route = "/compose") {
  render(
    <MemoryRouter initialEntries={[route]}>
      <App repository={repository} />
    </MemoryRouter>
  );
  return repository;
}

const aiBriefPayload = {
  data: {
    brief: {
      rawInputs: ["孤灯"],
      theme: "孤灯与等待",
      scene: "深夜孤灯未灭",
      emotion: "含蓄的等待",
      audience: null,
      season: null,
      mustInclude: ["孤灯"],
      forbidden: ["直白说孤独"],
      notes: "保持克制。"
    },
    suggestedForm: "qijue",
    formReason: "七绝适合短篇转折。",
    questions: [
      {
        prompt: "这盏孤灯是在等一位未归的人，还是在守自己的光？",
        options: ["等未归的人", "守自己的光"],
        whyItMatters: "它决定结尾是望向门外，还是回到自身。"
      }
    ],
    routes: [
      {
        kind: "safe",
        title: "灯在，人未归",
        structure: "起灯，承夜，转人，合未归",
        materialDirections: ["门扉", "更漏"],
        risk: "容易落入常见等待意象。"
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
    evidenceIds: []
  }
};

function fetchResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input) === "/v1/similarity") {
        const body = JSON.parse(String(init?.body ?? "{}")) as { text?: string };
        const text = body.text ?? "孤灯不明思欲绝";
        return fetchResponse({
          data: {
            matches: [
              {
                level: "exact",
                score: 100,
                source: {
                  id: `source-${text}`,
                  lineText: text,
                  title: "《旧题》",
                  author: "测试作者",
                  dynasty: "唐",
                  sourceName: "本地诗词语料",
                  sourceUrl: "https://example.com/poem"
                }
              }
            ]
          }
        });
      }
      if (String(input) !== "/v1/brief") {
        return fetchResponse({}, 404);
      }
      const body = JSON.parse(String(init?.body ?? "{}")) as { input?: string };
      const rawInput = body.input ?? "孤灯";
      return fetchResponse({
        data: {
          ...aiBriefPayload.data,
          brief: {
            ...aiBriefPayload.data.brief,
            rawInputs: [rawInput],
            theme: rawInput,
            scene: rawInput
          }
        }
      });
    })
  );
});

afterEach(async () => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
  await Promise.all(databases.splice(0).map(async (database) => database.delete()));
});

describe("brief creation flow", () => {
  it("starts a blank poem directly with the selected form", async () => {
    const user = userEvent.setup();
    localStorage.setItem("zhuoju.skillLevel", "beginner");
    localStorage.setItem("zhuoju.dataPack.activeVersion", "offline-v9");
    const repository = renderFlow();

    await user.selectOptions(
      await screen.findByLabelText("直接开始的诗体"),
      "wulv"
    );
    await user.click(screen.getByRole("button", { name: "直接开始写" }));

    expect(await screen.findByRole("heading", { name: "创作工作台" })).toBeTruthy();
    expect(
      await screen.findByRole("button", { name: /^题意$/ })
    ).toBeTruthy();
    expect(
      screen.queryByText(/旧项目没有正式创作上下文/)
    ).toBeNull();
    const summaries = await repository.listProjects();
    expect(summaries).toHaveLength(1);
    expect(summaries[0]?.formType).toBe("wulv");
    const project = await repository.getProject(summaries[0]!.id);
    expect(project?.creationContext).toMatchObject({
      stage: "seed",
      seed: "尚无种子，直接起句"
    });
    expect(project?.dataVersion).toBe("offline-v9");
  });

  it.each([
    ["晚自习回来，雪地上只有我一个人的脚印", undefined, ""],
    ["孤帆一片日边来", undefined, "孤帆一片日边来"],
    ["孤帆一片日边来", "idea", ""],
    ["窗前明月光，疑是地上霜。举头望明月，低头思故乡。", undefined, "窗前明月光"]
  ])("starts locally with %s and preserves the input", async (seed, choice, firstLine) => {
    const user = userEvent.setup();
    const repository = renderFlow();
    await user.type(await screen.findByLabelText("题意、笔记或已有草稿"), seed!);
    if (choice) await user.click(screen.getByLabelText("作为题意"));
    await user.click(screen.getByRole("button", { name: "直接开始写" }));
    await screen.findByRole("heading", { name: "创作工作台" });
    const [summary] = await repository.listProjects();
    const project = await repository.getProject(summary!.id);
    expect(project?.brief.rawInputs).toContain(seed);
    expect(project?.lines[0]?.text).toBe(firstLine);
    expect(vi.mocked(fetch).mock.calls.some(([url]) => /\/v1\/(brief|assist)/.test(String(url)))).toBe(false);
  });

  it("opens the newest local draft from the home page", async () => {
    const user = userEvent.setup();
    const repository = createRepository();
    await repository.createProject({
      title: "旧稿",
      now: "2026-11-17T08:00:00Z"
    });
    const newest = await repository.createProject({
      title: "最近一稿",
      now: "2026-11-21T08:00:00Z"
    });
    localStorage.setItem("zhuoju.skillLevel", "beginner");
    renderFlow(repository, "/");

    const continueLink = await screen.findByRole("link", {
      name: /继续写.*最近一稿/
    });
    expect(continueLink.getAttribute("href")).toBe(
      `/workspace/${newest.id}`
    );

    await user.click(continueLink);
    expect(await screen.findByRole("heading", { name: "创作工作台" })).toBeTruthy();
  });

  it("rejects empty input with visible guidance", async () => {
    const user = userEvent.setup();
    renderFlow();

    await user.click(screen.getByRole("button", { name: "整理为创作简报" }));

    expect(screen.getByRole("alert").textContent).toMatch(/输入/);
  });

  it("restores an unsubmitted seed after a refresh", async () => {
    const user = userEvent.setup();
    const repository = createRepository();
    renderFlow(repository);
    const seed = "深秋傍晚，在旧渡口等一艘没有回音的船。";

    await user.type(screen.getByLabelText("题意、笔记或已有草稿"), seed);
    cleanup();
    renderFlow(repository);

    expect(
      (screen.getByLabelText("题意、笔记或已有草稿") as HTMLTextAreaElement)
        .value
    ).toBe(seed);
  });

  it("restores the completed brief confirmation state after a refresh", async () => {
    const user = userEvent.setup();
    const repository = createRepository();
    renderFlow(repository);

    await user.click(screen.getByRole("button", { name: "跳过，按入门开始" }));
    await user.type(screen.getByLabelText("题意、笔记或已有草稿"), "孤灯");
    await user.click(screen.getByRole("button", { name: "整理为创作简报" }));
    expect(
      await screen.findByRole("button", { name: /灯在，人未归/ })
    ).toBeTruthy();
    await user.click(screen.getByRole("radio", { name: "等未归的人" }));
    await user.click(screen.getByRole("button", { name: /灯在，人未归/ }));
    expect(screen.getByRole("heading", { name: "骨架预览" })).toBeTruthy();

    cleanup();
    renderFlow(repository);

    expect(
      screen.getByRole("heading", { name: "确认创作简报" })
    ).toBeTruthy();
    expect(screen.getByText("“孤灯”")).toBeTruthy();
    expect(
      (screen.getByRole("radio", { name: "等未归的人" }) as HTMLInputElement)
        .checked
    ).toBe(true);
    expect(screen.getByRole("heading", { name: "骨架预览" })).toBeTruthy();
  });

  it("restores an interrupted brief request without charging the model twice", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL) => {
        if (String(input) === "/v1/brief") {
          return new Promise<Response>(() => undefined);
        }
        return fetchResponse({ data: { matches: [] } });
      }
    );
    vi.stubGlobal("fetch", fetchMock as unknown as typeof fetch);
    const repository = createRepository();
    renderFlow(repository);

    await user.type(screen.getByLabelText("题意、笔记或已有草稿"), "孤灯");
    await user.click(screen.getByRole("button", { name: "整理为创作简报" }));
    expect(screen.getByText("正在补充 AI 理解与方向…")).toBeTruthy();

    cleanup();
    renderFlow(repository);

    expect(
      screen.getByRole("heading", { name: "确认创作简报" })
    ).toBeTruthy();
    expect(screen.getByText(/上次 AI 补充未完成/)).toBeTruthy();
    expect(
      fetchMock.mock.calls.filter(
        ([input]) => String(input) === "/v1/brief"
      )
    ).toHaveLength(1);
  });

  it("clears the creation session after opening a local draft", async () => {
    const user = userEvent.setup();
    renderFlow();

    await user.type(
      screen.getByLabelText("题意、笔记或已有草稿"),
      "尚未提交的旧念头"
    );
    await user.click(screen.getByRole("button", { name: "直接开始写" }));

    expect(
      await screen.findByRole("heading", { name: "创作工作台" })
    ).toBeTruthy();
    expect(localStorage.getItem(CREATION_SESSION_STORAGE_KEY)).toBeNull();
  });

  it("treats a single image as a seed without showing a failed-import preview", async () => {
    const user = userEvent.setup();
    renderFlow();

    await user.type(screen.getByLabelText("题意、笔记或已有草稿"), "孤灯");
    await user.click(screen.getByRole("button", { name: "整理为创作简报" }));

    expect(
      screen.getByRole("heading", { name: "我正在理解你的种子" })
    ).toBeTruthy();
    expect(screen.getByText("“孤灯”")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "正文导入预览" })).toBeNull();
    expect(screen.queryByText(/不是五言或七言/)).toBeNull();
    expect(
      screen.getByRole("button", { name: "进入无诗体草稿" })
    ).toBeTruthy();
  });

  it("groups optional and advanced brief fields behind clear disclosures", async () => {
    const user = userEvent.setup();
    renderFlow();

    await user.type(screen.getByLabelText("题意、笔记或已有草稿"), "孤灯");
    await user.click(screen.getByRole("button", { name: "整理为创作简报" }));
    await user.click(screen.getByText("编辑简报字段"));

    expect(screen.getByText("补充场景与情绪")).toBeTruthy();
    expect(screen.getByText("高级限制与备注")).toBeTruthy();
  });

  it("adds AI questions and routes without blocking the local seed context", async () => {
    const user = userEvent.setup();
    renderFlow();

    await user.type(screen.getByLabelText("题意、笔记或已有草稿"), "孤灯");
    await user.click(screen.getByRole("button", { name: "整理为创作简报" }));

    expect(
      screen.getByRole("heading", { name: "我正在理解你的种子" })
    ).toBeTruthy();
    expect(screen.getByText("“孤灯”")).toBeTruthy();
    expect(
      await screen.findByRole("button", { name: /灯在，人未归/ })
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: /灯为旧证/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /并非为人守灯/ })).toBeTruthy();
    expect(screen.getByText("七绝适合短篇转折。")).toBeTruthy();
    expect(
      screen.getByRole("heading", {
        name: "这盏孤灯是在等一位未归的人，还是在守自己的光？"
      })
    ).toBeTruthy();
    expect(screen.getByRole("radio", { name: "等未归的人" })).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "采用七绝，继续选择方向" })
    ).toBeTruthy();
  });

  it("persists a saved-only interpretation across a brief page refresh", async () => {
    const user = userEvent.setup();
    renderFlow();

    await user.type(screen.getByLabelText("题意、笔记或已有草稿"), "孤灯");
    await user.click(screen.getByRole("button", { name: "整理为创作简报" }));
    await screen.findByRole("button", { name: /灯在，人未归/ });
    await user.click(
      screen.getByRole("button", { name: "补充理解并更新" })
    );
    await user.type(
      screen.getByPlaceholderText(/后来觉得等待的不是某个人/),
      "等待的是时间本身。"
    );
    await user.click(screen.getByRole("button", { name: "仅保存理解" }));

    await waitFor(() => {
      const session = JSON.parse(
        localStorage.getItem(CREATION_SESSION_STORAGE_KEY) ?? "{}"
      ) as {
        creationContext?: {
          interpretations?: Array<{ text: string; status: string }>;
        };
      };
      expect(session.creationContext?.interpretations?.at(-1)).toMatchObject({
        text: "等待的是时间本身。",
        status: "saved"
      });
    });

    cleanup();
    renderFlow();

    expect(screen.getByText("等待的是时间本身。")).toBeTruthy();
  });

  it("marks edited brief context stale and re-evaluates the directions", async () => {
    const user = userEvent.setup();
    let briefCalls = 0;
    let evolveCalls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        if (String(input) === "/v1/similarity") {
          return fetchResponse({ data: { matches: [] } });
        }
        if (String(input) === "/v1/context/evolve") {
          evolveCalls += 1;
          const body = JSON.parse(String(init?.body ?? "{}")) as {
            requestId: string;
            contextRevision: number;
            targets: string[];
          };
          return fetchResponse({
            data: {
              requestId: body.requestId,
              revision: body.contextRevision + 1,
              appliedTargets: body.targets,
              directions: [
                {
                  kind: "safe",
                  title: "旧城灯火",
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
              ]
            }
          });
        }
        if (String(input) !== "/v1/brief") {
          return fetchResponse({}, 404);
        }
        briefCalls += 1;
        return fetchResponse(structuredClone(aiBriefPayload));
      })
    );
    renderFlow();

    await user.type(screen.getByLabelText("题意、笔记或已有草稿"), "孤灯");
    await user.click(screen.getByRole("button", { name: "整理为创作简报" }));
    await screen.findByRole("button", { name: /灯在，人未归/ });

    await user.click(screen.getByText("编辑简报字段"));
    await user.clear(screen.getByLabelText("主题"));
    await user.type(screen.getByLabelText("主题"), "旧城孤灯");

    expect(
      screen.getByText(/创作简报已修改.*方向和骨架.*过期/)
    ).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "重新推演方向" }));

    expect(
      await screen.findByRole("button", { name: /旧城灯火/ })
    ).toBeTruthy();
    expect(screen.queryByText(/方向和骨架.*过期/)).toBeNull();
    expect(briefCalls).toBe(1);
    expect(evolveCalls).toBe(1);
  });

  it("preserves a local choice when the AI brief arrives later", async () => {
    const user = userEvent.setup();
    let resolveBrief!: (response: Response) => void;
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async (input: RequestInfo | URL) =>
          String(input) === "/v1/brief"
            ? new Promise<Response>((resolve) => {
                resolveBrief = resolve;
              })
            : fetchResponse({
                data: {
                  matches: []
                }
              })
      )
    );
    renderFlow();

    await user.type(screen.getByLabelText("题意、笔记或已有草稿"), "孤灯");
    await user.click(screen.getByRole("button", { name: "整理为创作简报" }));
    const localChoice = screen.getByRole("radio", { name: "等待与未归" });
    await user.click(localChoice);

    resolveBrief(fetchResponse(aiBriefPayload));

    await waitFor(() =>
      expect(screen.getByText(/已保留你的选择/)).toBeTruthy()
    );
    expect(
      (screen.getByRole("radio", { name: "等待与未归" }) as HTMLInputElement)
        .checked
    ).toBe(true);
    expect(
      screen.getByRole("heading", {
        name: "你更想让这个念头朝哪种情绪和关系生长？"
      })
    ).toBeTruthy();
  });

  it("keeps local directions when AI brief generation fails", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("offline");
      })
    );
    renderFlow();

    await user.type(screen.getByLabelText("题意、笔记或已有草稿"), "孤灯");
    await user.click(screen.getByRole("button", { name: "整理为创作简报" }));

    expect(
      screen.getByRole("button", { name: /顺着最自然的情绪写/ })
    ).toBeTruthy();
    expect(
      await screen.findByText(/AI 方向暂时没有更新/)
    ).toBeTruthy();
    expect(screen.getByText("“孤灯”")).toBeTruthy();
  });

  it("separates imported corpus lines from AI associations", async () => {
    const user = userEvent.setup();
    renderFlow();
    const draft = [
      "孤灯不明思欲绝",
      "卷帷望月空长叹",
      "美人如花隔云端",
      "上有青冥之长天"
    ].join("\n");

    await user.type(screen.getByLabelText("题意、笔记或已有草稿"), draft);
    await user.click(screen.getByRole("button", { name: "整理为创作简报" }));

    expect(
      await screen.findByRole("heading", { name: "本地古句" })
    ).toBeTruthy();
    expect(screen.getByText("二手材料")).toBeTruthy();
    expect(
      await screen.findByRole("heading", { name: "AI 联想" })
    ).toBeTruthy();
    expect(screen.getByText("非历史证据")).toBeTruthy();
  });

  it("keeps four seven-character lines as a suggestion until the user confirms the form", async () => {
    const user = userEvent.setup();
    renderFlow();
    const draft = [
      "秋色满江天欲暮",
      "孤帆一片日边来",
      "长风吹起芦花雪",
      "归雁声声入客怀"
    ].join("\n");

    await user.type(screen.getByLabelText("题意、笔记或已有草稿"), draft);
    await user.click(screen.getByRole("button", { name: "整理为创作简报" }));

    expect(screen.getByRole("heading", { name: "确认创作简报" })).toBeTruthy();
    expect(screen.getByText(/可尝试七言绝句/)).toBeTruthy();
    expect((screen.getByLabelText("诗体") as HTMLSelectElement).value).toBe("");

    await user.click(
      screen.getByRole("button", { name: "采用七绝，继续选择方向" })
    );

    expect((screen.getByLabelText("诗体") as HTMLSelectElement).value).toBe("qijue");
  });

  it("creates a local project and shows its editable brief in the workspace", async () => {
    const user = userEvent.setup();
    const repository = renderFlow();
    const input = "写一首秋江晚归。必须包含：暮色。";

    await user.click(screen.getByRole("button", { name: "跳过，按入门开始" }));
    await user.type(screen.getByLabelText("题意、笔记或已有草稿"), input);
    await user.click(screen.getByRole("button", { name: "整理为创作简报" }));
    expect(
      await screen.findByRole("button", { name: /灯在，人未归/ })
    ).toBeTruthy();
    await user.click(
      screen.getByRole("button", { name: "采用七绝，继续选择方向" })
    );
    await user.click(screen.getByRole("button", { name: /灯在，人未归/ }));
    expect(screen.getByRole("heading", { name: "骨架预览" })).toBeTruthy();
    await user.click(
      screen.getByRole("button", { name: "确认并进入工作台" })
    );

    expect(await screen.findByRole("heading", { name: "创作工作台" })).toBeTruthy();
    await user.click(await screen.findByRole("button", { name: /^题意$/ }));
    expect((await screen.findByLabelText("主题") as HTMLInputElement).value).toMatch(
      /秋江晚归/
    );
    const originalInput = screen.getByText("原始输入", { exact: true });
    expect(originalInput.closest("details")?.open).toBe(false);
    await user.click(originalInput);
    expect(originalInput.closest("details")?.open).toBe(true);
    expect(originalInput.closest("details")?.querySelector("p")?.textContent).toBe(input);

    const summaries = await repository.listProjects();
    expect(summaries).toHaveLength(1);
    const project = await repository.getProject(summaries[0]!.id);
    expect(project?.creationContext?.stage).toBe("skeleton");
    expect(
      project?.creationContext?.directions.some(
        (direction) => direction.status === "selected"
      )
    ).toBe(true);
  });

  it("previews Chinese punctuation lines before importing the complete draft", async () => {
    const user = userEvent.setup();
    renderFlow();
    const lines = [
      "清霜落尽月当门",
      "竹影摇窗夜气昏",
      "欲寄相思无雁过",
      "一灯枯坐到更深"
    ];

    await user.type(
      screen.getByLabelText("题意、笔记或已有草稿"),
      `秋夜独坐\n${lines.slice(0, 2).join("，")}。${lines.slice(2).join("，")}。`
    );
    await user.click(screen.getByRole("button", { name: "整理为创作简报" }));

    expect(
      screen.getByRole("heading", { name: "正文导入预览" })
    ).toBeTruthy();
    expect(screen.getByText("导入这 4 句")).toBeTruthy();
    expect(screen.getByText("只保留简报")).toBeTruthy();
    for (const line of lines) {
      expect(screen.getAllByText(line).length).toBeGreaterThan(0);
    }

    await user.click(
      screen.getByRole("button", { name: "采用七绝，继续选择方向" })
    );
    await user.click(screen.getByRole("button", { name: "确认并进入工作台" }));

    for (const [index, line] of lines.entries()) {
      expect(
        (await screen.findByLabelText(`第 ${index + 1} 句，七言`) as HTMLInputElement)
          .value
      ).toBe(line);
    }
  });

  it("imports a confirmed full draft into matching form lines", async () => {
    const user = userEvent.setup();
    renderFlow();
    const lines = [
      "秋色满江天欲暮",
      "孤帆一片日边来",
      "长风吹起芦花雪",
      "归雁声声入客怀"
    ];

    await user.click(screen.getByRole("button", { name: "跳过，按入门开始" }));
    await user.type(
      screen.getByLabelText("题意、笔记或已有草稿"),
      lines.join("\n")
    );
    await user.click(screen.getByRole("button", { name: "整理为创作简报" }));
    await user.click(
      screen.getByRole("button", { name: "采用七绝，继续选择方向" })
    );
    await user.click(screen.getByRole("button", { name: "确认并进入工作台" }));

    expect(await screen.findByRole("heading", { name: "创作工作台" })).toBeTruthy();
    expect((await screen.findByLabelText("第 1 句，七言") as HTMLInputElement).value).toBe(
      lines[0]
    );
    expect((screen.getByLabelText("第 4 句，七言") as HTMLInputElement).value).toBe(
      lines[3]
    );
  });

  it("marks imported exact classics with their source provenance", async () => {
    const user = userEvent.setup();
    const repository = renderFlow();
    const lines = [
      "京口瓜洲一水间",
      "钟山只隔数重山",
      "春风又绿江南岸",
      "明月何时照我还"
    ];

    await user.click(screen.getByRole("button", { name: "跳过，按入门开始" }));
    await user.type(
      screen.getByLabelText("题意、笔记或已有草稿"),
      lines.join("\n")
    );
    await user.click(screen.getByRole("button", { name: "整理为创作简报" }));
    await screen.findByRole("heading", { name: "本地古句" });
    await user.click(
      screen.getByRole("button", { name: "采用七绝，继续选择方向" })
    );
    await user.click(screen.getByRole("button", { name: "确认并进入工作台" }));

    expect(await screen.findByRole("heading", { name: "创作工作台" })).toBeTruthy();
    const summaries = await repository.listProjects();
    const project = await repository.getProject(summaries[0]!.id);

    expect(project?.creationContext?.stage).toBe("full");
    expect(project?.sourcesUsed).toHaveLength(4);
    expect(
      project?.lines.map((line) => line.spans[0]?.origin)
    ).toEqual(["exact_quote", "exact_quote", "exact_quote", "exact_quote"]);
  });

  it("skips the AI brief request when the backend has no key and says so", async () => {
    const user = userEvent.setup();
    const briefCalls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async (input) => {
        const url = String(input);
        if (url === "/v1/assistant/config") {
          return fetchResponse({
            data: {
              provider: "deepseek",
              baseUrl: "https://api.deepseek.com",
              model: "deepseek-flash",
              configured: false,
              searchMode: "web_search"
            }
          });
        }
        if (url === "/v1/brief") {
          briefCalls.push(url);
        }
        return fetchResponse({}, 404);
      }) as unknown as typeof fetch
    );
    renderFlow();

    await user.click(screen.getByRole("button", { name: "跳过，按入门开始" }));
    await user.type(screen.getByLabelText("题意、笔记或已有草稿"), "孤灯");
    await user.click(screen.getByRole("button", { name: "整理为创作简报" }));

    expect(await screen.findByText(/AI 尚未配置/)).toBeTruthy();
    expect(briefCalls).toEqual([]);
    expect(screen.getByRole("heading", { name: "确认创作简报" })).toBeTruthy();
  });
});
