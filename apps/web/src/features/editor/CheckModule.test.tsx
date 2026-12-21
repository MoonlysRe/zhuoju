import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CheckModule } from "./CheckModule.js";

afterEach(() => {
  cleanup();
});

function renderModule(
  overrides: Partial<Parameters<typeof CheckModule>[0]> = {}
) {
  const props = {
    busy: false,
    message: null,
    mode: "line" as const,
    onChoose: vi.fn(),
    ...overrides
  };
  render(<CheckModule {...props} />);
  return props;
}

describe("CheckModule", () => {
  it("groups the three checks under one heading and marks the active choice", () => {
    const props = renderModule();

    expect(
      screen.getByRole("heading", { name: "查重与意象" })
    ).toBeTruthy();
    const group = screen.getByRole("group", { name: "选择检查方式" });
    expect(within(group).getAllByRole("button")).toHaveLength(3);
    const line = within(group).getByRole("button", { name: /当前句查重/ });
    expect(line.getAttribute("aria-pressed")).toBe("true");
    expect(
      within(group).getByRole("button", { name: /全篇查重/ }).getAttribute("aria-pressed")
    ).toBe("false");
    expect(
      within(group).getByRole("button", { name: /意象相近/ }).getAttribute("aria-pressed")
    ).toBe("false");

    fireEvent.click(within(group).getByRole("button", { name: /全篇查重/ }));
    expect(props.onChoose).toHaveBeenCalledWith("poem");
  });

  it("shows the active description and disables all choices while busy", () => {
    renderModule({
      busy: true,
      message: "正在检查全篇…",
      mode: "poem"
    });

    expect(screen.getByText(/逐句比较全篇非空句/)).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("正在检查全篇…");
    for (const option of screen.getAllByRole("button")) {
      expect((option as HTMLButtonElement).disabled).toBe(true);
    }
    expect(
      screen.getByRole("button", { name: /全篇查重/ }).getAttribute("aria-busy")
    ).toBe("true");
  });

  it("renders the active mode's result inside the module", () => {
    render(
      <CheckModule
        busy={false}
        message={null}
        mode="imagery"
        onChoose={vi.fn()}
      >
        <p>意象结果占位</p>
      </CheckModule>
    );

    expect(screen.getByText(/按人工意象词表/)).toBeTruthy();
    expect(screen.getByText("意象结果占位")).toBeTruthy();
  });
});
