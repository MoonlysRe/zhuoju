import { describe, expect, it } from "vitest";

import { LocalSearchEngine } from "./searchEngine.js";
import type { SearchMaterial } from "./search.types.js";

const materials: SearchMaterial[] = [
  {
    id: "material-1",
    lineText: "空山新雨后",
    title: "山居秋暝",
    author: "王维",
    dynasty: "唐",
    lineLength: 5,
    sourceName: "全唐诗",
    sourceTier: "primary",
    sourceUrl: "https://example.org/tang"
  },
  {
    id: "material-2",
    lineText: "秋色满江天欲暮",
    title: "秋江",
    author: "佚名",
    dynasty: "宋",
    lineLength: 7,
    sourceName: "宋诗钞",
    sourceTier: "secondary",
    sourceUrl: "https://example.org/song"
  },
  {
    id: "material-3",
    lineText: "秋风起兮白云飞",
    title: "秋风辞",
    author: "刘彻",
    dynasty: "汉",
    lineLength: 7,
    sourceName: "AI 方向",
    sourceTier: "ai_association"
  }
];

describe("LocalSearchEngine", () => {
  it("searches body, title, author, and dynasty fields", () => {
    const engine = new LocalSearchEngine();
    engine.load(materials);

    expect(engine.search({ q: "空山", filters: {}, limit: 10 })[0]?.id).toBe("material-1");
    expect(engine.search({ q: "王维", filters: {}, limit: 10 })[0]?.id).toBe("material-1");
    expect(engine.search({ q: "宋诗钞", filters: {}, limit: 10 })[0]?.id).toBe("material-2");
  });

  it("filters by dynasty, author, and five/seven-character lines before limiting", () => {
    const engine = new LocalSearchEngine();
    engine.load(materials);

    expect(
      engine.search({
        q: "秋",
        filters: { lineLength: 7, dynasty: "宋" },
        limit: 10
      })
    ).toEqual([
      expect.objectContaining({
        id: "material-2",
        lineLength: 7
      })
    ]);

    expect(
      engine.search({
        q: "",
        filters: { author: "王维" },
        limit: 10
      })[0]?.id
    ).toBe("material-1");
  });

  it("keeps AI associations typed as AI instead of promoting them to formal evidence", () => {
    const engine = new LocalSearchEngine();
    engine.load(materials);

    const result = engine.search({ q: "秋风", filters: {}, limit: 10 })[0];

    expect(result?.sourceTier).toBe("ai_association");
    expect(result?.fitReason).toBeTruthy();
  });
});
