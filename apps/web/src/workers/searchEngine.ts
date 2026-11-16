import { Document } from "flexsearch";

import type {
  LocalSearchQuery,
  LocalSearchResult,
  SearchMaterial
} from "./search.types.js";

function includesQuery(value: string, query: string): boolean {
  return value.toLocaleLowerCase().includes(query.toLocaleLowerCase());
}

interface SearchIndexDocument {
  [key: string]: string | number;
  id: string;
  lineText: string;
  title: string;
  author: string;
  dynasty: string;
  lineLength: number;
  sourceName: string;
}

export class LocalSearchEngine {
  private index: Document<SearchIndexDocument> | null = null;
  private materials = new Map<string, SearchMaterial>();

  load(materials: SearchMaterial[]): void {
    this.materials = new Map(materials.map((material) => [material.id, material]));
    this.index = new Document<SearchIndexDocument>({
      document: {
        id: "id",
        index: [
          { field: "lineText", tokenize: "forward" },
          { field: "title", tokenize: "forward" },
          { field: "author", tokenize: "forward" },
          { field: "dynasty", tokenize: "forward" },
          { field: "sourceName", tokenize: "forward" }
        ]
      }
    });

    for (const material of materials) {
      this.index.add({
        id: material.id,
        lineText: material.lineText,
        title: material.title,
        author: material.author,
        dynasty: material.dynasty,
        lineLength: material.lineLength,
        sourceName: material.sourceName
      });
    }
  }

  clear(): void {
    this.index = null;
    this.materials.clear();
  }

  search(query: LocalSearchQuery): LocalSearchResult[] {
    const normalized = query.q.trim();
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
      const matchesQuery =
        !normalized ||
        ids.has(material.id) ||
        includesQuery(material.lineText, normalized) ||
        includesQuery(material.title, normalized) ||
        includesQuery(material.author, normalized) ||
        includesQuery(material.dynasty, normalized) ||
        includesQuery(material.sourceName, normalized);
      if (!matchesQuery) {
        return false;
      }
      if (query.filters.author && !includesQuery(material.author, query.filters.author)) {
        return false;
      }
      if (query.filters.dynasty && !includesQuery(material.dynasty, query.filters.dynasty)) {
        return false;
      }
      if (query.filters.lineLength && material.lineLength !== query.filters.lineLength) {
        return false;
      }
      return true;
    });

    return candidates
      .map((material) => {
        let score = 0;
        let field = "创作贴合";
        if (normalized && includesQuery(material.lineText, normalized)) {
          score += 100;
          field = "正文";
        }
        if (normalized && includesQuery(material.title, normalized)) {
          score += 60;
          field = field === "正文" ? field : "标题";
        }
        if (normalized && includesQuery(material.author, normalized)) {
          score += 40;
          field = field === "正文" ? field : "作者";
        }
        if (normalized && includesQuery(material.dynasty, normalized)) {
          score += 20;
          field = field === "正文" ? field : "朝代";
        }
        if (normalized && includesQuery(material.sourceName, normalized)) {
          score += 10;
          field = field === "正文" ? field : "来源";
        }

        return {
          ...material,
          score,
          fitReason:
            score > 0
              ? `${field}命中“${normalized}”`
              : "符合当前筛选条件，建议结合创作简报复核。"
        };
      })
      .sort((left, right) => right.score - left.score || left.id.localeCompare(right.id))
      .slice(0, Math.max(0, query.limit));
  }
}
