import type { SourceTier } from "@zhuoju/poetry-core";

export interface SearchMaterial {
  id: string;
  lineText: string;
  title: string;
  author: string;
  dynasty: string;
  lineLength: 5 | 7;
  sourceName: string;
  sourceTier: SourceTier;
  sourceUrl?: string | undefined;
}

export interface LocalSearchFilters {
  author?: string | undefined;
  dynasty?: string | undefined;
  lineLength?: 5 | 7 | undefined;
}

export interface LocalSearchQuery {
  q: string;
  filters: LocalSearchFilters;
  limit: number;
}

export interface LocalSearchResult extends SearchMaterial {
  score: number;
  fitReason: string;
}

export type SearchWorkerRequest =
  | {
      type: "LOAD_PACK";
      materials: SearchMaterial[];
    }
  | {
      type: "SEARCH";
      requestId: number;
      query: LocalSearchQuery;
    }
  | {
      type: "CLEAR";
    };

export type SearchWorkerResponse =
  | {
      type: "LOADED";
      count: number;
    }
  | {
      type: "RESULTS";
      requestId: number;
      results: LocalSearchResult[];
    }
  | {
      type: "CLEARED";
    }
  | {
      type: "ERROR";
      message: string;
    };
