import "fake-indexeddb/auto";

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { App } from "../../app/App.js";
import { ZhuojuDatabase } from "../../lib/db/database.js";
import { ProjectRepository } from "../../lib/db/projectRepository.js";

const databases: ZhuojuDatabase[] = [];

function createRepository(): ProjectRepository {
  const database = new ZhuojuDatabase(`brief-flow-${crypto.randomUUID()}`);
  databases.push(database);
  return new ProjectRepository(database);
}

function renderFlow() {
  const repository = createRepository();
  render(
    <MemoryRouter initialEntries={["/"]}>
      <App repository={repository} />
    </MemoryRouter>
  );
  return repository;
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(async () => {
  cleanup();
  localStorage.clear();
  await Promise.all(databases.splice(0).map(async (database) => database.delete()));
});

describe("brief creation flow", () => {
  it("rejects empty input with visible guidance", async () => {
    const user = userEvent.setup();
    renderFlow();

    await user.click(screen.getByRole("button", { name: "整理为创作简报" }));

    expect(screen.getByRole("alert").textContent).toMatch(/输入/);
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

    await user.click(screen.getByRole("button", { name: "采用七绝建议" }));

    expect((screen.getByLabelText("诗体") as HTMLSelectElement).value).toBe("qijue");
  });

  it("creates a local project and shows its editable brief in the workspace", async () => {
    const user = userEvent.setup();
    const repository = renderFlow();
    const input = "写一首秋江晚归。必须包含：暮色。";

    await user.click(screen.getByRole("button", { name: "跳过，按入门开始" }));
    await user.type(screen.getByLabelText("题意、笔记或已有草稿"), input);
    await user.click(screen.getByRole("button", { name: "整理为创作简报" }));
    await user.click(screen.getByRole("button", { name: "确认并进入工作台" }));

    expect(await screen.findByRole("heading", { name: "创作工作台" })).toBeTruthy();
    expect((await screen.findByLabelText("主题") as HTMLInputElement).value).toMatch(
      /秋江晚归/
    );
    expect((screen.getByLabelText("原始输入") as HTMLTextAreaElement).value).toBe(input);

    const summaries = await repository.listProjects();
    expect(summaries).toHaveLength(1);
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
    await user.click(screen.getByRole("button", { name: "采用七绝建议" }));
    await user.click(screen.getByRole("button", { name: "确认并进入工作台" }));

    expect(await screen.findByRole("heading", { name: "创作工作台" })).toBeTruthy();
    expect((await screen.findByLabelText("第 1 句，七言") as HTMLInputElement).value).toBe(
      lines[0]
    );
    expect((screen.getByLabelText("第 4 句，七言") as HTMLInputElement).value).toBe(
      lines[3]
    );
  });
});
