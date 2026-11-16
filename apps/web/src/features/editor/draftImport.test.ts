import { describe, expect, it } from "vitest";

import { inferForm, splitDraft } from "./draftImport.js";

describe("splitDraft", () => {
  it("splits newlines and Chinese sentence punctuation without empty lines", () => {
    expect(
      splitDraft(
        "秋色满江天欲暮。孤帆一片日边来！\n长风吹起芦花雪；归雁声声入客怀？\n"
      )
    ).toEqual([
      "秋色满江天欲暮",
      "孤帆一片日边来",
      "长风吹起芦花雪",
      "归雁声声入客怀"
    ]);
  });
});

describe("inferForm", () => {
  it("infers four uniform seven-character lines as qijue", () => {
    expect(
      inferForm([
        "秋色满江天欲暮",
        "孤帆一片日边来",
        "长风吹起芦花雪",
        "归雁声声入客怀"
      ])
    ).toBe("qijue");
  });

  it("keeps mixed line lengths as scratch", () => {
    expect(inferForm(["五言一句", "这是七个汉字的一句", "再来五言", "最后五言"])).toBeNull();
  });
});
