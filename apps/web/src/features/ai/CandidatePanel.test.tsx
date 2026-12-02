import {
  act,
  cleanup,
  fireEvent,
  render,
  screen
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createBlankProject } from "@zhuoju/poetry-core";

import { CandidatePanel } from "./CandidatePanel.js";
import type { CandidateValidationRequest } from "./candidateValidation.js";

afterEach(() => {
  cleanup();
});

const project = createBlankProject({ form: "qijue" });

const request: CandidateValidationRequest = {
  level: "line",
  expectedLength: 7,
  currentText: "秋色满江天欲暮",
  locks: [{ start: 0, end: 2, level: "word" }],
  mustInclude: ["秋"],
  forbidden: ["繁华"]
};

function candidate(text: string, state: "valid" | "near" | "invalid", route = "safe") {
  return {
    text,
    route: route as "safe" | "novel" | "contrarian",
    reason: "一行理由",
    constraintState: state,
    evidenceIds: [],
    isAiAssociation: route !== "safe"
  };
}

describe("CandidatePanel", () => {
  it("hides invalid candidates and only reveals near candidates on demand", () => {
    render(
      <CandidatePanel project={project} lineIndex={0}
        request={request}
        candidates={[
          candidate("秋色满江天欲晓", "valid"),
          candidate("秋色繁华满江天", "invalid"),
          candidate("秋色满江天欲晚", "near", "novel")
        ]}
        onAdopt={vi.fn()}
      />
    );

    expect(screen.getByText("秋色满江天欲晓")).toBeTruthy();
    expect(screen.queryByText("秋色繁华满江天")).toBeNull();
    expect(screen.queryByText("秋色满江天欲晚")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "展开接近可用候选" }));
    expect(screen.getByText("秋色满江天欲晚")).toBeTruthy();
  });

  it("requires an explicit adopt click", () => {
    const onAdopt = vi.fn().mockResolvedValue(true);
    const value = candidate("秋色满江天欲晓", "valid");
    render(
      <CandidatePanel project={project} lineIndex={0} request={request} candidates={[value]} onAdopt={onAdopt} />
    );

    expect(onAdopt).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "采用到第 1 句" }));
    expect(onAdopt).toHaveBeenCalledWith(expect.objectContaining({ text: value.text }));
  });

  it("marks a candidate adopted only after persistence succeeds", async () => {
    let resolveAdoption!: (succeeded: boolean) => void;
    const adoption = new Promise<boolean>((resolve) => {
      resolveAdoption = resolve;
    });
    const onAdopt = vi.fn().mockReturnValue(adoption);
    render(
      <CandidatePanel project={project} lineIndex={0}
        request={request}
        candidates={[candidate("秋色满江天欲晓", "valid")]}
        onAdopt={onAdopt}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "采用到第 1 句" }));

    expect(
      (screen.getByRole("button", { name: "正在采用…" }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
    expect(screen.queryByText("已采用")).toBeNull();

    await act(async () => {
      resolveAdoption(true);
      await adoption;
    });

    expect(
      (screen.getByRole("button", { name: "已采用" }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
  });

  it("shows a retry on the candidate when persistence fails", async () => {
    const onAdopt = vi.fn().mockResolvedValue(false);
    render(
      <CandidatePanel project={project} lineIndex={0}
        request={request}
        candidates={[candidate("秋色满江天欲晓", "valid")]}
        onAdopt={onAdopt}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "采用到第 1 句" }));

    expect(await screen.findByText("采用失败，请重试")).toBeTruthy();
    expect(screen.queryByText("已采用")).toBeNull();
    expect(
      (screen.getByRole("button", { name: "采用到第 1 句" }) as HTMLButtonElement)
        .disabled
    ).toBe(false);
  });

  it("immediately hides a rejected direction and offers restore feedback", () => {
    const onRejectDirection = vi.fn();
    const onRestoreDirections = vi.fn();
    const safeOne = candidate("秋色满江天欲晓", "valid", "safe");
    const safeTwo = candidate("秋色满江天未暮", "valid", "safe");
    const novel = candidate("秋色满江晚潮生", "valid", "novel");
    render(
      <CandidatePanel project={project} lineIndex={0}
        candidates={[safeOne, safeTwo, novel]}
        onAdopt={vi.fn()}
        onRejectDirection={onRejectDirection}
        onRestoreDirections={onRestoreDirections}
        request={request}
      />
    );

    fireEvent.click(
      screen.getAllByRole("button", { name: "减少此类方向" })[0]!
    );

    expect(onRejectDirection).toHaveBeenCalledWith(safeOne);
    expect(screen.queryByText(safeOne.text)).toBeNull();
    expect(screen.queryByText(safeTwo.text)).toBeNull();
    expect(screen.getByText(novel.text)).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain(
      "已减少“稳妥”方向，隐藏 2 条候选"
    );

    fireEvent.click(screen.getByRole("button", { name: "恢复全部方向" }));
    expect(onRestoreDirections).toHaveBeenCalledOnce();
    expect(screen.getByText(safeOne.text)).toBeTruthy();
    expect(screen.getByText(safeTwo.text)).toBeTruthy();
  });

  it("explains when every candidate violates a lock or constraint", () => {
    render(
      <CandidatePanel project={project} lineIndex={0}
        candidates={[
          candidate("一灯枯坐听寒更", "invalid"),
          candidate("一灯枯坐数残更", "invalid")
        ]}
        onAdopt={vi.fn()}
        request={request}
      />
    );

    expect(screen.getByRole("status").textContent).toContain(
      "2 条候选因锁定或约束被拦截"
    );
    expect(screen.getByText(/未通过锁定或约束检查/)).toBeTruthy();
    expect(screen.queryByText(/都在已减少的方向中/)).toBeNull();
  });
});
