import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MaterialCard } from "./MaterialCard.js";

const material = {
  id: "material-1",
  lineText: "空山新雨后",
  title: "山居秋暝",
  author: "王维",
  dynasty: "唐",
  lineLength: 5 as const,
  sourceName: "全唐诗",
  sourceTier: "primary" as const,
  sourceUrl: "https://example.org/tang",
  fitReason: "正文命中“空山”"
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("MaterialCard", () => {
  it("renders a text provenance label and formal source details", () => {
    render(<MaterialCard material={material} />);

    expect(screen.getByText("古籍可核实")).toBeTruthy();
    expect(screen.getByText("山居秋暝")).toBeTruthy();
    expect(screen.getByText(/王维/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "复制原文" })).toBeTruthy();
  });

  it("keeps copy available beside a project-specific add action", () => {
    const onAdd = vi.fn();
    render(
      <MaterialCard
        material={material}
        targetProjectTitle="秋夜旧渡待归"
        onAdd={onAdd}
      />
    );

    expect(screen.getByRole("button", { name: "复制原文" })).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "加入《秋夜旧渡待归》" })
    );
    expect(onAdd).toHaveBeenCalledWith(material);
  });

  it("disables the add action and explains how to enable it without a target", () => {
    render(<MaterialCard material={material} />);

    expect(screen.getByRole("button", { name: "复制原文" })).toBeTruthy();
    expect(
      (screen.getByRole("button", { name: "先打开草稿" }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
    expect(
      screen.getByText("先打开一份草稿后，才能加入参考资料。")
    ).toBeTruthy();
  });

  it("keeps AI association labels distinct", () => {
    render(
      <MaterialCard
        material={{
          ...material,
          id: "ai-1",
          sourceTier: "ai_association",
          sourceName: "AI 联想",
          sourceUrl: undefined
        }}
      />
    );

    expect(screen.getAllByText("AI 联想").length).toBeGreaterThan(0);
  });
});
