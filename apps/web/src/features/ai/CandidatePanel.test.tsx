import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CandidatePanel } from "./CandidatePanel.js";
import type { CandidateValidationRequest } from "./candidateValidation.js";

afterEach(() => {
  cleanup();
});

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
      <CandidatePanel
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
    const onAdopt = vi.fn();
    const value = candidate("秋色满江天欲晓", "valid");
    render(
      <CandidatePanel request={request} candidates={[value]} onAdopt={onAdopt} />
    );

    expect(onAdopt).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "采用此候选" }));
    expect(onAdopt).toHaveBeenCalledWith(expect.objectContaining({ text: value.text }));
  });
});
