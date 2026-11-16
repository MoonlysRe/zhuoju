import { describe, expect, it } from "vitest";

import { parseBriefLocally, suggestFormFromDraft } from "./localBriefParser.js";

describe("parseBriefLocally", () => {
  it("rejects empty input", () => {
    expect(() => parseBriefLocally("   ")).toThrow(/输入/);
  });

  it("preserves raw input and derives editable brief fields", () => {
    const input = "深秋傍晚，独自在江边等船。情绪：怅惘。必须包含：暮色。禁用：繁华。";

    const brief = parseBriefLocally(input);

    expect(brief.rawInputs).toEqual([input]);
    expect(brief.season).toBe("秋");
    expect(brief.emotion).toContain("怅惘");
    expect(brief.mustInclude).toContain("暮色");
    expect(brief.forbidden).toContain("繁华");
    expect(brief.notes).toContain("江边等船");
  });
});

describe("suggestFormFromDraft", () => {
  it("suggests qijue for four lines of seven characters without confirming it", () => {
    expect(
      suggestFormFromDraft([
        "秋色满江天欲暮",
        "孤帆一片日边来",
        "长风吹起芦花雪",
        "归雁声声入客怀"
      ])
    ).toMatchObject({
      form: "qijue"
    });
  });

  it("suggests wujue for four lines of five characters", () => {
    expect(
      suggestFormFromDraft(["空山新雨后", "天气晚来秋", "明月松间照", "清泉石上流"])
    ).toMatchObject({
      form: "wujue"
    });
  });

  it("returns no form for mixed line lengths", () => {
    expect(suggestFormFromDraft(["五言一句", "这是七个汉字的一句", "再来五言", "最后五言"])).toMatchObject({
      form: null
    });
  });
});
