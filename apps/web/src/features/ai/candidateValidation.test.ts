import { describe, expect, it } from "vitest";

import {
  findNearestUnlockedRange,
  isRangeFullyLocked,
  validateCandidateLocally,
  type CandidateValidationRequest
} from "./candidateValidation.js";

const request: CandidateValidationRequest = {
  level: "line",
  expectedLength: 7,
  currentText: "秋色满江天欲暮",
  locks: [{ start: 0, end: 2, level: "word" }],
  mustInclude: ["秋"],
  forbidden: ["繁华"],
  ignoredConstraints: ["保留上下空间关系"]
};

function candidate(text: string) {
  return {
    text,
    route: "safe" as const,
    reason: "test",
    constraintState: "valid" as const,
    evidenceIds: [],
    isAiAssociation: false
  };
}

describe("validateCandidateLocally", () => {
  it("accepts a candidate while ignoring descriptive constraints", () => {
    expect(validateCandidateLocally(request, candidate("秋色满江天欲晓"))).toBe("valid");
  });

  it("rejects changed lock content, forbidden words, missing required words, and wrong length", () => {
    expect(validateCandidateLocally(request, candidate("春色满江天欲晓"))).toBe("invalid");
    expect(validateCandidateLocally(request, candidate("秋色繁华满江天"))).toBe("invalid");
    expect(validateCandidateLocally(request, candidate("景色满江天欲晓"))).toBe("invalid");
    expect(validateCandidateLocally(request, candidate("秋色满江"))).toBe("invalid");
  });
});

describe("isRangeFullyLocked", () => {
  it("detects a fully locked range across adjacent locks", () => {
    expect(
      isRangeFullyLocked(
        [
          { start: 0, end: 2, level: "word" },
          { start: 2, end: 3, level: "character" }
        ],
        3
      )
    ).toBe(true);
  });

  it("keeps candidate requests available when part of the range is unlocked", () => {
    expect(
      isRangeFullyLocked(
        [{ start: 1, end: 3, level: "word" }],
        3
      )
    ).toBe(false);
  });
});

describe("findNearestUnlockedRange", () => {
  it("finds the editable middle when the selection is a locked suffix", () => {
    expect(
      findNearestUnlockedRange(
        [
          { start: 0, end: 4, level: "word" },
          { start: 6, end: 7, level: "character" }
        ],
        7,
        { start: 6, end: 7 }
      )
    ).toEqual({ start: 4, end: 6 });
  });
});
