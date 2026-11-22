import { describe, expect, it } from "vitest";

import { planDraftImport } from "./draftParser";

describe("planDraftImport", () => {
  it("imports four seven-character lines separated by Chinese commas and periods", () => {
    const plan = planDraftImport(
      "秋夜独坐\n清霜落尽月当门，竹影摇窗夜气昏。欲寄相思无雁过，一灯枯坐到更深。"
    );

    expect(plan.title).toBe("秋夜独坐");
    expect(plan.lines).toEqual([
      "清霜落尽月当门",
      "竹影摇窗夜气昏",
      "欲寄相思无雁过",
      "一灯枯坐到更深"
    ]);
    expect(plan.suggestedForm).toBe("qijue");
    expect(plan.ignoredText).toEqual([]);
    expect(plan.warnings).toEqual([]);
  });

  it("honors an explicit form instruction without treating it as a poem line", () => {
    const plan = planDraftImport("想写成七绝");

    expect(plan.lines).toEqual([]);
    expect(plan.suggestedForm).toBe("qijue");
    expect(plan.ignoredText).toContain("想写成七绝");
  });

  it("accepts a short seed without calling it malformed verse", () => {
    const plan = planDraftImport("孤灯");

    expect(plan.lines).toEqual([]);
    expect(plan.suggestedForm).toBeNull();
    expect(plan.ignoredText).toEqual([]);
    expect(plan.warnings).toEqual([]);
  });

  it("treats punctuated prose as a creative seed instead of failed verse import", () => {
    const plan = planDraftImport(
      "深秋夜雨，旧渡口没有船，只剩一盏将熄的灯，和仍在等归人的我。"
    );

    expect(plan.lines).toEqual([]);
    expect(plan.suggestedForm).toBeNull();
    expect(plan.ignoredText).toEqual([]);
    expect(plan.warnings).toEqual([]);
  });

  it("keeps title, instructions, and mixed notes out of the poem lines", () => {
    const plan = planDraftImport(
      [
        "秋夜",
        "想写成七绝",
        "注：这是睡前草稿",
        "清霜落尽月当门，竹影摇窗夜气昏。",
        "这里再补一句说明。",
        "欲寄相思无雁过，一灯枯坐到更深。"
      ].join("\n")
    );

    expect(plan.title).toBe("秋夜");
    expect(plan.lines).toEqual([
      "清霜落尽月当门",
      "竹影摇窗夜气昏",
      "欲寄相思无雁过",
      "一灯枯坐到更深"
    ]);
    expect(plan.suggestedForm).toBe("qijue");
    expect(plan.ignoredText).toEqual(
      expect.arrayContaining([
        "想写成七绝",
        "注：这是睡前草稿",
        "这里再补一句说明"
      ])
    );
  });

  it("warns instead of importing an overlong partial line", () => {
    const plan = planDraftImport("清霜落尽月当门今夜又添一句");

    expect(plan.lines).toEqual([]);
    expect(plan.ignoredText).toContain("清霜落尽月当门今夜又添一句");
    expect(plan.warnings.join("")).toMatch(/五言或七言/);
  });
});
