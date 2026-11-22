import type {
  AllusionCatalogRecord,
  AllusionDetail
} from "./allusionTypes.js";

export const verifiedAllusion: AllusionCatalogRecord = {
  id: "allusion-zhuangzhou",
  headword: "庄周梦蝶",
  aliases: ["梦蝶"],
  category: "人物",
  summary: "写梦境、变化与物我难分。",
  themes: ["梦", "变化"],
  emotions: ["惘然"],
  scenes: ["夜"],
  status: "verified",
  creationMethod: "human_verified",
  dataVersion: "test-v1",
  shardId: "allusions-00001"
};

export const verifiedDetail: AllusionDetail = {
  ...verifiedAllusion,
  origin: {
    originalText: "昔者庄周梦为胡蝶，栩栩然胡蝶也。",
    sourceTitle: "齐物论",
    sourceName: "庄子",
    author: "庄周",
    dynasty: "先秦",
    sourceUrl:
      "https://ctext.org/zhuangzi/adjustment-of-controversies/zh",
    sourceTier: "primary",
    sourceHash: "a".repeat(64),
    verifiedAt: "2026-11-22T00:00:00Z",
    dataVersion: "test-v1"
  },
  examples: [
    {
      text: "庄周梦胡蝶，胡蝶为庄周。",
      title: "古风",
      author: "李白",
      dynasty: "唐"
    }
  ],
  relatedIds: [],
  confusableIds: []
};
