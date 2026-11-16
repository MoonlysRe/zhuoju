import { describe, expect, it } from "vitest";

import { POETRY_CORE_VERSION } from "../src/index.js";

describe("poetry core", () => {
  it("exposes the initial semantic version", () => {
    expect(POETRY_CORE_VERSION).toBe("1.0.0");
  });
});
