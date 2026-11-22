import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { browserDataPackService } from "../../lib/data/dataPackService.js";
import { DataUpdatePanel } from "./DataUpdatePanel.js";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("DataUpdatePanel", () => {
  it("recovers a completed staged pack and lets the user activate it", async () => {
    vi.spyOn(browserDataPackService, "getCurrentVersion").mockResolvedValue(
      "2026.11.21"
    );
    vi.spyOn(browserDataPackService, "listStagedVersions").mockResolvedValue([
      "2026.12.01"
    ]);
    vi.spyOn(browserDataPackService, "getStorageUsage").mockResolvedValue({
      usedBytes: 12 * 1024 * 1024,
      cleanableBytes: 0,
      versions: [
        {
          version: "2026.11.21",
          bytes: 8 * 1024 * 1024,
          referenced: true,
          current: true
        },
        {
          version: "2026.12.01",
          bytes: 4 * 1024 * 1024,
          referenced: false,
          current: false
        }
      ]
    });
    const activate = vi
      .spyOn(browserDataPackService, "activateVersion")
      .mockResolvedValue();
    const check = vi.spyOn(browserDataPackService, "checkForUpdate");

    render(<DataUpdatePanel />);

    expect(
      await screen.findByText("已下载版本：2026.12.01，等待你启用。")
    ).toBeTruthy();
    expect(check).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "启用新数据" }));

    await waitFor(() =>
      expect(activate).toHaveBeenCalledWith("2026.12.01")
    );
    expect(
      screen.getByText(
        "已启用数据版本 2026.12.01。新建草稿会记录此版本；当前资料检索使用已启用版本。"
      )
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "启用新数据" })
    ).toBeNull();
  });

  it("shows sharded size without a total-cap warning", async () => {
    vi.spyOn(browserDataPackService, "getCurrentVersion").mockResolvedValue(
      null
    );
    vi.spyOn(browserDataPackService, "listStagedVersions").mockResolvedValue([]);
    vi.spyOn(browserDataPackService, "getStorageUsage").mockResolvedValue({
      usedBytes: 0,
      cleanableBytes: 0,
      versions: []
    });
    vi.spyOn(browserDataPackService, "checkForUpdate").mockResolvedValue({
      available: true,
      manifest: {
        schemaVersion: 2,
        format: "sharded-v1",
        version: "2026.12.1",
        totalSize: 60 * 1024 * 1024,
        capabilities: {
          poetry: true,
          allusions: true,
          fullOfflineDownload: true
        },
        catalogs: [
          {
            kind: "poetry",
            path: "catalogs/poetry.json",
            size: 100,
            sha256: "a".repeat(64),
            recordCount: 1
          }
        ],
        shards: [
          {
            id: "poetry-1",
            kind: "poetry",
            path: "poetry/1.json",
            size: 100,
            sha256: "a".repeat(64),
            contentHash: "a".repeat(64),
            coverage: ["唐"]
          }
        ]
      }
    });
    render(<DataUpdatePanel />);

    fireEvent.click(
      await screen.findByRole("button", { name: "检查数据更新" })
    );

    expect(await screen.findByText(/无总容量上限/)).toBeTruthy();
    expect(screen.getByText(/预计占用 60 MB/)).toBeTruthy();
    expect(screen.getByLabelText("下载完整离线资料库")).toBeTruthy();
    expect(screen.queryByText(/超过 50MB/)).toBeNull();
  });

  it("prevents deleting a version referenced by a project", async () => {
    vi.spyOn(browserDataPackService, "getCurrentVersion").mockResolvedValue(
      "2026.11.21"
    );
    vi.spyOn(browserDataPackService, "listStagedVersions").mockResolvedValue([]);
    vi.spyOn(browserDataPackService, "getStorageUsage").mockResolvedValue({
      usedBytes: 20 * 1024 * 1024,
      cleanableBytes: 0,
      versions: [
        {
          version: "2026.12.1",
          bytes: 20 * 1024 * 1024,
          referenced: true,
          current: false
        }
      ]
    });

    render(<DataUpdatePanel />);

    expect(
      await screen.findByText(/仍被草稿引用，暂不能清理/)
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "清理 2026.12.1" })
    ).toBeNull();
  });
});
