import type {
  LineOrigin,
  LockLevel,
  LockTarget,
  PoemLine,
  SourceTier,
  TextRange
} from "./types.js";

export const SOURCE_TIER_LABELS = {
  primary: "古籍可核实",
  secondary: "二手材料",
  web: "待核实线索",
  ai_association: "AI 联想"
} as const satisfies Record<SourceTier, string>;

export const ORIGIN_LABELS = {
  user: "用户原创",
  exact_quote: "明示集句",
  adaptation: "化用",
  ai: "AI 草稿",
  ai_edited: "AI 后改写"
} as const satisfies Record<LineOrigin, string>;

export type ProvenanceErrorCode =
  | "INVALID_RANGE"
  | "INVALID_LOCK"
  | "LOCKED_CONTENT"
  | "MISSING_SOURCE"
  | "UNSUPPORTED_EDIT";

export class ProvenanceError extends Error {
  readonly code: ProvenanceErrorCode;

  constructor(code: ProvenanceErrorCode, message: string) {
    super(message);
    this.name = "ProvenanceError";
    this.code = code;
  }
}

const lockLevelRank: Record<LockLevel, number> = {
  character: 0,
  word: 1,
  line: 2,
  couplet: 3
};

function assertRange(range: TextRange, textLength: number): void {
  if (
    !Number.isInteger(range.start) ||
    !Number.isInteger(range.end) ||
    range.start < 0 ||
    range.end > textLength ||
    range.end <= range.start
  ) {
    throw new ProvenanceError("INVALID_RANGE", "范围超出当前句或起点不小于终点。");
  }
}

function rangesOverlap(left: TextRange, right: TextRange): boolean {
  return left.start < right.end && right.start < left.end;
}

export function normalizeLocks(locks: LockTarget[], textLength: number): LockTarget[] {
  const validated = locks.map((lock) => {
    assertRange(lock, textLength);
    if (lock.level === "character" && lock.end - lock.start !== 1) {
      throw new ProvenanceError("INVALID_LOCK", "单字锁定必须恰好覆盖一个字。");
    }
    return { ...lock };
  });
  const sorted = validated.sort(
    (left, right) => left.start - right.start || left.end - right.end
  );
  const merged: LockTarget[] = [];

  for (const lock of sorted) {
    const previous = merged.at(-1);
    if (!previous || previous.end <= lock.start) {
      merged.push(lock);
      continue;
    }

    const level =
      lockLevelRank[previous.level] >= lockLevelRank[lock.level]
        ? previous.level
        : lock.level;
    merged[merged.length - 1] = {
      start: Math.min(previous.start, lock.start),
      end: Math.max(previous.end, lock.end),
      level
    };
  }

  return merged;
}

export function mergeAdjacentLocks(locks: LockTarget[]): LockTarget[] {
  const merged: LockTarget[] = [];

  for (const lock of locks) {
    const previous = merged.at(-1);
    if (!previous || previous.end !== lock.start || previous.level !== lock.level) {
      merged.push({ ...lock });
      continue;
    }

    merged[merged.length - 1] = {
      start: previous.start,
      end: lock.end,
      level: previous.level
    };
  }

  return merged;
}

function replaceSpan(
  line: PoemLine,
  range: TextRange,
  span: PoemLine["spans"][number]
): PoemLine {
  assertRange(range, line.text.length);
  return {
    ...line,
    spans: line.spans
      .filter((current) => !rangesOverlap(current, range))
      .concat(span)
      .sort((left, right) => left.start - right.start || left.end - right.end)
  };
}

export function markExactQuote(
  line: PoemLine,
  range: TextRange,
  sourceId: string
): PoemLine {
  if (!sourceId.trim()) {
    throw new ProvenanceError("MISSING_SOURCE", "集句必须绑定来源。");
  }

  return replaceSpan(line, range, {
    ...range,
    origin: "exact_quote",
    sourceId
  });
}

export function markAdaptation(
  line: PoemLine,
  range: TextRange,
  sourceId: string,
  originalText: string
): PoemLine {
  if (!sourceId.trim() || !originalText.trim()) {
    throw new ProvenanceError("MISSING_SOURCE", "化用必须保留来源和原句。");
  }

  return replaceSpan(line, range, {
    ...range,
    origin: "adaptation",
    sourceId,
    originalText
  });
}

export function validateNoLockedMutation(line: PoemLine, candidate: string): void {
  for (const lock of line.locks) {
    if (line.text.slice(lock.start, lock.end) !== candidate.slice(lock.start, lock.end)) {
      throw new ProvenanceError(
        "LOCKED_CONTENT",
        "锁定内容不能被 AI、建议或未解锁的编辑修改。"
      );
    }
  }
}

function changedRanges(previous: string, next: string): TextRange[] {
  const maximum = Math.max(previous.length, next.length);
  const ranges: TextRange[] = [];

  for (let index = 0; index < maximum; index += 1) {
    if ((previous[index] ?? "") === (next[index] ?? "")) {
      continue;
    }

    const previousRange = ranges.at(-1);
    if (previousRange?.end === index) {
      previousRange.end = index + 1;
    } else {
      ranges.push({ start: index, end: index + 1 });
    }
  }

  return ranges;
}

function updateWholeLineSpan(
  line: PoemLine,
  nextText: string
): PoemLine["spans"][number] | null {
  const span = line.spans[0];
  if (
    line.spans.length !== 1 ||
    !span ||
    span.start !== 0 ||
    span.end !== line.text.length
  ) {
    return null;
  }

  const nextSpan = {
    ...span,
    start: 0,
    end: nextText.length
  };
  if (span.origin === "exact_quote") {
    return {
      ...nextSpan,
      origin: "adaptation",
      originalText: span.originalText ?? line.text
    };
  }
  if (span.origin === "ai") {
    return {
      ...nextSpan,
      origin: "ai_edited"
    };
  }
  return nextSpan;
}

export function updateLineText(line: PoemLine, nextText: string): PoemLine {
  validateNoLockedMutation(line, nextText);
  if (line.text === nextText) {
    return {
      ...line,
      locks: line.locks.map((lock) => ({ ...lock })),
      spans: line.spans.map((span) => ({ ...span })),
      tonePattern: [...line.tonePattern]
    };
  }

  if (line.spans.length > 0 && line.text.length !== nextText.length) {
    const wholeLineSpan = updateWholeLineSpan(line, nextText);
    if (wholeLineSpan) {
      return {
        ...line,
        text: nextText,
        spans: [wholeLineSpan]
      };
    }
    throw new ProvenanceError(
      "UNSUPPORTED_EDIT",
      "带出处范围的句子改变长度时，需要使用出处编辑流程。"
    );
  }

  const changes = changedRanges(line.text, nextText);
  return {
    ...line,
    text: nextText,
    spans: line.spans.map((span) => {
      if (!changes.some((change) => rangesOverlap(change, span))) {
        return { ...span };
      }

      if (span.origin === "exact_quote") {
        return {
          ...span,
          origin: "adaptation",
          originalText: span.originalText ?? line.text
        };
      }

      if (span.origin === "ai") {
        return {
          ...span,
          origin: "ai_edited"
        };
      }

      return { ...span };
    })
  };
}
