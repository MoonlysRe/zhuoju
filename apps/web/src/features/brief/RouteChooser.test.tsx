import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { RouteChooser } from "./RouteChooser.js";

afterEach(() => {
  cleanup();
});

const routes = [
  {
    kind: "safe" as const,
    title: "稳妥路线",
    structure: "先景后情",
    materialDirections: ["江", "雁"],
    risk: "常见"
  },
  {
    kind: "novel" as const,
    title: "创新路线",
    structure: "以静写动",
    materialDirections: ["暮色"],
    risk: "线索较多"
  },
  {
    kind: "contrarian" as const,
    title: "反向路线",
    structure: "归宿反写离别",
    materialDirections: ["归舟"],
    risk: "转折需解释"
  }
];

describe("RouteChooser", () => {
  it("shows three routes and never selects one automatically", () => {
    const onSelect = vi.fn();
    render(<RouteChooser routes={routes} onSelect={onSelect} onSkip={vi.fn()} />);

    expect(screen.getAllByRole("article")).toHaveLength(3);
    expect(onSelect).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "选择稳妥路线" }));
    expect(onSelect).toHaveBeenCalledWith(routes[0]);
  });

  it("allows skipping route selection", () => {
    const onSkip = vi.fn();
    render(<RouteChooser routes={routes} onSelect={vi.fn()} onSkip={onSkip} />);

    fireEvent.click(screen.getByRole("button", { name: "先不选路线" }));
    expect(onSkip).toHaveBeenCalledOnce();
  });
});
