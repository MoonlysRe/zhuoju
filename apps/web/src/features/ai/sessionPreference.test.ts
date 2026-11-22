import { beforeEach, describe, expect, it } from "vitest";

import {
  ProjectSessionPreferences,
  REJECTED_ROUTES_STORAGE_KEY
} from "./sessionPreference.js";

describe("ProjectSessionPreferences", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("moves rejected directions down only in the current project", () => {
    const store = new ProjectSessionPreferences();
    store.reject("project-1", "safe");

    const ranked = store.rank("project-1", [
      { text: "稳妥方向", tags: ["safe"] },
      { text: "创新方向", tags: ["novel"] }
    ]);
    const untouched = store.rank("project-2", [
      { text: "稳妥方向", tags: ["safe"] },
      { text: "创新方向", tags: ["novel"] }
    ]);

    expect(ranked.map((item) => item.text)).toEqual(["创新方向", "稳妥方向"]);
    expect(untouched.map((item) => item.text)).toEqual(["稳妥方向", "创新方向"]);
  });

  it("persists rejected routes by project across preference instances", () => {
    const store = new ProjectSessionPreferences();
    store.reject("project-a", "safe");

    const reloaded = new ProjectSessionPreferences();

    expect(reloaded.rejectedRoutes("project-a")).toEqual(["safe"]);
    expect(reloaded.rejectedRoutes("project-b")).toEqual([]);
  });

  it("falls back safely when the stored preference JSON is corrupt", () => {
    localStorage.setItem(REJECTED_ROUTES_STORAGE_KEY, "{not-json");

    const store = new ProjectSessionPreferences();

    expect(store.rejectedRoutes("project-a")).toEqual([]);
    expect(() =>
      store.rank("project-a", [{ text: "候选", tags: ["safe"] }])
    ).not.toThrow();
  });

  it("sanitizes malformed route lists before reading stored preferences", () => {
    localStorage.setItem(
      REJECTED_ROUTES_STORAGE_KEY,
      JSON.stringify({
        "project-a": ["safe", "unknown", { route: "novel" }, "safe"],
        "project-b": "safe",
        "project-c": null
      })
    );

    const store = new ProjectSessionPreferences();

    expect(store.rejectedRoutes("project-a")).toEqual(["safe"]);
    expect(store.rejectedRoutes("project-b")).toEqual([]);
    expect(store.rejectedRoutes("project-c")).toEqual([]);
  });
});
