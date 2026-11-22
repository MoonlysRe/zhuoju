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

export function isRangeFullyLocked(
  locks: CandidateLock[],
  expectedLength: number,
  range: { start: number; end: number } = {
    start: 0,
    end: expectedLength
  }
): boolean {
  if (range.end <= range.start) {
    return false;
  }
  const covered = Array.from(
    { length: range.end - range.start },
    () => false
  );
  for (const lock of locks) {
    const start = Math.max(range.start, Math.min(lock.start, range.end));
    const end = Math.max(start, Math.min(lock.end, range.end));
    for (let index = start; index < end; index += 1) {
      covered[index - range.start] = true;
    }
  }
  return covered.every(Boolean);
}

export function findNearestUnlockedRange(
  locks: CandidateLock[],
  expectedLength: number,
  selection: { start: number; end: number }
): { start: number; end: number } | null {
  if (expectedLength <= 0) {
    return null;
  }
  const covered = Array.from({ length: expectedLength }, () => false);
  for (const lock of locks) {
    const start = Math.max(0, Math.min(lock.start, expectedLength));
    const end = Math.max(start, Math.min(lock.end, expectedLength));
    for (let index = start; index < end; index += 1) {
      covered[index] = true;
    }
  }
  let best: { start: number; end: number; distance: number } | null = null;
  let start: number | null = null;
  for (let index = 0; index <= covered.length; index += 1) {
    if (index < covered.length && !covered[index] && start === null) {
      start = index;
      continue;
    }
    if (index === covered.length || covered[index]) {
      if (start === null) {
        continue;
      }
      const end = index;
      const distance =
        end <= selection.start
          ? selection.start - end
          : selection.end <= start
            ? start - selection.end
            : 0;
      if (
        best === null ||
        distance < best.distance ||
        (distance === best.distance && end - start > best.end - best.start)
      ) {
        best = { start, end, distance };
      }
      start = null;
    }
  }
  return best ? { start: best.start, end: best.end } : null;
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
