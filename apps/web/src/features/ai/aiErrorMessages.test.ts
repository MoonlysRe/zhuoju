import { describe, expect, it } from "vitest";

import { humanizeAiErrorMessage } from "./aiErrorMessages.js";

describe("humanizeAiErrorMessage", () => {
  it("translates an invalid draft layout into actionable Chinese", () => {
    expect(
      humanizeAiErrorMessage("Draft variant has an invalid form layout.")
    ).toContain("三份初稿");
  });

  it("keeps unknown messages intact", () => {
    expect(humanizeAiErrorMessage("新的服务端提示")).toBe("新的服务端提示");
  });
});
