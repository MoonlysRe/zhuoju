import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DraftComparePanel } from "./DraftComparePanel.js";

afterEach(() => {
  cleanup();
});

const variants = [
  {
    kind: "safe" as const,
    lines: ["一一一一一一一", "二二二二二二二", "三三三三三三三", "四四四四四四四"],
    rationale: "稳妥"
  },
  {
    kind: "novel" as const,
    lines: ["甲甲甲甲甲甲甲", "乙乙乙乙乙乙乙", "丙丙丙丙丙丙丙", "丁丁丁丁丁丁丁"],
    rationale: "创新"
  },
  {
    kind: "contrarian" as const,
    lines: ["子子子子子子子", "丑丑丑丑丑丑丑", "寅寅寅寅寅寅寅", "卯卯卯卯卯卯卯"],
    rationale: "反向"
  }
];

describe("DraftComparePanel", () => {
  it("shows all drafts separately and adopts only one clicked line", () => {
    const onAdoptLine = vi.fn();
    render(<DraftComparePanel variants={variants} onAdoptLine={onAdoptLine} />);

    expect(screen.getByRole("tab", { name: "稳妥稿" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "创新稿" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "反向稿" })).toBeTruthy();
    expect(onAdoptLine).not.toHaveBeenCalled();

    fireEvent.click(screen.getAllByRole("button", { name: "采用此句" })[0]!);
    expect(onAdoptLine).toHaveBeenCalledWith(
      expect.objectContaining({
        variantKind: "safe",
        lineIndex: 0,
        text: variants[0]!.lines[0]
      })
    );
  });
});
