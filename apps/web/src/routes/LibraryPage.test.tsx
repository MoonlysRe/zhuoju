import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import { verifiedAllusion } from "../features/evidence/allusionTestFixtures";
import { ProjectRepositoryProvider } from "../lib/db/ProjectRepositoryContext";
import { loadBundledAllusions } from "../lib/data/allusionPack";
import { loadBundledMaterials } from "../lib/data/materialPack";
import { LibraryPage } from "./LibraryPage";
import { createBlankProject } from "@zhuoju/poetry-core";

vi.mock("../lib/data/materialPack", () => ({
  loadBundledMaterials: vi.fn()
}));

vi.mock("../lib/data/allusionPack", () => ({
  loadBundledAllusions: vi.fn()
}));

vi.mock("../lib/data/packFileStorage", () => ({
  browserPackFileStorage: {}
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  localStorage.clear();
});

describe("LibraryPage navigation", () => {
  it("restores the allusion tab, query and accurate source summary from URL", async () => {
    vi.mocked(loadBundledMaterials).mockResolvedValue({
      version: "2026.11.22",
      format: "sharded-v1",
      materials: [],
      availability: { kind: "bundled", version: "2026.11.22" }
    } as never);
    vi.mocked(loadBundledAllusions).mockResolvedValue({
      version: "2026.11.22",
      records: [verifiedAllusion],
      loadDetails: vi.fn()
    });
    const repository = {
      createProject: vi.fn(),
      getProject: vi.fn().mockResolvedValue(null),
      listProjects: vi.fn().mockResolvedValue([]),
      saveProject: vi.fn(),
      deleteProject: vi.fn(),
      listDeletedProjects: vi.fn().mockResolvedValue([]),
      restoreProject: vi.fn(),
      purgeProject: vi.fn()
    };

    render(
      <ProjectRepositoryProvider repository={repository}>
        <MemoryRouter
          initialEntries={["/library?tab=allusions&q=%E8%8A%B1%E6%9C%B5"]}
        >
          <Routes>
            <Route path="/library" element={<LibraryPage />} />
          </Routes>
        </MemoryRouter>
      </ProjectRepositoryProvider>
    );

    expect(
      (await screen.findByRole("tab", { name: "典故" })).getAttribute(
        "aria-selected"
      )
    ).toBe("true");
    expect(
      (screen.getByLabelText("检索典故") as HTMLInputElement).value
    ).toBe("花朵");
    expect(
      await screen.findByText(/1 条有来源典故/)
    ).toBeTruthy();
  });

  it("browses the currently activated library instead of pinning to the draft version", async () => {
    vi.mocked(loadBundledMaterials).mockResolvedValue({
      version: "2026.11.22",
      format: "sharded-v1",
      materials: [],
      availability: { kind: "installed", version: "2026.11.22" }
    } as never);
    vi.mocked(loadBundledAllusions).mockResolvedValue({
      version: "2026.11.22",
      records: [],
      loadDetails: vi.fn()
    });
    const project = createBlankProject({
      id: "project-old-version",
      title: "旧草稿",
      now: "2026-11-22T00:00:00Z"
    });
    localStorage.setItem(
      "zhuoju.lastProjectId",
      project.id
    );
    const repository = {
      createProject: vi.fn(),
      getProject: vi.fn().mockResolvedValue(project),
      listProjects: vi.fn().mockResolvedValue([]),
      saveProject: vi.fn(),
      deleteProject: vi.fn(),
      listDeletedProjects: vi.fn().mockResolvedValue([]),
      restoreProject: vi.fn(),
      purgeProject: vi.fn()
    };

    render(
      <ProjectRepositoryProvider repository={repository}>
        <MemoryRouter initialEntries={["/library"]}>
          <Routes>
            <Route path="/library" element={<LibraryPage />} />
          </Routes>
        </MemoryRouter>
      </ProjectRepositoryProvider>
    );

    await screen.findByText(/当前草稿建档版本/);
    expect(loadBundledMaterials).toHaveBeenCalledWith();
  });

  it("offers an install action while the pack is only bundled", async () => {
    vi.mocked(loadBundledMaterials).mockResolvedValue({
      version: "2026.11.22",
      format: "sharded-v1",
      materials: [],
      availability: { kind: "bundled", version: "2026.11.22" }
    } as never);
    vi.mocked(loadBundledAllusions).mockResolvedValue({
      version: "2026.11.22",
      records: [],
      loadDetails: vi.fn()
    });
    const repository = {
      createProject: vi.fn(),
      getProject: vi.fn().mockResolvedValue(null),
      listProjects: vi.fn().mockResolvedValue([])
    };

    render(
      <MemoryRouter initialEntries={["/library"]}>
        <ProjectRepositoryProvider repository={repository as never}>
          <Routes>
            <Route path="/library" element={<LibraryPage />} />
          </Routes>
        </ProjectRepositoryProvider>
      </MemoryRouter>
    );

    expect(
      await screen.findByRole("button", { name: "安装离线数据包" })
    ).toBeTruthy();
  });

  it("hides the install action once the pack is installed", async () => {
    vi.mocked(loadBundledMaterials).mockResolvedValue({
      version: "2026.11.22",
      format: "sharded-v1",
      materials: [],
      availability: { kind: "installed", version: "2026.11.22", offlineReady: true }
    } as never);
    vi.mocked(loadBundledAllusions).mockResolvedValue({
      version: "2026.11.22",
      records: [],
      loadDetails: vi.fn()
    });
    const repository = {
      createProject: vi.fn(),
      getProject: vi.fn().mockResolvedValue(null),
      listProjects: vi.fn().mockResolvedValue([])
    };

    render(
      <MemoryRouter initialEntries={["/library"]}>
        <ProjectRepositoryProvider repository={repository as never}>
          <Routes>
            <Route path="/library" element={<LibraryPage />} />
          </Routes>
        </ProjectRepositoryProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText(/已安装离线数据包/)).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "安装离线数据包" })
    ).toBeNull();
  });
});
