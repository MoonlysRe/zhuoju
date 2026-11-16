import { describe, expect, it } from "vitest";

import { ProjectSessionPreferences } from "./sessionPreference.js";

describe("ProjectSessionPreferences", () => {
  it("moves rejected directions down only in the current project", () => {
    const store = new ProjectSessionPreferences();
    store.reject("project-1", "common-imagery");

    const ranked = store.rank("project-1", [
      { text: "常见意象", tags: ["common-imagery"] },
      { text: "较少见方向", tags: ["rare"] }
    ]);
    const untouched = store.rank("project-2", [
      { text: "常见意象", tags: ["common-imagery"] },
      { text: "较少见方向", tags: ["rare"] }
    ]);

    expect(ranked.map((item) => item.text)).toEqual(["较少见方向", "常见意象"]);
    expect(untouched.map((item) => item.text)).toEqual(["常见意象", "较少见方向"]);
  });
});
