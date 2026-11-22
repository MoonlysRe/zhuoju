import type { CreationBrief, CreationContext } from "@zhuoju/poetry-core";

import type { AllusionCatalogRecord } from "../evidence/allusionTypes.js";

interface RecommendAllusionsInput {
  context: CreationContext;
  brief: CreationBrief;
  currentLine: string;
  catalog: AllusionCatalogRecord[];
  limit?: number;
}

export interface AllusionRecommendation {
  allusion: AllusionCatalogRecord;
  score: number;
  reason: string;
}

function normalize(value: string): string {
  return value.normalize("NFKC").toLocaleLowerCase().trim();
}

const CONTEXT_SYMBOLS = "花月风雨雪山江水云夜秋春酒灯舟客梦柳草鸟雁梅竹松";

function contextText(
  context: CreationContext,
  brief: CreationBrief,
  currentLine: string
): string {
  const selectedDirection = context.directions.find(
    (direction) => direction.status === "selected"
  );
  return normalize(
    [
      context.seed,
      currentLine,
      brief.theme,
      brief.scene,
      brief.emotion,
      brief.audience,
      brief.season,
      brief.notes,
      ...brief.rawInputs,
      ...brief.mustInclude,
      ...context.questions.flatMap((question) => [
        question.prompt,
        question.answer ?? ""
      ]),
      ...(selectedDirection
        ? [
            selectedDirection.title,
            selectedDirection.structure,
            ...selectedDirection.materialDirections
          ]
        : []),
      ...context.skeleton.flatMap((slot) => [
        slot.role,
        slot.purpose,
        slot.materialDirection ?? ""
      ])
    ].join("\n")
  );
}

function scoreAllusion(
  allusion: AllusionCatalogRecord,
  haystack: string
): AllusionRecommendation | null {
  let score = 0;
  const reasons: string[] = [];
  const headword = normalize(allusion.headword);
  if (headword && haystack.includes(headword)) {
    score += 500;
    reasons.push(`词条命中“${allusion.headword}”`);
  }
  for (const alias of allusion.aliases) {
    const normalizedAlias = normalize(alias);
    if (normalizedAlias && haystack.includes(normalizedAlias)) {
      score += 260;
      reasons.push(`别名“${alias}”`);
    }
  }

  const matchedTags: string[] = [];
  for (const value of [
    ...allusion.themes,
    ...allusion.emotions,
    ...allusion.scenes,
    ...(allusion.seasons ?? []),
    ...(allusion.figures ?? [])
  ]) {
    const normalizedValue = normalize(value);
    if (normalizedValue && haystack.includes(normalizedValue)) {
      score += 80;
      matchedTags.push(value);
    }
  }
  if (matchedTags.length > 0) {
    reasons.push(`匹配：${[...new Set(matchedTags)].slice(0, 4).join("、")}`);
  }

  const allusionText = normalize(
    [
      allusion.headword,
      ...allusion.aliases,
      allusion.summary
    ].join("")
  );
  const matchedSymbols = [...CONTEXT_SYMBOLS].filter(
    (symbol) => haystack.includes(symbol) && allusionText.includes(symbol)
  );
  if (matchedSymbols.length > 0) {
    score += matchedSymbols.length * 45;
    reasons.push(`意象：${matchedSymbols.slice(0, 3).join("、")}`);
  }

  if (score < 40) {
    return null;
  }
  return {
    allusion,
    score,
    reason: reasons.join("；")
  };
}

export function recommendAllusions({
  context,
  brief,
  currentLine,
  catalog,
  limit = 5
}: RecommendAllusionsInput): AllusionRecommendation[] {
  if (limit <= 0) {
    return [];
  }
  const excludedIds = new Set(
    context.references.flatMap((reference) =>
      reference.referenceId ? [reference.referenceId] : []
    )
  );
  const haystack = contextText(context, brief, currentLine);
  const ranked = catalog
    .filter(
      (allusion) =>
        allusion.status !== "ai_association" &&
        !excludedIds.has(allusion.id)
    )
    .map((allusion) => scoreAllusion(allusion, haystack))
    .filter((item): item is AllusionRecommendation => item !== null)
    .sort(
      (left, right) =>
        right.score - left.score ||
        left.allusion.id.localeCompare(right.allusion.id)
    );

  const categories = new Set<string>();
  const results: AllusionRecommendation[] = [];
  for (const item of ranked) {
    const category = item.allusion.category ?? item.allusion.id;
    if (categories.has(category)) {
      continue;
    }
    categories.add(category);
    results.push(item);
    if (results.length >= Math.min(5, limit)) {
      break;
    }
  }
  return results;
}
