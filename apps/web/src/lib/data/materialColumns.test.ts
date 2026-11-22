import { describe, expect, it } from "vitest";

import {
  COLUMNAR_MATERIAL_FORMAT,
  expandColumnarMaterials,
  isColumnarMaterials,
  type ColumnarMaterials
} from "./materialColumns.js";

type TestColumns = {
  key: unknown[];
  ref: unknown[];
  text: unknown[];
  search: unknown[];
  poem: unknown[];
  length: unknown[];
};

type TestPayload = ColumnarMaterials & { columns: TestColumns };

function payload(overrides: Partial<TestPayload> = {}): TestPayload {
  return {
    format: COLUMNAR_MATERIAL_FORMAT,
    version: "2026.11.22",
    count: 2,
    sources: [
      {
        name: "palemoky/chinese-poetry@a905560f",
        url: "https://example.org/tang.json",
        tier: "secondary",
        dataVersion: "2026.11.22"
      }
    ],
    keys: ["poem-uuid"],
    poems: [
      {
        title: "山居秋暝",
        author: "王維",
        dynasty: "唐",
        source: 0
      }
    ],
    columns: {
      key: [0, 0],
      ref: ["0", "1"],
      text: ["空山新雨後", "天氣晚來秋"],
      search: ["空山新雨后", null],
      poem: [0, 0],
      length: [5, 5]
    },
    ...overrides
  };
}

describe("isColumnarMaterials", () => {
  it("recognizes the columnar catalog format", () => {
    expect(isColumnarMaterials(payload())).toBe(true);
  });

  it("ignores record-array payloads", () => {
    expect(isColumnarMaterials({ records: [] })).toBe(false);
    expect(isColumnarMaterials([])).toBe(false);
    expect(isColumnarMaterials(null)).toBe(false);
  });
});

describe("expandColumnarMaterials", () => {
  it("restores material records from interned sources and poems", () => {
    const materials = expandColumnarMaterials(payload());

    expect(materials).toHaveLength(2);
    expect(materials[0]).toEqual({
      id: "poem-uuid:0",
      lineText: "空山新雨後",
      title: "山居秋暝",
      author: "王維",
      dynasty: "唐",
      lineLength: 5,
      sourceName: "palemoky/chinese-poetry@a905560f",
      sourceTier: "secondary",
      searchText: "空山新雨后",
      sourceUrl: "https://example.org/tang.json"
    });
  });

  it("omits the search text when it equals the line text", () => {
    const materials = expandColumnarMaterials(payload());

    expect(materials[1]?.searchText).toBeUndefined();
  });

  it("rejects a column length mismatch", () => {
    const broken = payload();
    broken.columns = { ...broken.columns, text: ["只有一句"] };

    expect(() => expandColumnarMaterials(broken)).toThrow("本地资料格式不正确");
  });

  it("rejects an out-of-range poem index", () => {
    const broken = payload();
    broken.columns = { ...broken.columns, poem: [0, 9] };

    expect(() => expandColumnarMaterials(broken)).toThrow("本地资料格式不正确");
  });

  it("keeps ids verbatim when the poem row has no key", () => {
    const unprefixed = payload();
    unprefixed.poems = [
      { title: "山居秋暝", author: "王維", dynasty: "唐", source: 0 }
    ];
    unprefixed.keys = [];
    unprefixed.columns = {
      ...unprefixed.columns,
      key: [-1, -1],
      ref: ["line-1", "line-2"]
    };

    const materials = expandColumnarMaterials(unprefixed);

    expect(materials.map((material) => material.id)).toEqual([
      "line-1",
      "line-2"
    ]);
  });

  it("rejects an out-of-range source index", () => {
    const broken = payload();
    broken.poems = [{ title: "t", author: "a", dynasty: "唐", source: 3 }];

    expect(() => expandColumnarMaterials(broken)).toThrow("本地资料格式不正确");
  });

  it("rejects an invalid declared count", () => {
    const broken = payload({ count: 5 });

    expect(() => expandColumnarMaterials(broken)).toThrow("本地资料格式不正确");
  });

  it("rejects an unknown source tier instead of upgrading it", () => {
    const broken = payload();
    broken.sources = [
      { name: "n", url: "https://example.org", tier: "authoritative" }
    ];

    expect(() => expandColumnarMaterials(broken)).toThrow("本地资料格式不正确");
  });

  it("rejects a line length that is not five or seven characters", () => {
    const broken = payload();
    broken.columns = { ...broken.columns, length: [5, 6] };

    expect(() => expandColumnarMaterials(broken)).toThrow("本地资料格式不正确");
  });
});
