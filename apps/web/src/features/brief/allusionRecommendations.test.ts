import { describe, expect, it } from "vitest";

import type { CreationBrief } from "@zhuoju/poetry-core";

import type { AllusionCatalogRecord } from "../evidence/allusionTypes.js";
import { recommendAllusions } from "./allusionRecommendations.js";
import {
  addAllusionReference,
  createSeedContext
} from "./creationContext.js";

const NOW = "2026-11-22T00:00:00.000Z";

const emptyBrief = (): CreationBrief => ({
  rawInputs: [],
  mustInclude: [],
  forbidden: [],
  notes: ""
});

const butterfly: AllusionCatalogRecord = {
  id: "allusion-zhuangzhou",
  headword: "庄周梦蝶",
  aliases: ["梦蝶", "蝴蝶梦"],
  category: "人物",
  summary: "写梦境与物我难分。",
  literalMeaning: "庄周梦中化为蝴蝶。",
  extendedMeaning: "常见于身世变化与梦境。",
  themes: ["梦", "变化", "自省"],
  emotions: ["惘然"],
  scenes: ["夜"],
  status: "verified",
  sourceName: "庄子 · 齐物论",
  sourceUrl: "https://example.org/zhuangzi",
  sourceTier: "primary",
  creationMethod: "human_verified",
  dataVersion: "test-v1"
};

const butterflySecond: AllusionCatalogRecord = {
  ...butterfly,
  id: "allusion-hudiemeng",
  headword: "蝴蝶梦",
  aliases: ["梦蝶"],
  summary: "另一条同主题典故。"
};

const pine: AllusionCatalogRecord = {
  ...butterfly,
  id: "allusion-pine",
  headword: "岁寒松柏",
  aliases: ["松柏"],
  category: "品格",
  summary: "写岁寒不凋。",
  themes: ["坚守", "岁寒"],
  emotions: ["坚贞"],
  scenes: ["冬"],
  sourceTier: "secondary"
};

const flower: AllusionCatalogRecord = {
  ...butterfly,
  id: "allusion-flower",
  headword: "锦上添花",
  aliases: [],
  category: "时令",
  summary: "在锦上再绣花。比喻好上加好，美上添美。",
  themes: ["时令"],
  emotions: ["含蓄"],
  scenes: ["春日"],
  sourceTier: "secondary"
};

describe("recommendAllusions", () => {
  it("ranks a matching allusion and explains why", () => {
    const results = recommendAllusions({
      context: createSeedContext("庄周梦蝶，醒来仍在客中", NOW),
      brief: emptyBrief(),
      currentLine: "一梦不知身是客",
      catalog: [butterfly, pine],
      limit: 3
    });

    expect(results[0]?.allusion.id).toBe("allusion-zhuangzhou");
    expect(results[0]?.reason).toMatch(/梦/);
    expect(results.map((item) => item.allusion.id)).not.toContain(
      "allusion-pine"
    );
  });

  it("excludes pinned and rejected allusions and keeps category diversity", () => {
    const base = createSeedContext("梦回旧地，物是人非", NOW);
    const pinned = addAllusionReference(
      base,
      butterfly,
      "用户固定",
      NOW
    );
    const rejected = addAllusionReference(
      pinned,
      {
        ...butterflySecond,
        sourceTier: "secondary"
      },
      "用户拒绝",
      NOW
    );
    const withRejected = {
      ...rejected,
      references: rejected.references.map((reference) => ({
        ...reference,
        status: "rejected" as const
      }))
    };

    const results = recommendAllusions({
      context: withRejected,
      brief: {
        ...emptyBrief(),
        theme: "梦与旧地",
        emotion: "惘然"
      },
      currentLine: "梦回旧地",
      catalog: [butterfly, butterflySecond, pine],
      limit: 3
    });

    expect(results.map((item) => item.allusion.id)).not.toContain(
      "allusion-zhuangzhou"
    );
    expect(results.map((item) => item.allusion.id)).not.toContain(
      "allusion-hudiemeng"
    );
    expect(new Set(results.map((item) => item.allusion.category)).size).toBe(
      results.length
    );
  });

  it("returns no filler when only weak matches exist", () => {
    expect(
      recommendAllusions({
        context: createSeedContext("孤灯", NOW),
        brief: emptyBrief(),
        currentLine: "",
        catalog: [pine],
        limit: 3
      })
    ).toEqual([]);
  });

  it("recommends a clearly related flower allusion from the writing seed", () => {
    const results = recommendAllusions({
      context: createSeedContext("花朵", NOW),
      brief: emptyBrief(),
      currentLine: "",
      catalog: [flower, pine],
      limit: 3
    });

    expect(results).toHaveLength(1);
    expect(results[0]?.allusion.id).toBe("allusion-flower");
    expect(results[0]?.reason).toMatch(/花/);
  });
});
