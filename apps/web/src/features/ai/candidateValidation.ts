export type CandidateRoute = "safe" | "novel" | "contrarian";
export type CandidateConstraintState = "valid" | "near" | "invalid";

export interface CandidateLock {
  start: number;
  end: number;
  level: "character" | "word" | "line" | "couplet";
}

export interface CandidateItem {
  text: string;
  route: CandidateRoute;
  reason: string;
  constraintState: CandidateConstraintState;
  evidenceIds: string[];
  isAiAssociation: boolean;
}

export interface CandidateValidationRequest {
  level: "character" | "word" | "line" | "couplet";
  expectedLength: number;
  currentText: string;
  locks: CandidateLock[];
  mustInclude: string[];
  forbidden: string[];
  ignoredConstraints?: string[];
}

export function validateCandidateLocally(
  request: CandidateValidationRequest,
  candidate: CandidateItem
): CandidateConstraintState {
  if (candidate.text.length !== request.expectedLength) {
    return "invalid";
  }
  if (request.forbidden.some((word) => candidate.text.includes(word))) {
    return "invalid";
  }
  if (request.mustInclude.some((word) => !candidate.text.includes(word))) {
    return "invalid";
  }
  for (const lock of request.locks) {
    if (
      request.currentText.slice(lock.start, lock.end) !==
      candidate.text.slice(lock.start, lock.end)
    ) {
      return "invalid";
    }
  }
  return candidate.constraintState;
}
