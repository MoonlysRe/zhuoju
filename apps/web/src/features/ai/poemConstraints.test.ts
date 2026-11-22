import { describe, expect, it } from "vitest";

import { literalPoemConstraints } from "./poemConstraints.js";

describe("literalPoemConstraints", () => {
  it("keeps short words that can occur verbatim in a poem line", () => {
    expect(literalPoemConstraints(["孤灯", "暮色"], 5)).toEqual([
      "孤灯",
      "暮色"
    ]);
  });

  it("drops descriptive writing directions from literal constraints", () => {
    expect(
      literalPoemConstraints(
        [
          "保留“平地—碧霄”的上下空间对照、围绕仰望与被仰望的关系展开",
          "不得伪造作者、篇名、卷次或伪原文"
        ],
        5
      )
    ).toEqual([]);
  });
});
