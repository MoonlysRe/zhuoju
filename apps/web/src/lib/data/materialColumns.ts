import type { SourceTier } from "@zhuoju/poetry-core";

import type { SearchMaterial } from "../../workers/search.types.js";

export const COLUMNAR_MATERIAL_FORMAT = "materials-columns-v1";

const SOURCE_TIERS: readonly SourceTier[] = [
  "primary",
  "secondary",
  "web",
  "ai_association"
];

interface ColumnarSource {
  name?: unknown;
  url?: unknown;
  tier?: unknown;
}

interface ColumnarPoem {
  title?: unknown;
  author?: unknown;
  dynasty?: unknown;
  source?: unknown;
}

interface ColumnarColumns {
  key?: unknown;
  ref?: unknown;
  text?: unknown;
  search?: unknown;
  poem?: unknown;
  length?: unknown;
}

export interface ColumnarMaterials {
  format: typeof COLUMNAR_MATERIAL_FORMAT;
  version?: unknown;
  count?: unknown;
  sources?: unknown;
  keys?: unknown;
  poems?: unknown;
  columns?: unknown;
}

function invalid(): Error {
  return new Error("本地资料格式不正确。");
}

function requireString(value: unknown): string {
  if (typeof value !== "string") {
    throw invalid();
  }
  return value;
}

function requireCount(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw invalid();
  }
  return value;
}

function requireTier(value: unknown): SourceTier {
  if (typeof value === "string" && SOURCE_TIERS.includes(value as SourceTier)) {
    return value as SourceTier;
  }
  throw invalid();
}

function requireIndex(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    throw invalid();
  }
  return value;
}

function materialId(prefix: string, reference: unknown): string {
  const suffix = requireString(reference);
  return prefix ? `${prefix}:${suffix}` : suffix;
}

export function isColumnarMaterials(
  payload: unknown
): payload is ColumnarMaterials {
  return (
    Boolean(payload) &&
    typeof payload === "object" &&
    !Array.isArray(payload) &&
    (payload as { format?: unknown }).format === COLUMNAR_MATERIAL_FORMAT
  );
}

export function expandColumnarMaterials(
  payload: ColumnarMaterials
): SearchMaterial[] {
  const columns = payload.columns as ColumnarColumns | undefined;
  const sources = payload.sources;
  const keys = payload.keys;
  const poems = payload.poems;
  if (
    !columns ||
    !Array.isArray(sources) ||
    !Array.isArray(keys) ||
    !Array.isArray(poems) ||
    !Array.isArray(columns.key) ||
    !Array.isArray(columns.ref) ||
    !Array.isArray(columns.text) ||
    !Array.isArray(columns.search) ||
    !Array.isArray(columns.poem) ||
    !Array.isArray(columns.length)
  ) {
    throw invalid();
  }

  const count = columns.ref.length;
  if (
    columns.key.length !== count ||
    columns.text.length !== count ||
    columns.search.length !== count ||
    columns.poem.length !== count ||
    columns.length.length !== count
  ) {
    throw invalid();
  }
  if (payload.count !== undefined && requireCount(payload.count) !== count) {
    throw invalid();
  }

  const materials: SearchMaterial[] = [];
  for (let index = 0; index < count; index += 1) {
    const poemPosition = requireCount(columns.poem[index]);
    if (poemPosition >= poems.length) {
      throw invalid();
    }
    const poem = poems[poemPosition] as ColumnarPoem;
    const sourcePosition = requireCount(poem.source);
    if (sourcePosition >= sources.length) {
      throw invalid();
    }
    const source = sources[sourcePosition] as ColumnarSource;
    const keyPosition = requireIndex(columns.key[index]);
    if (keyPosition < -1 || keyPosition >= keys.length) {
      throw invalid();
    }

    const lineLength = columns.length[index];
    if (lineLength !== 5 && lineLength !== 7) {
      throw invalid();
    }

    const search = columns.search[index];
    const sourceUrl = source.url;
    materials.push({
      id: materialId(
        keyPosition >= 0 ? requireString(keys[keyPosition]) : "",
        columns.ref[index]
      ),
      lineText: requireString(columns.text[index]),
      title: requireString(poem.title),
      author: requireString(poem.author),
      dynasty: requireString(poem.dynasty),
      lineLength,
      sourceName: requireString(source.name),
      sourceTier: requireTier(source.tier),
      ...(typeof search === "string" && search ? { searchText: search } : {}),
      ...(typeof sourceUrl === "string" && sourceUrl ? { sourceUrl } : {})
    });
  }
  return materials;
}
