import { describe, expect, it } from "vitest";

import type { CreationBrief } from "@zhuoju/poetry-core";

import { defaultProjectTitle } from "./creationComposerModel.js";

const brief: CreationBrief = {
  rawInputs: ["年华"],
  theme: "年华（时光、青春与年岁流逝之主题，具体指向待澄清）",
  mustInclude: [],
  forbidden: [],
  notes: ""
};

describe("defaultProjectTitle", () => {
  it("keeps a concise creative title instead of the full AI explanation", () => {
    expect(defaultProjectTitle(brief)).toBe("年华");
  });
});
