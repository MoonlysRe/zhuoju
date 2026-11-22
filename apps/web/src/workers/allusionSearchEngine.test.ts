import { describe, expect, it } from "vitest";

import type { AllusionCatalogRecord } from "../features/evidence/allusionTypes.js";
import { AllusionSearchEngine } from "./allusionSearchEngine.js";

const records: AllusionCatalogRecord[] = [
  {
    id: "allusion-zhuangzhou",
    headword: "庄周梦蝶",
    aliases: ["梦蝶", "蝴蝶梦", "旧梦"],
    category: "人物",
    summary: "写梦境与物我难分。",
    extendedMeaning: "也可写身世变化。",
    themes: ["梦", "变化"],
    emotions: ["惘然"],
    scenes: ["夜"],
    status: "verified",
    creationMethod: "human_verified",
    dataVersion: "test-v1"
  },
  {
    id: "allusion-olddream",
    headword: "旧梦重寻",
    aliases: ["旧时梦"],
    category: "情思",
    summary: "追忆旧日。",
    themes: ["梦", "追忆"],
    emotions: ["怅惘"],
    scenes: ["夜"],
    status: "verified",
    creationMethod: "human_verified",
    dataVersion: "test-v1"
  },
  {
    id: "allusion-candidate",
    headword: "旧梦待考",
    aliases: ["旧梦"],
    category: "情思",
    summary: "待核实线索。",
    themes: ["梦"],
    emotions: ["惘然"],
    scenes: [],
    status: "candidate",
    creationMethod: "ai_candidate_unverified",
    dataVersion: "test-v1"
  }
];

describe("AllusionSearchEngine", () => {
  it("finds aliases and themes, returns total, and paginates uniquely", () => {
    const engine = new AllusionSearchEngine();
    engine.load(records);

    const first = engine.search({
      q: "旧梦",
      filters: { status: "verified" },
      limit: 1,
      offset: 0
    });
    const second = engine.search({
      q: "旧梦",
      filters: { status: "verified" },
      limit: 1,
      offset: 1
    });

    expect(first.total).toBe(2);
    expect(first.results).toHaveLength(1);
    expect(first.results[0]?.id).not.toBe(second.results[0]?.id);
  });

  it("ranks an exact headword above a summary-only match", () => {
    const engine = new AllusionSearchEngine();
    engine.load(records);

    const page = engine.search({
      q: "庄周梦蝶",
      filters: {},
      limit: 10
    });

    expect(page.results[0]?.id).toBe("allusion-zhuangzhou");
  });

  it("keeps candidate results visible when no verified filter is requested", () => {
    const engine = new AllusionSearchEngine();
    engine.load(records);

    const page = engine.search({
      q: "旧梦",
      filters: {},
      limit: 10
    });

    expect(page.results.map((record) => record.id)).toContain(
      "allusion-candidate"
    );
  });
});
