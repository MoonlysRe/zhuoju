import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createBlankProject, updateLineText } from "@zhuoju/poetry-core";

import { LAST_PROJECT_ID_KEY } from "../features/evidence/libraryReference";
import type { SearchMaterial } from "../workers/search.types";
import { App } from "./App";

const originalInnerWidth = window.innerWidth;
const libraryMaterial: SearchMaterial = {
  id: "library-material-1",
  lineText: "空山新雨后",
  searchText: "空山新雨后",
  title: "山居秋暝",
  author: "王维",
  dynasty: "唐",
  lineLength: 5,
  sourceName: "测试资料包",
  sourceTier: "secondary"
};

afterEach(() => {
  cleanup();
  localStorage.clear();
  window.innerWidth = originalInnerWidth;
  vi.unstubAllGlobals();
});

function renderRoute(
  path: string,
  repository?: Parameters<typeof App>[0]["repository"]
) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App {...(repository ? { repository } : {})} />
    </MemoryRouter>
  );
}

function installLibraryRuntime(): void {
  class FakeWorker {
    onmessage: ((event: MessageEvent) => void) | null = null;

    postMessage(message: { type: string; requestId?: number }): void {
      if (message.type === "LOAD_PACK") {
        this.onmessage?.(
          new MessageEvent("message", {
            data: { type: "LOADED", count: 1 }
          })
        );
      }
      if (message.type === "SEARCH") {
        this.onmessage?.(
          new MessageEvent("message", {
            data: {
              type: "RESULTS",
              requestId: message.requestId,
              results: [libraryMaterial],
              total: 1
            }
          })
        );
      }
    }

    terminate(): void {}
  }

  vi.stubGlobal("Worker", FakeWorker);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/data-packs/latest.json")) {
        return new Response(
          JSON.stringify({
            version: "library-test",
            files: [{ path: "materials.json", size: 1, sha256: "hash" }]
          })
        );
      }
      return new Response(JSON.stringify([libraryMaterial]));
    })
  );
}

function createLibraryRepository(project: ReturnType<typeof createBlankProject> | null) {
  return {
    createProject: vi.fn(),
    getProject: vi.fn().mockResolvedValue(project),
    listProjects: vi.fn(),
    saveProject: vi.fn(),
    deleteProject: vi.fn(),
    listDeletedProjects: vi.fn(),
    restoreProject: vi.fn(),
    purgeProject: vi.fn()
  };
}

