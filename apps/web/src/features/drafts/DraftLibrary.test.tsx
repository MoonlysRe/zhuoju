import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createBlankProject, updateLineText } from "@zhuoju/poetry-core";

import { ProjectRepositoryProvider } from "../../lib/db/ProjectRepositoryContext";
import type { ProjectSummary } from "../../lib/db/projectRepository";
import { DraftLibrary } from "./DraftLibrary";

afterEach(() => {
  cleanup();
});

function createProjects() {
  const first = createBlankProject({
    id: "draft-a",
    title: "同名诗稿",
    form: "qijue",
    now: "2026-11-21T08:00:00Z"
  });
  first.lines[0] = updateLineText(first.lines[0]!, "秋色满江天欲暮");
  const second = createBlankProject({
    id: "draft-b",
    title: "同名诗稿",
    form: "wujue",
    now: "2026-11-20T08:00:00Z"
  });
  second.lines[0] = updateLineText(second.lines[0]!, "孤灯照雪夜深");
  return { first, second };
}

function createSummary(
  project: ReturnType<typeof createBlankProject>,
  excerpt: string
): ProjectSummary {
  return {
    id: project.id,
    title: project.title,
    status: project.status,
    formType: project.form?.type ?? null,
    lineCount: project.lines.length,
    excerpt,
    hasBody: project.lines.some((line) => line.text.trim().length > 0),
    updatedAt: project.updatedAt
  };
}

