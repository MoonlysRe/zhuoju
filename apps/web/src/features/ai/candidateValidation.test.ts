import { describe, expect, it } from "vitest";

import {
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
