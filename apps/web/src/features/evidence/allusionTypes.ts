import type {
  AllusionStatus,
  AllusionUsageExample
} from "@zhuoju/poetry-core";

export interface AllusionCatalogRecord {
  id: string;
  headword: string;
  aliases: string[];
  category?: string;
  summary: string;
  literalMeaning?: string;
  extendedMeaning?: string;
  poeticUses?: string[];
  themes: string[];
  emotions: string[];
  scenes: string[];
  seasons?: string[];
  figures?: string[];
  status: AllusionStatus;
  sourceName?: string;
  sourceUrl?: string;
  sourceTier?: "primary" | "secondary";
  creationMethod: string;
  dataVersion: string;
  shardId?: string;
}

export interface AllusionDetail extends AllusionCatalogRecord {
  origin?: {
    originalText: string;
    sourceTitle?: string;
    sourceName: string;
    author?: string;
    dynasty?: string;
    sourceUrl: string;
    sourceTier: "primary" | "secondary";
    sourceHash: string;
    verifiedAt: string;
    dataVersion: string;
  };
  examples: AllusionUsageExample[];
  relatedIds?: string[];
  confusableIds?: string[];
}

export interface AllusionSearchFilters {
  status?: AllusionStatus;
  category?: string;
}

export interface AllusionSearchQuery {
  q: string;
  filters: AllusionSearchFilters;
  limit: number;
  offset?: number;
}

export interface AllusionSearchResultPage {
  results: AllusionCatalogRecord[];
  total: number;
}

export interface AllusionCatalogPayload {
  records: AllusionCatalogRecord[];
}

export interface AllusionShardPayload {
  records: AllusionDetail[];
}
