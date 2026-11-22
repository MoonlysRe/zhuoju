import { describe, expect, it } from "vitest";

import { createBlankProject } from "@zhuoju/poetry-core";

import type { SearchMaterial } from "../../workers/search.types.js";
import { addLibraryMaterialToProject } from "./libraryReference.js";

const material: SearchMaterial = {
  id: "line-shanju",
  lineText: "空山新雨后",
  title: "山居秋暝",
  author: "王维",
  dynasty: "唐",
  lineLength: 5,
  sourceName: "维基文库",
  sourceTier: "secondary",
  sourceUrl: "https://zh.wikisource.org/zh-hans/山居秋暝"
};

describe("addLibraryMaterialToProject", () => {
  it("pins a library line into the current creation context", () => {
    const project = createBlankProject({
      id: "project-1",
      title: "秋山",
      now: "2026-11-22T00:00:00.000Z",
      creationContext: {
        schemaVersion: 1,
        stage: "intent",
        seed: "秋山",
        questions: [],
        directions: [],
        skeleton: [],
        references: [],
        revision: 2,
        updatedAt: "2026-11-22T00:00:00.000Z"
      }
    });

    const updated = addLibraryMaterialToProject(
      project,
      material,
      "2026-11-22T00:01:00.000Z"
    );

    expect(updated.creationContext?.revision).toBe(3);
    expect(updated.creationContext?.references[0]).toMatchObject({
      kind: "corpus_line",
      text: "空山新雨后",
      sourceName: "王维 · 《山居秋暝》 · 维基文库",
      sourceTier: "secondary",
      status: "pinned"
    });
  });

  it("does not create a new revision when the same line is already pinned", () => {
    const project = createBlankProject({
      id: "project-2",
      title: "秋山",
      now: "2026-11-22T00:00:00.000Z",
      creationContext: {
        schemaVersion: 1,
        stage: "intent",
        seed: "秋山",
        questions: [],
        directions: [],
        skeleton: [],
        references: [],
        revision: 2,
        updatedAt: "2026-11-22T00:00:00.000Z"
      }
    });
    const once = addLibraryMaterialToProject(
      project,
      material,
      "2026-11-22T00:01:00.000Z"
    );
    const twice = addLibraryMaterialToProject(
      once,
      material,
      "2026-11-22T00:02:00.000Z"
    );

    expect(twice).toBe(once);
  });
});
