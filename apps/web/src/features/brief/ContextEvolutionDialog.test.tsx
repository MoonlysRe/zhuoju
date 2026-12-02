import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ContextEvolutionDialog } from "./ContextEvolutionDialog.js";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("ContextEvolutionDialog", () => {
  it("saves a note without an AI target", async () => {
    const onSubmit = vi.fn().mockResolvedValue(true);
    render(
      <ContextEvolutionDialog
        loading={false}
        onClose={vi.fn()}
        onSubmit={onSubmit}
        open
        selectedDirectionId={null}
      />
    );

    expect(
      screen.getByRole("button", { name: "仅保存理解" })
    ).toBeTruthy();
    fireEvent.change(
      screen.getByPlaceholderText(/后来觉得等待的不是某个人/),
      { target: { value: "等待的是时间本身。" } }
    );
    fireEvent.click(screen.getByRole("button", { name: "仅保存理解" }));

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith("等待的是时间本身。", [])
    );
  });

  it("supports multiple update targets and disables skeleton without a direction", async () => {
    const onSubmit = vi.fn().mockResolvedValue(true);
    render(
      <ContextEvolutionDialog
        loading={false}
        onClose={vi.fn()}
        onSubmit={onSubmit}
        open
        selectedDirectionId={null}
      />
    );

    expect(
      (screen.getByRole("checkbox", {
        name: /写作骨架/
      }) as HTMLInputElement).disabled
    ).toBe(true);
    fireEvent.change(
      screen.getByPlaceholderText(/后来觉得等待的不是某个人/),
      { target: { value: "末句要落在动作。" } }
    );
    fireEvent.click(
      screen.getByRole("checkbox", { name: /方向路线/ })
    );
    fireEvent.click(
      screen.getByRole("checkbox", { name: /递进问题/ })
    );
    fireEvent.click(
      screen.getByRole("button", { name: "保存并更新所选内容" })
    );

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith("末句要落在动作。", [
        "directions",
        "questions"
      ])
    );
  });

  it("requires confirmation before closing a pending update", () => {
    const onClose = vi.fn();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(
      <ContextEvolutionDialog
        loading
        onClose={onClose}
        onSubmit={vi.fn()}
        open
        selectedDirectionId="direction-1"
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "关闭补充理解" }));
    expect(confirm).toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
});
