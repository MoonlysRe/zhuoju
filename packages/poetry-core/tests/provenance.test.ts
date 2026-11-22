import { describe, expect, it } from "vitest";

import {
  ORIGIN_LABELS,
  SOURCE_TIER_LABELS,
  markExactQuote,
  mergeAdjacentLocks,
  normalizeLocks,
  updateLineText,
  validateNoLockedMutation
} from "../src/provenance.js";
import type { PoemLine } from "../src/types.js";

function makeLine(overrides: Partial<PoemLine> = {}): PoemLine {
  return {
    id: "line-1",
    text: "一二三四五六七",
    locks: [],
    spans: [],
    tonePattern: Array<"ping" | "ze" | "free">(7).fill("free"),
    rhymeMark: false,
    ...overrides
  };
}

describe("lock normalization", () => {
  it("merges overlapping and adjacent compatible locks", () => {
    const normalized = normalizeLocks(
      [
        { start: 1, end: 3, level: "word" },
        { start: 0, end: 2, level: "word" },
        { start: 3, end: 5, level: "word" }
      ],
      7
    );

    expect(mergeAdjacentLocks(normalized)).toEqual([{ start: 0, end: 5, level: "word" }]);
  });

  it("rejects out-of-bounds and zero-length locks", () => {
    expect(() => normalizeLocks([{ start: 2, end: 8, level: "word" }], 7)).toThrow(
      /范围/
    );
    expect(() => normalizeLocks([{ start: 2, end: 2, level: "word" }], 7)).toThrow(
      /范围/
    );
  });
});

describe("locked mutation validation", () => {
  it("rejects a candidate that changes any locked character", () => {
    const line = makeLine({
      locks: [{ start: 2, end: 4, level: "word" }]
    });

    expect(() => validateNoLockedMutation(line, "一二改四五六七")).toThrow(/锁定/);
    expect(() => validateNoLockedMutation(line, "一二三四五六八")).not.toThrow();
  });
});

describe("provenance transitions", () => {
  it("turns an edited exact quote into an adaptation and keeps the original text", () => {
    const exactQuote = markExactQuote(makeLine(), { start: 0, end: 7 }, "source-1");

    const edited = updateLineText(exactQuote, "一二三四五六八");

    expect(edited.spans).toEqual([
      {
        start: 0,
        end: 7,
        origin: "adaptation",
        sourceId: "source-1",
        originalText: "一二三四五六七"
      }
    ]);
  });

  it("keeps AI associations visibly distinct from historical source tiers", () => {
    expect(SOURCE_TIER_LABELS.ai_association).toBe("AI 联想");
    expect(SOURCE_TIER_LABELS.primary).toBe("古籍可核实");
    expect(ORIGIN_LABELS.exact_quote).toBe("明示集句");
    expect(ORIGIN_LABELS.adaptation).toBe("化用");
  });

  it("keeps a whole-line AI adoption editable when its length changes", () => {
    const adopted = makeLine({
      text: "秋色满江天欲暮",
      spans: [
        {
          start: 0,
          end: 7,
          origin: "ai",
          aiRecordId: "ai-1"
        }
      ]
    });

    const shortened = updateLineText(adopted, "秋色满江天欲");
    expect(shortened.text).toBe("秋色满江天欲");
    expect(shortened.spans).toEqual([
      {
        start: 0,
        end: 6,
        origin: "ai_edited",
        aiRecordId: "ai-1"
      }
    ]);

    const expanded = updateLineText(shortened, "秋色满江天欲晚");
    expect(expanded.text).toBe("秋色满江天欲晚");
    expect(expanded.spans).toEqual([
      {
        start: 0,
        end: 7,
        origin: "ai_edited",
        aiRecordId: "ai-1"
      }
    ]);
  });
});
