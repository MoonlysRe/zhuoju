import { readFileSync } from "node:fs";

interface PackCatalogFixture {
  kind: string;
  recordCount: number;
}

interface PackManifestFixture {
  version: string;
  catalogs?: PackCatalogFixture[];
}

/**
 * E2E expectations derived from the pack actually shipped in `public/`.
 * Reading the manifest keeps the browser suite from breaking every time the
 * bundled data version or record count changes.
 */
const manifest = JSON.parse(
  readFileSync(
    new URL("../../public/data-packs/latest.json", import.meta.url),
    "utf8"
  )
) as PackManifestFixture;

export const expectedPackVersion = manifest.version;

export const expectedPoetryRecordCount =
  manifest.catalogs?.find((catalog) => catalog.kind === "poetry")?.recordCount ??
  0;

export const expectedAllusionRecordCount =
  manifest.catalogs?.find((catalog) => catalog.kind === "allusions")
    ?.recordCount ?? 0;

export function poetryLoadedMessage(count: number): string {
  return `已加载 ${count.toLocaleString("zh-CN")} 条诗词材料。`;
}
