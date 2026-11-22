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
  },
  {
    id: "material-4",
    lineText: "二月春風似剪刀",
    searchText: "二月春风似剪刀",
    title: "詠柳",
    author: "賀知章",
    dynasty: "唐",
    lineLength: 7,
    sourceName: "全唐诗",
    sourceTier: "secondary"
  }
];

describe("LocalSearchEngine", () => {
  it("returns the filtered total and paginates unique results by offset", () => {
    const engine = new LocalSearchEngine();
    engine.load(
      Array.from({ length: 25 }, (_, index) => ({
        id: `pagination-${String(index).padStart(2, "0")}`,
        lineText: `秋风样例${index}`,
        title: `秋日${index}`,
        author: "测试作者",
        dynasty: "唐",
        lineLength: 5 as const,
        sourceName: "分页测试语料",
        sourceTier: "secondary" as const
      }))
    );

    const firstPage = engine.search({
      q: "秋风",
      filters: {},
      limit: 20,
      offset: 0
    });
    const secondPage = engine.search({
      q: "秋风",
      filters: {},
      limit: 20,
      offset: 20
    });

    expect(firstPage.results).toHaveLength(20);
    expect(firstPage.total).toBe(25);
    expect(secondPage.results).toHaveLength(5);
    expect(secondPage.total).toBe(25);
    expect(
      new Set(
        [...firstPage.results, ...secondPage.results].map((result) => result.id)
      ).size
    ).toBe(25);
  });

  it("searches body, title, author, and dynasty fields", () => {
    const engine = new LocalSearchEngine();
    engine.load(materials);

    expect(
      engine.search({ q: "空山", filters: {}, limit: 10 }).results[0]?.id
    ).toBe("material-1");
    expect(
      engine.search({ q: "王维", filters: {}, limit: 10 }).results[0]?.id
    ).toBe("material-1");
    expect(
      engine.search({ q: "宋诗钞", filters: {}, limit: 10 }).results[0]?.id
    ).toBe("material-2");
  });

  it("filters by dynasty, author, and five/seven-character lines before limiting", () => {
    const engine = new LocalSearchEngine();
    engine.load(materials);

    expect(
      engine.search({
        q: "秋",
        filters: { lineLength: 7, dynasty: "宋" },
        limit: 10
      }).results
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
      }).results[0]?.id
    ).toBe("material-1");
  });

  it("keeps AI associations typed as AI instead of promoting them to formal evidence", () => {
    const engine = new LocalSearchEngine();
    engine.load(materials);

    const result = engine.search({
      q: "秋风",
      filters: {},
      limit: 10
    }).results[0];

    expect(result?.sourceTier).toBe("ai_association");
    expect(result?.fitReason).toBeTruthy();
  });

  it("searches simplified text while displaying the original traditional line", () => {
    const engine = new LocalSearchEngine();
    engine.load(materials);

    const result = engine.search({
      q: "春风",
      filters: {},
      limit: 10
    }).results[0];

    expect(result?.id).toBe("material-4");
    expect(result?.lineText).toBe("二月春風似剪刀");
  });

  it("normalizes a traditional query against simplified search text", () => {
    const engine = new LocalSearchEngine();
    engine.load([
      {
        id: "material-traditional-query",
        lineText: "春風又綠江南岸",
        searchText: "春风又绿江南岸",
        title: "泊船瓜洲",
        author: "王安石",
        dynasty: "宋",
        lineLength: 7,
        sourceName: "宋诗钞",
        sourceTier: "secondary"
      }
    ]);

    const result = engine.search({
      q: "春風又綠江南岸",
      filters: {},
      limit: 10
    }).results[0];

    expect(result?.id).toBe("material-traditional-query");
    expect(result?.lineText).toBe("春風又綠江南岸");
  });

  it("normalizes author filters against searchAuthor without changing displayed authors", () => {
    const engine = new LocalSearchEngine();
    engine.load([
      {
        id: "author-traditional",
        lineText: "空山新雨后",
        title: "山居秋暝",
        author: "王維",
        searchAuthor: "王维",
        dynasty: "唐",
        lineLength: 5,
        sourceName: "全唐诗",
        sourceTier: "primary"
      },
      {
        id: "author-other",
        lineText: "床前明月光",
        title: "静夜思",
        author: "李白",
        dynasty: "唐",
        lineLength: 5,
        sourceName: "全唐诗",
        sourceTier: "primary"
      }
    ]);

    const results = engine.search({
      q: "",
      filters: { author: "王维" },
      limit: 10
    }).results;

    expect(results.map((result) => result.id)).toEqual(["author-traditional"]);
    expect(results[0]?.author).toBe("王維");
  });

  it("derives character conversions by majority vote across the loaded pack", () => {
    const engine = new LocalSearchEngine();
    engine.load([
      {
        id: "noise-mapping",
        lineText: "臺風",
        searchText: "檯风",
        title: "噪声",
        author: "甲",
        dynasty: "唐",
        lineLength: 5,
        sourceName: "测试",
        sourceTier: "secondary"
      },
      {
        id: "majority-one",
        lineText: "臺風",
        searchText: "台风",
        title: "甲篇",
        author: "乙",
        dynasty: "唐",
        lineLength: 5,
        sourceName: "测试",
        sourceTier: "secondary"
      },
      {
        id: "majority-two",
        lineText: "臺風",
        searchText: "台风",
        title: "乙篇",
        author: "丙",
        dynasty: "唐",
        lineLength: 5,
        sourceName: "测试",
        sourceTier: "secondary"
      }
    ]);

    const results = engine.search({
      q: "臺风",
      filters: {},
      limit: 10
    }).results;

    expect(results.map((result) => result.id)).toEqual([
      "majority-one",
      "majority-two"
    ]);
  });

  it("ranks an exact line before a longer partial match", () => {
    const engine = new LocalSearchEngine();
    engine.load([
      {
        id: "z-exact",
        lineText: "空山新雨后",
        title: "山居秋暝",
        author: "王维",
        dynasty: "唐",
        lineLength: 5,
        sourceName: "核心名篇",
        sourceTier: "secondary"
      },
      {
        id: "a-partial",
        lineText: "空山新雨后有人家",
        title: "扩展样例",
        author: "测试",
        dynasty: "宋",
        lineLength: 7,
        sourceName: "扩展语料",
        sourceTier: "secondary"
      }
    ]);

    expect(
      engine.search({ q: "空山新雨后", filters: {}, limit: 10 }).results[0]?.id
    ).toBe("z-exact");
  });
});
