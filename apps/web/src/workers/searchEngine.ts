import { Document } from "flexsearch";

import type {
  LocalSearchQuery,
  LocalSearchResultPage,
  SearchMaterial
} from "./search.types.js";

export function normalizeSearchText(value: string): string {
  return value.normalize("NFKC").toLocaleLowerCase();
}

function includesNormalizedQuery(value: string, query: string): boolean {
  return value.includes(query);
}

function applyCharacterMap(
  value: string,
  characterMap: ReadonlyMap<string, string>
): string {
  if (characterMap.size === 0) {
    return value;
  }
  return Array.from(value, (character) => characterMap.get(character) ?? character)
    .join("");
}

function addCharacterVotes(
  source: string,
  converted: string,
  votes: Map<string, Map<string, number>>
): void {
  const sourceCharacters = Array.from(source);
  const convertedCharacters = Array.from(converted);
  if (sourceCharacters.length !== convertedCharacters.length) {
    return;
  }

  for (let index = 0; index < sourceCharacters.length; index += 1) {
    const traditional = sourceCharacters[index];
    const simplified = convertedCharacters[index];
    if (
      traditional === undefined ||
      simplified === undefined ||
      traditional === simplified
    ) {
      continue;
    }

    let choices = votes.get(traditional);
    if (!choices) {
      choices = new Map();
      votes.set(traditional, choices);
    }
    choices.set(simplified, (choices.get(simplified) ?? 0) + 1);
  }
}

function deriveCharacterMap(materials: SearchMaterial[]): Map<string, string> {
  const votes = new Map<string, Map<string, number>>();
  for (const material of materials) {
    if (material.searchText) {
      addCharacterVotes(material.lineText, material.searchText, votes);
    }
    if (material.searchTitle) {
      addCharacterVotes(material.title, material.searchTitle, votes);
    }
    if (material.searchAuthor) {
      addCharacterVotes(material.author, material.searchAuthor, votes);
    }
  }

  const characterMap = new Map<string, string>();
  for (const [traditional, choices] of votes) {
    let selected = "";
    let selectedCount = -1;
    for (const [simplified, count] of choices) {
      if (
        count > selectedCount ||
        (count === selectedCount && simplified.localeCompare(selected) < 0)
      ) {
        selected = simplified;
        selectedCount = count;
      }
    }
    if (selected) {
      characterMap.set(traditional, selected);
    }
  }
  return characterMap;
}

interface SearchIndexDocument {
  [key: string]: string | number;
  id: string;
  lineText: string;
  searchText: string;
  searchTitle: string;
  searchAuthor: string;
  title: string;
  author: string;
  dynasty: string;
  lineLength: number;
  sourceName: string;
}

interface NormalizedSearchFields {
  searchText: string;
  searchTitle: string;
  searchAuthor: string;
  dynasty: string;
  sourceName: string;
}

export class LocalSearchEngine {
  private index: Document<SearchIndexDocument> | null = null;
  private materials = new Map<string, SearchMaterial>();
  private normalizedFields = new Map<string, NormalizedSearchFields>();
  private traditionalToSimplified = new Map<string, string>();

  load(materials: SearchMaterial[]): void {
    this.traditionalToSimplified = deriveCharacterMap(materials);
    this.materials = new Map(materials.map((material) => [material.id, material]));
    this.index = new Document<SearchIndexDocument>({
      document: {
        id: "id",
        index: [
          { field: "searchText", tokenize: "forward" },
          { field: "searchTitle", tokenize: "forward" },
          { field: "searchAuthor", tokenize: "forward" },
          { field: "dynasty", tokenize: "forward" },
          { field: "sourceName", tokenize: "forward" }
        ]
      }
    });

    for (const material of materials) {
      const normalizedFields = {
        searchText: this.normalize(material.searchText ?? material.lineText),
        searchTitle: this.normalize(material.searchTitle ?? material.title),
        searchAuthor: this.normalize(material.searchAuthor ?? material.author),
        dynasty: this.normalize(material.dynasty),
        sourceName: this.normalize(material.sourceName)
      };
      this.normalizedFields.set(material.id, normalizedFields);
      this.index.add({
        id: material.id,
        lineText: material.lineText,
        ...normalizedFields,
        title: material.title,
        author: material.author,
        lineLength: material.lineLength,
      });
    }
  }

