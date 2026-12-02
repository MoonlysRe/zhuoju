import { createBlankProject, type LineAlternative } from "@zhuoju/poetry-core";
import { describe, expect, it } from "vitest";
import { adoptAlternative } from "./alternativeAdoption.js";

describe("alternative adoption", () => {
  const project = createBlankProject({ form: "qijue" });
  project.lines[1]!.text = "薄雪初明见履痕";
  const alt: LineAlternative = { id: "trial", origin: "user", lineId: project.lines[1]!.id, lineIndex: 1,
    text: "薄雪微明认旧痕", baseText: "薄雪初明见履痕", createdAt: project.createdAt, updatedAt: project.updatedAt };
  it("keeps the original recoverable and only changes the selected line", () => {
    const result = adoptAlternative(project, alt, 1, false);
    expect(result.lines[1]?.text).toBe(alt.text);
    expect(result.alternatives?.some(item => item.text === alt.baseText)).toBe(true);
    expect(project.lines[1]?.text).toBe(alt.baseText);
  });
  it("preserves a partial AI range and protects locks before adoption", () => {
    const ai = { provider: "deepseek", model: "test", evidenceIds: [],
      promptSnapshot: { schemaVersion: 1 as const, revision: 0, seedHash: "fixture", briefTheme: "" } };
    const part: LineAlternative = { ...alt, text: "薄雪微明见履痕", range: { start: 2, end: 3 }, origin: "ai", ai };
    const result = adoptAlternative(project, part, 1, false);
    expect(result.lines[1]!.text).toBe(part.text);
    expect(result.lines[1]!.spans).toContainEqual(expect.objectContaining({ origin: "ai", start: 2, end: 3 }));
    const locked = { ...project, lines: project.lines.map((l,i) => i === 1 ?
      { ...l, locks: [{start: 2, end: 3, level: "character" as const}] } : l) };
    expect(() => adoptAlternative(locked, part, 1, false)).toThrow(/锁定/);
  });
  it("requires confirmation when original text changed", () => {
    expect(() => adoptAlternative(project, { ...alt, baseText: "" }, 1, false)).toThrow();
  });
});
