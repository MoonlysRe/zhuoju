import {
  act,
  cleanup,
  fireEvent,
  render,
  screen
} from "@testing-library/react";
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
  it("compares a proposal with the current poem line by line", () => {
    render(<DraftComparePanel variants={variants} currentLines={[variants[0]!.lines[0]!, "", "旧句", "旧句"]} onAdoptLine={vi.fn()} />);
    expect(screen.getAllByText("原句保留")).toHaveLength(1);
    expect(screen.getAllByText("补写")).toHaveLength(1);
    expect(screen.getAllByText(/原句 · 旧句/)).toHaveLength(2);
  });

  it("shows all drafts separately and adopts only one clicked line", () => {
    const onAdoptLine = vi.fn().mockResolvedValue(true);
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

  it("marks a line adopted only after persistence succeeds", async () => {
    let resolveAdoption!: (succeeded: boolean) => void;
    const adoption = new Promise<boolean>((resolve) => {
      resolveAdoption = resolve;
    });
    const onAdoptLine = vi.fn().mockReturnValue(adoption);
    render(<DraftComparePanel variants={variants} onAdoptLine={onAdoptLine} />);

    fireEvent.click(screen.getAllByRole("button", { name: "采用此句" })[1]!);

    expect(onAdoptLine).toHaveBeenCalledOnce();
    expect(screen.queryByText("已采用 · 稳妥稿")).toBeNull();

    await act(async () => {
      resolveAdoption(true);
      await adoption;
    });

    expect(screen.getByRole("tab", { name: "稳妥稿" })).toBeTruthy();
    expect(screen.getByText("已采用 · 稳妥稿")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "改用此句" })).toHaveLength(1);
  });

  it("keeps a failed line unadopted and offers a retry", async () => {
    const onAdoptLine = vi.fn().mockResolvedValue(false);
    render(<DraftComparePanel variants={variants} onAdoptLine={onAdoptLine} />);

    fireEvent.click(screen.getAllByRole("button", { name: "采用此句" })[1]!);

    expect(await screen.findByText("采用失败，请重试")).toBeTruthy();
    expect(screen.queryByText("已采用 · 稳妥稿")).toBeNull();
    expect(screen.getAllByRole("button", { name: "采用此句" })).toHaveLength(4);
    expect(onAdoptLine).toHaveBeenCalledOnce();
  });
});
