import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createBlankProject, type PoemProject } from "@zhuoju/poetry-core";

import { ProjectRepositoryProvider } from "../../lib/db/ProjectRepositoryContext";
import type { ProjectSummary } from "../../lib/db/projectRepository";
import { toProjectJson } from "../export/exportProject";
import { BackupPanel } from "./BackupPanel";

afterEach(() => {
  cleanup();
});

function summaryFor(project: PoemProject): ProjectSummary {
  return {
    id: project.id,
    title: project.title,
    status: project.status,
    formType: project.form?.type ?? null,
    lineCount: project.lines.length,
    excerpt: "旧稿正文",
    hasBody: true,
    updatedAt: project.updatedAt
  };
}

function createRepository(existing: PoemProject) {
  return {
    createProject: vi.fn(),
    getProject: vi.fn(async (id: string) => (id === existing.id ? existing : null)),
    listProjects: vi.fn().mockResolvedValue([summaryFor(existing)]),
    listDeletedProjects: vi.fn().mockResolvedValue([]),
    saveProject: vi.fn().mockResolvedValue(undefined),
    deleteProject: vi.fn(),
    restoreProject: vi.fn(),
    purgeProject: vi.fn()
  };
}

async function renderConflict() {
  const user = userEvent.setup();
  const existing = createBlankProject({
    id: "shared-project",
    title: "旧稿",
    form: "qijue",
    now: "2026-11-20T00:00:00Z"
  });
  const imported: PoemProject = {
    ...existing,
    title: "导入稿",
    updatedAt: "2026-11-22T00:00:00Z"
  };
  const repository = createRepository(existing);

  render(
    <ProjectRepositoryProvider repository={repository}>
      <MemoryRouter>
        <BackupPanel />
      </MemoryRouter>
    </ProjectRepositoryProvider>
  );

  await screen.findByText("共 1 份本地草稿。");
  const file = new File([toProjectJson(imported)], "导入稿.json", {
    type: "application/json"
  });
  fireEvent.change(screen.getByLabelText("导入项目 JSON"), {
    target: { files: [file] }
  });

  const dialog = await screen.findByRole("dialog", {
    name: "导入项目与现有草稿冲突"
  });
  expect(dialog.textContent).toContain("导入稿.json");
  expect(repository.saveProject).not.toHaveBeenCalled();

  return { existing, imported, repository, user };
}

describe("BackupPanel import conflicts", () => {
  it("waits for an explicit choice and leaves storage unchanged when cancelled", async () => {
    const { existing, repository, user } = await renderConflict();

    await user.click(screen.getByRole("button", { name: "取消" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(repository.saveProject).not.toHaveBeenCalled();
    expect(await repository.getProject("shared-project")).toBe(existing);
  });

  it("saves an imported conflict as a deep copy with new IDs", async () => {
    const { imported, repository, user } = await renderConflict();

    await user.click(screen.getByRole("button", { name: "另存为副本" }));

    await waitFor(() => expect(repository.saveProject).toHaveBeenCalledTimes(1));
    const saved = repository.saveProject.mock.calls[0]![0] as PoemProject;
    expect(saved.id).not.toBe(imported.id);
    expect(saved.lines.map((line) => line.id)).not.toEqual(
      imported.lines.map((line) => line.id)
    );
    expect(saved.title).toBe("导入稿");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("backs up the existing draft before replacing it with the import", async () => {
    const { existing, imported, repository, user } = await renderConflict();

    await user.click(
      screen.getByRole("button", { name: "替换并保留旧版" })
    );

    await waitFor(() => expect(repository.saveProject).toHaveBeenCalledTimes(2));
    const [backup, replacement] = repository.saveProject.mock.calls.map(
      ([project]) => project as PoemProject
    );
    expect(backup).toMatchObject({
      title: "旧稿（导入前备份）"
    });
    expect(backup!.id).not.toBe(existing.id);
    expect(backup!.lines.map((line) => line.id)).not.toEqual(
      existing.lines.map((line) => line.id)
    );
    expect(replacement).toEqual(imported);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
