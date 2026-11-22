import { describe, expect, it } from "vitest";

import {
  buildAllusionSearchQuery,
  buildLibraryPath,
  librarySourceNotice,
  readLibraryNavigation
} from "./libraryNavigation.js";

describe("library navigation", () => {
  it("builds an allusion URL with the current writing query", () => {
    expect(buildLibraryPath("allusions", "花朵 旧梦")).toBe(
      "/library?tab=allusions&q=%E8%8A%B1%E6%9C%B5+%E6%97%A7%E6%A2%A6"
    );
  });

  it("restores the selected tab and query from the URL", () => {
    expect(
      readLibraryNavigation("?tab=allusions&q=%E8%8A%B1%E6%9C%B5")
    ).toEqual({
      tab: "allusions",
      query: "花朵"
    });
    expect(readLibraryNavigation("")).toEqual({
      tab: "poetry",
      query: ""
    });
  });

  it("turns a descriptive writing seed into a useful allusion keyword", () => {
    expect(buildAllusionSearchQuery("花朵（将谢）")).toBe("花");
    expect(buildAllusionSearchQuery("孤灯夜坐")).toBe("灯");
    expect(buildAllusionSearchQuery("旧时月色")).toBe("月");
    expect(buildAllusionSearchQuery("客中闻笛")).toBe("客");
  });

  it("describes an available allusion catalog without claiming it is absent", () => {
    expect(librarySourceNotice(562_479, 360)).toContain("360 条有来源典故");
    expect(librarySourceNotice(562_479, 360)).not.toContain(
      "不包含人工核验典故"
    );
  });
});