describe("DraftLibrary", () => {
  it("searches drafts and filters by whether a draft has body text", async () => {
    const user = userEvent.setup();
    const { first, second } = createProjects();
    const empty = createBlankProject({
      id: "draft-empty",
      title: "空稿",
      form: null,
      now: "2026-11-19T08:00:00Z"
    });
    const summaries = [
      createSummary(first, "秋色满江天欲暮"),
      createSummary(second, "孤灯照雪夜深"),
      createSummary(empty, "空稿主题")
    ];
    const repository = {
      createProject: vi.fn(),
      getProject: vi.fn(),
      listProjects: vi.fn().mockResolvedValue(summaries),
      listDeletedProjects: vi.fn().mockResolvedValue([]),
      saveProject: vi.fn(),
      deleteProject: vi.fn(),
      restoreProject: vi.fn(),
      purgeProject: vi.fn()
    };

    render(
      <ProjectRepositoryProvider repository={repository}>
        <MemoryRouter>
          <DraftLibrary />
        </MemoryRouter>
      </ProjectRepositoryProvider>
    );

    expect(await screen.findByText("显示 3 / 3 份草稿")).toBeTruthy();
    await user.type(screen.getByLabelText("搜索草稿"), "孤灯");
    expect(screen.getByText("孤灯照雪夜深")).toBeTruthy();
    expect(screen.queryByText("秋色满江天欲暮")).toBeNull();
    expect(screen.getByText("显示 1 / 3 份草稿")).toBeTruthy();

    await user.clear(screen.getByLabelText("搜索草稿"));
    await user.selectOptions(screen.getByLabelText("正文状态"), "without_text");
    expect(screen.getByText("空稿主题")).toBeTruthy();
    expect(screen.queryByText("秋色满江天欲暮")).toBeNull();
    expect(screen.getByText("显示 1 / 3 份草稿")).toBeTruthy();
  });

  it("distinguishes same-title drafts and supports rename and confirmed deletion", async () => {
    const user = userEvent.setup();
    const { first, second } = createProjects();
    const summaries = [
      createSummary(first, "秋色满江天欲暮"),
      createSummary(second, "孤灯照雪夜深")
    ];
    const repository = {
      createProject: vi.fn(),
      getProject: vi.fn(async (id: string) =>
        id === first.id ? first : id === second.id ? second : null
      ),
      listProjects: vi.fn().mockResolvedValue(summaries),
      listDeletedProjects: vi.fn().mockResolvedValue([]),
      saveProject: vi.fn().mockResolvedValue(undefined),
      deleteProject: vi.fn().mockResolvedValue(undefined),
      restoreProject: vi.fn().mockResolvedValue(undefined),
      purgeProject: vi.fn().mockResolvedValue(undefined)
    };

    render(
      <ProjectRepositoryProvider repository={repository}>
        <MemoryRouter>
          <DraftLibrary />
        </MemoryRouter>
      </ProjectRepositoryProvider>
    );

    expect(await screen.findByText("秋色满江天欲暮")).toBeTruthy();
    expect(screen.getByText("孤灯照雪夜深")).toBeTruthy();
    expect(screen.getByText("七言绝句 · 4 句")).toBeTruthy();
    expect(screen.getByText("五言绝句 · 4 句")).toBeTruthy();
    expect(
      screen.getAllByRole("link", { name: /继续写作《同名诗稿》/ })
    ).toHaveLength(2);

    await user.click(
      screen.getByRole("button", {
        name: "重命名《同名诗稿》：秋色满江天欲暮"
      })
    );
    const titleInput = screen.getByLabelText("新标题");
    await user.clear(titleInput);
    await user.type(titleInput, "秋江晚望");
    await user.click(screen.getByRole("button", { name: "保存标题" }));

    await waitFor(() =>
      expect(repository.saveProject).toHaveBeenCalledWith(
        expect.objectContaining({
          id: first.id,
          title: "秋江晚望"
        }),
        expect.objectContaining({ id: first.id })
      )
    );

    await user.click(
      screen.getByRole("button", {
        name: "删除《同名诗稿》：孤灯照雪夜深"
      })
    );
    const cancelDelete = screen.getByRole("button", { name: "取消" });
    const confirmDelete = screen.getByRole("button", { name: "确认删除" });
    expect(
      screen.getByRole("dialog", { name: "删除“同名诗稿”？" })
    ).toBeTruthy();
    expect(document.activeElement).toBe(cancelDelete);
    expect(screen.getByTestId("draft-library-content").hasAttribute("inert")).toBe(
      true
    );
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(confirmDelete);
    await user.tab();
    expect(document.activeElement).toBe(cancelDelete);
    expect(repository.deleteProject).not.toHaveBeenCalled();

    await user.click(cancelDelete);
    expect(document.activeElement).toBe(
      screen.getByRole("button", {
        name: "删除《同名诗稿》：孤灯照雪夜深"
      })
    );

    await user.click(
      screen.getByRole("button", {
        name: "删除《同名诗稿》：孤灯照雪夜深"
      })
    );
    await user.click(screen.getByRole("button", { name: "确认删除" }));
    await waitFor(() =>
      expect(repository.deleteProject).toHaveBeenCalledWith(second.id)
    );
  });

  it("restores or permanently deletes drafts from the recycle bin", async () => {
    const user = userEvent.setup();
    const { first, second } = createProjects();
    const activeSummary = createSummary(first, "秋色满江天欲暮");
    const deletedSummary = {
      ...createSummary(second, "孤灯照雪夜深"),
      deletedAt: "2026-11-21T09:00:00Z"
    };
    const repository = {
      createProject: vi.fn(),
      getProject: vi.fn(),
      listProjects: vi.fn().mockResolvedValue([activeSummary]),
      listDeletedProjects: vi.fn().mockResolvedValue([deletedSummary]),
      saveProject: vi.fn(),
      deleteProject: vi.fn(),
      restoreProject: vi.fn().mockResolvedValue(undefined),
      purgeProject: vi.fn().mockResolvedValue(undefined)
    };

    render(
      <ProjectRepositoryProvider repository={repository}>
        <MemoryRouter>
          <DraftLibrary />
        </MemoryRouter>
      </ProjectRepositoryProvider>
    );

    await user.click(await screen.findByText("回收站（1）"));
    await user.click(screen.getByRole("button", { name: "恢复草稿" }));
    await waitFor(() =>
      expect(repository.restoreProject).toHaveBeenCalledWith(second.id)
    );

    await user.click(screen.getByRole("button", { name: "永久删除" }));
    expect(
      screen.getByRole("dialog", { name: "永久删除“同名诗稿”？" })
    ).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "确认永久删除" }));
    await waitFor(() =>
      expect(repository.purgeProject).toHaveBeenCalledWith(second.id)
    );
  });
});
