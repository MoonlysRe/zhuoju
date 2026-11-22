import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { WorkspaceStatusBar } from "./WorkspaceStatusBar.js";

afterEach(() => {
  cleanup();
});

describe("WorkspaceStatusBar", () => {
  it("shows the save state and invokes available history actions", () => {
    const onUndo = vi.fn();
    const onRedo = vi.fn();
    const onRestoreSnapshot = vi.fn();
    render(
      <WorkspaceStatusBar
        canUndo
        canRedo={false}
        hasSnapshot
        onRedo={onRedo}
        onRestoreSnapshot={onRestoreSnapshot}
        onUndo={onUndo}
        saveState={{ kind: "saving", text: "正在保存正文…" }}
      />
    );

    expect(screen.getByText("正在保存正文…")).toBeTruthy();
    expect(
      (screen.getByRole("button", { name: "重做" }) as HTMLButtonElement).disabled
    ).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "撤销" }));
    fireEvent.click(screen.getByRole("button", { name: "恢复最近快照" }));

    expect(onUndo).toHaveBeenCalledOnce();
    expect(onRedo).not.toHaveBeenCalled();
    expect(onRestoreSnapshot).toHaveBeenCalledOnce();
  });

  it("disables history and snapshot controls when none are available", () => {
    render(
      <WorkspaceStatusBar
        canRedo={false}
        canUndo={false}
        hasSnapshot={false}
        onRedo={vi.fn()}
        onRestoreSnapshot={vi.fn()}
        onUndo={vi.fn()}
        saveState={{ kind: "saved", text: "已保存到本地" }}
      />
    );

    expect(
      (screen.getByRole("button", { name: "撤销" }) as HTMLButtonElement).disabled
    ).toBe(true);
    expect(
      (screen.getByRole("button", { name: "重做" }) as HTMLButtonElement).disabled
    ).toBe(true);
    expect(
      (
        screen.getByRole("button", {
          name: "恢复最近快照"
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
  });
});
