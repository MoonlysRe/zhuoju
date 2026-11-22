import { expect, test } from "@playwright/test";

import type { SearchMaterial } from "../../src/workers/search.types";
import { LocalSearchEngine } from "../../src/workers/searchEngine";

function fixture(index: number): SearchMaterial {
  const lineLength = index % 2 === 0 ? 5 : 7;
  const suffix = String(index).padStart(5, "0");
  return {
    id: `fixture-${suffix}`,
    lineText:
      lineLength === 5
        ? `秋江明月第${suffix.slice(-1)}`
        : `长风秋江归雁第${suffix.slice(-1)}`,
    title: `性能测试诗 ${suffix}`,
    author: `作者${index % 100}`,
    dynasty: index % 3 === 0 ? "唐" : "宋",
    lineLength,
    sourceName: "固定性能夹具",
    sourceTier: "secondary"
  };
}

test("local search stays below 300ms P95 with 10,000 materials", () => {
  const materials = Array.from({ length: 10_000 }, (_, index) => fixture(index));
  const engine = new LocalSearchEngine();
  engine.load(materials);

  const queries = [
    { q: "秋江", filters: {}, limit: 20 },
    { q: "长风", filters: { lineLength: 7 as const }, limit: 20 },
    { q: "作者42", filters: { dynasty: "唐" }, limit: 20 },
    { q: "明月", filters: { lineLength: 5 as const }, limit: 20 },
    { q: "", filters: { lineLength: 7 as const }, limit: 20 }
  ];

  for (let warmup = 0; warmup < 5; warmup += 1) {
    engine.search(queries[warmup % queries.length]!);
  }

  const durations: number[] = [];
  for (let iteration = 0; iteration < 50; iteration += 1) {
    const query = queries[iteration % queries.length]!;
    const started = performance.now();
    const resultPage = engine.search(query);
    durations.push(performance.now() - started);
    expect(resultPage.results.length).toBeGreaterThan(0);
    expect(resultPage.results.length).toBeLessThanOrEqual(20);
    expect(resultPage.total).toBeGreaterThan(0);
  }

  durations.sort((left, right) => left - right);
  const p95 = durations[Math.ceil(durations.length * 0.95) - 1]!;
  test.info().annotations.push({
    type: "local-search-p95-ms",
    description: p95.toFixed(2)
  });
  console.info(`Local search P95: ${p95.toFixed(2)}ms (10,000 materials, 50 queries)`);
  expect(p95).toBeLessThan(300);
});
