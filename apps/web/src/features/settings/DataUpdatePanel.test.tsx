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
});