  clear(): void {
    this.index = null;
    this.materials.clear();
    this.normalizedFields.clear();
    this.traditionalToSimplified.clear();
  }

  search(query: LocalSearchQuery): LocalSearchResultPage {
    const rawQuery = query.q.trim();
    const normalized = this.normalize(rawQuery);
    const authorFilter = query.filters.author
      ? this.normalize(query.filters.author.trim())
      : "";
    const dynastyFilter = query.filters.dynasty
      ? this.normalize(query.filters.dynasty.trim())
      : "";
    const ids = new Set<string>();

    const index = this.index;
    if (normalized && index) {
      const fieldResults = index.search(normalized, {
        limit: 100
      }) as Array<{ field: string; result: Array<string | { id: string }> }>;
      for (const field of fieldResults) {
        for (const item of field.result) {
          ids.add(typeof item === "string" ? item : item.id);
        }
      }
    }

    const candidates = [...this.materials.values()].filter((material) => {
      const fields = this.normalizedFields.get(material.id);
      if (!fields) {
        return false;
      }
      const matchesQuery =
        !normalized ||
        ids.has(material.id) ||
        includesNormalizedQuery(fields.searchText, normalized) ||
        includesNormalizedQuery(fields.searchTitle, normalized) ||
        includesNormalizedQuery(fields.searchAuthor, normalized) ||
        includesNormalizedQuery(fields.dynasty, normalized) ||
        includesNormalizedQuery(fields.sourceName, normalized);
      if (!matchesQuery) {
        return false;
      }
      if (
        authorFilter &&
        !includesNormalizedQuery(fields.searchAuthor, authorFilter)
      ) {
        return false;
      }
      if (
        dynastyFilter &&
        !includesNormalizedQuery(fields.dynasty, dynastyFilter)
      ) {
        return false;
      }
      if (query.filters.lineLength && material.lineLength !== query.filters.lineLength) {
        return false;
      }
      return true;
    });

    const rankedResults = candidates
      .map((material) => {
        let score = 0;
        let field = "创作贴合";
        const fields = this.normalizedFields.get(material.id) ?? {
          searchText: "",
          searchTitle: "",
          searchAuthor: "",
          dynasty: "",
          sourceName: ""
        };
        if (normalized && fields.searchText === normalized) {
          score += 1_000;
          field = "正文精确";
        } else if (
          normalized &&
          includesNormalizedQuery(fields.searchText, normalized)
        ) {
          score += 100;
          field = "正文";
        }
        if (
          normalized &&
          includesNormalizedQuery(fields.searchTitle, normalized)
        ) {
          score += 60;
          field = field === "正文" ? field : "标题";
        }
        if (
          normalized &&
          includesNormalizedQuery(fields.searchAuthor, normalized)
        ) {
          score += 40;
          field = field === "正文" ? field : "作者";
        }
        if (normalized && includesNormalizedQuery(fields.dynasty, normalized)) {
          score += 20;
          field = field === "正文" ? field : "朝代";
        }
        if (
          normalized &&
          includesNormalizedQuery(fields.sourceName, normalized)
        ) {
          score += 10;
          field = field === "正文" ? field : "来源";
        }

        return {
          ...material,
          score,
          fitReason:
            score > 0
              ? `${field}命中“${rawQuery}”`
              : "符合当前筛选条件，建议结合创作简报复核。"
        };
      })
      .sort((left, right) => right.score - left.score || left.id.localeCompare(right.id));
    const offset = Math.max(0, Math.trunc(query.offset ?? 0));
    const limit = Math.max(0, Math.trunc(query.limit));

    return {
      results: rankedResults.slice(offset, offset + limit),
      total: rankedResults.length
    };
  }

  private normalize(value: string): string {
    return normalizeSearchText(applyCharacterMap(value, this.traditionalToSimplified));
  }
}
