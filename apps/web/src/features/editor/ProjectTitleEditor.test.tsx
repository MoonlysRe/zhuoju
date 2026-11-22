import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ProjectTitleEditor } from "./ProjectTitleEditor";

afterEach(() => {
  cleanup();
});

describe("ProjectTitleEditor", () => {
  it("renames the project through an explicit save action", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<ProjectTitleEditor onSave={onSave} title="秋夜独坐" />);

    expect(screen.getByRole("heading", { name: "秋夜独坐" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "重命名草稿" }));
    const input = screen.getByLabelText("草稿标题");
    await user.clear(input);
    await user.type(input, "秋夜等灯");
    await user.click(screen.getByRole("button", { name: "保存标题" }));

    await waitFor(() => expect(onSave).toHaveBeenCalledWith("秋夜等灯"));
    expect(screen.getByRole("heading", { name: "秋夜独坐" })).toBeTruthy();
  });

  it("rejects an empty title without closing the editor", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<ProjectTitleEditor onSave={onSave} title="秋夜独坐" />);

    await user.click(screen.getByRole("button", { name: "重命名草稿" }));
    await user.clear(screen.getByLabelText("草稿标题"));
    await user.click(screen.getByRole("button", { name: "保存标题" }));

    expect(screen.getByRole("alert").textContent).toContain("标题不能为空");
    expect(screen.getByLabelText("草稿标题")).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
  });
});