describe("application routes", () => {
  it("renders the home route", () => {
    renderRoute("/");

    expect(screen.getByRole("heading", { name: "琢句" })).toBeTruthy();
    expect(screen.queryByLabelText("创作上下文")).toBeNull();
  });

  it("renders the editable workspace route on desktop", async () => {
    window.innerWidth = 1440;
    renderRoute("/workspace/project-1");

    expect(
      await screen.findByRole("heading", { name: /创作工作台/ })
    ).toBeTruthy();
    expect(await screen.findByText("正在读取本地草稿…")).toBeTruthy();
  });

  it("renders the library route", async () => {
    renderRoute("/library");

    expect(
      await screen.findByRole("heading", { name: "资料库" })
    ).toBeTruthy();
  });

  it("loads the recent draft title for the library add action", async () => {
    const user = userEvent.setup();
    const project = createBlankProject({
      id: "project-library",
      title: "秋夜旧渡待归",
      now: "2026-11-22T00:00:00Z"
    });
    const repository = createLibraryRepository(project);
    localStorage.setItem(LAST_PROJECT_ID_KEY, project.id);
    installLibraryRuntime();
    renderRoute("/library", repository);

    await waitFor(() =>
      expect(repository.getProject).toHaveBeenCalledWith(project.id)
    );
    await user.click(await screen.findByRole("button", { name: "浏览样例" }));

    expect(
      await screen.findByRole("button", {
        name: "加入《秋夜旧渡待归》"
      })
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "复制原文" })).toBeTruthy();
  });

  it("clears a stale library draft pointer and disables adding", async () => {
    const user = userEvent.setup();
    const repository = createLibraryRepository(null);
    localStorage.setItem(LAST_PROJECT_ID_KEY, "deleted-project");
    installLibraryRuntime();
    renderRoute("/library", repository);

    await waitFor(() =>
      expect(repository.getProject).toHaveBeenCalledWith("deleted-project")
    );
    await waitFor(() =>
      expect(localStorage.getItem(LAST_PROJECT_ID_KEY)).toBeNull()
    );
    await user.click(await screen.findByRole("button", { name: "浏览样例" }));

    expect(await screen.findByText(libraryMaterial.lineText)).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: /^加入《/ })
    ).toBeNull();
    expect(
      (screen.getByRole("button", { name: "先打开草稿" }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
  });

  it("renders the draft library route", async () => {
    renderRoute("/drafts");

    expect(await screen.findByRole("heading", { name: "草稿" })).toBeTruthy();
  });

  it("renders the settings route", async () => {
    renderRoute("/settings");

    expect(await screen.findByRole("heading", { name: "设置" })).toBeTruthy();
  });

  it("shows a safe return link from settings to the workspace", async () => {
    renderRoute("/settings?returnTo=%2Fworkspace%2Fproject-1");

    expect(
      (await screen.findByRole("link", { name: "返回工作台" })).getAttribute(
        "href"
      )
    ).toBe("/workspace/project-1");
  });

  it("renders the read-only route", async () => {
    renderRoute("/read-only/project-1");

    expect(
      await screen.findByRole("heading", { name: "只读查看" })
    ).toBeTruthy();
  });

  it("opens the workspace editor below 960px", async () => {
    window.innerWidth = 800;
    renderRoute("/workspace/project-1");

    expect(
      await screen.findByRole("heading", { name: "创作工作台" })
    ).toBeTruthy();
    expect(screen.queryByText(/项目 ID/)).toBeNull();
  });

  it("renders a persisted poem in the explicit reading route", async () => {
    window.innerWidth = 800;
    const project = createBlankProject({
      id: "project-readonly",
      title: "秋江晚照",
      form: "qijue",
      now: "2026-11-21T00:00:00Z"
    });
    const lines = [
      "秋色满江天欲暮",
      "孤帆一片日边来",
      "长风吹起芦花雪",
      "归雁声声入客怀"
    ];
    const readable = {
      ...project,
      alternatives: [{
        id: "alt-1", lineId: project.lines[1]!.id, lineIndex: 1, baseText: lines[1],
        text: "风清月白一江秋", origin: "user", createdAt: project.createdAt, updatedAt: project.updatedAt
      }],
      lines: project.lines.map((line, index) =>
        updateLineText(line, lines[index] ?? "")
      )
    };
    const repository = {
      createProject: vi.fn(),
      getProject: vi.fn().mockResolvedValue(readable),
      listProjects: vi.fn(),
      saveProject: vi.fn(),
      deleteProject: vi.fn(),
      listDeletedProjects: vi.fn().mockResolvedValue([]),
      restoreProject: vi.fn(),
      purgeProject: vi.fn()
    };

    renderRoute(`/read-only/${project.id}`, repository);

    expect(await screen.findByRole("heading", { name: "秋江晚照" })).toBeTruthy();
    for (const line of lines) {
      expect(screen.getByText(line)).toBeTruthy();
    }
    expect(screen.queryByLabelText("第 1 句，七言")).toBeNull();
    expect(screen.getByRole("link", { name: "返回编辑" }).getAttribute("href"))
      .toBe(`/workspace/${project.id}`);
    expect(screen.queryByText(/project-readonly/)).toBeNull();
    await userEvent.setup().click(screen.getByText("备选句 · 1"));
    expect(screen.getByText("风清月白一江秋")).toBeTruthy();
    expect(screen.getByText("第 2 句 · 手写")).toBeTruthy();
  });

  it("renders a Chinese 404 page", async () => {
    renderRoute("/missing");

    expect(
      await screen.findByRole("heading", { name: "页面未找到" })
    ).toBeTruthy();
  });
});
