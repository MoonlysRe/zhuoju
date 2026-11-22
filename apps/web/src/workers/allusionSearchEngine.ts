import type {
  AllusionCatalogRecord,
  AllusionSearchQuery,
  AllusionSearchResultPage
} from "../features/evidence/allusionTypes.js";

function normalize(value: string): string {
  return value.normalize("NFKC").toLocaleLowerCase().trim();
}

function matchScore(value: string | undefined, query: string): number {
  if (!value || !query) {
    return 0;
  }
  const normalized = normalize(value);
  if (normalized === query) {
    return 1_000;
  }
  if (normalized.includes(query)) {
    return 500;
  }
  return 0;
}

function tagScore(values: string[] | undefined, query: string): number {
  if (!values || !query) {
    return 0;
  }
  return values.reduce((score, value) => {
    const normalized = normalize(value);
    if (normalized === query) {
      return score + 120;
    }
    if (normalized.includes(query)) {
      return score + 40;
    }
    return score;
  }, 0);
}

function textScore(values: Array<string | undefined>, query: string): number {
  return values.reduce((score, value) => {
    const normalized = value ? normalize(value) : "";
    if (!normalized) {
      return score;
    }
    if (normalized === query) {
      return score + 300;
    }
    if (normalized.includes(query)) {
      return score + 100;
    }
    return score;
  }, 0);
}

function scoreRecord(record: AllusionCatalogRecord, query: string): number {
  if (!query) {
    return 0;
  }
  return (
    matchScore(record.headword, query) +
    record.aliases.reduce(
      (score, alias) => score + matchScore(alias, query) * 0.8,
      0
    ) +
    tagScore(record.themes, query) +
    tagScore(record.emotions, query) +
    tagScore(record.scenes, query) +
    tagScore(record.seasons, query) +
    tagScore(record.figures, query) +
    tagScore(record.poeticUses, query) +
    textScore(
      [
        record.summary,
        record.literalMeaning,
        record.extendedMeaning,
        record.category
      ],
      query
    )
  );
}

export class AllusionSearchEngine {
  private records: AllusionCatalogRecord[] = [];

  load(records: AllusionCatalogRecord[]): void {
    this.records = [...records];
  }

  search(query: AllusionSearchQuery): AllusionSearchResultPage {
    const normalizedQuery = normalize(query.q);
    const category = query.filters.category
      ? normalize(query.filters.category)
      : "";
    const ranked = this.records
      .filter(
        (record) =>
          !query.filters.status || record.status === query.filters.status
      )
      .filter(
        (record) =>
          !category || normalize(record.category ?? "").includes(category)
      )
      .map((record) => ({
        record,
        score: scoreRecord(record, normalizedQuery)
      }))
      .filter(({ score }) => !normalizedQuery || score > 0)
      .sort(
        (left, right) =>
          right.score - left.score ||
          left.record.id.localeCompare(right.record.id)
      );
    const offset = Math.max(0, Math.trunc(query.offset ?? 0));
    const limit = Math.max(0, Math.trunc(query.limit));
    return {
      results: ranked
        .slice(offset, offset + limit)
        .map(({ record }) => record),
      total: ranked.length
    };
  }
}
