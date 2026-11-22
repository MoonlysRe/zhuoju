# Expanded Library and Allusions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver a sharded, versioned poetry and allusion library with legacy-pack compatibility, active allusion search, local context recommendations, and verified offline data.

**Architecture:** Introduce a manifest-first sharded pack protocol, a Cache Storage file layer, and an on-demand loader while retaining the current monolithic pack adapter. Build poetry and allusion catalogs from fixed-source data, surface them through shared library components, then persist pinned/rejected allusion references in `CreationContext`.

**Tech Stack:** React 19, TypeScript, Vite, Vitest, Testing Library, Web Worker, Cache Storage, Dexie/IndexedDB, Python 3, JSON/JSONL, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-22-expanded-library-allusions-design.md`

## Global Constraints

- No total data-pack size limit; shard size is an operational choice only.
- Existing `legacy-single-file` packs and old projects must continue to load.
- A formal allusion must have source-bound origin text and at least one classical usage.
- AI associations cannot become formal evidence.
- Local search and recommendation must work without AI or network once required indexes are installed.
- Queries, poem bodies, prompts, and credentials must not be persisted in server logs.
- Do not commit, push, reset, checkout, clean, or overwrite unrelated dirty-worktree changes.
- Use TDD: add the failing test, run it, implement, run focused tests, then run the phase gate.
- Use real fixtures for behavior tests and label test-only data; never present fixture data as a release corpus.

---

## File Map

### Web data layer

- Create: `apps/web/src/lib/data/packProtocol.ts`
- Create: `apps/web/src/lib/data/packProtocol.test.ts`
- Create: `apps/web/src/lib/data/packFileStorage.ts`
- Create: `apps/web/src/lib/data/packFileStorage.test.ts`
- Create: `apps/web/src/lib/data/shardedPackLoader.ts`
- Create: `apps/web/src/lib/data/shardedPackLoader.test.ts`
- Modify: `apps/web/src/lib/data/dataPackService.ts`
- Modify: `apps/web/src/lib/data/dataPackService.test.ts`
- Modify: `apps/web/src/lib/data/materialPack.ts`
- Modify: `apps/web/src/lib/data/materialPack.test.ts`
- Modify: `apps/web/src/lib/db/database.ts`
- Modify: `apps/web/src/lib/db/migrations.ts`

### Web domain and UI

- Create: `apps/web/src/features/evidence/allusionTypes.ts`
- Create: `apps/web/src/features/evidence/AllusionCard.tsx`
- Create: `apps/web/src/features/evidence/AllusionCard.test.tsx`
- Create: `apps/web/src/features/evidence/AllusionSearchPanel.tsx`
- Create: `apps/web/src/features/evidence/AllusionSearchPanel.test.tsx`
- Create: `apps/web/src/workers/allusionSearchEngine.ts`
- Create: `apps/web/src/workers/allusionSearchEngine.test.ts`
- Create: `apps/web/src/features/brief/allusionRecommendations.ts`
- Create: `apps/web/src/features/brief/allusionRecommendations.test.ts`
- Modify: `apps/web/src/routes/LibraryPage.tsx`
- Modify: `apps/web/src/routes/WorkspacePage.tsx`
- Modify: `apps/web/src/features/brief/creationContext.ts`
- Modify: `apps/web/src/features/brief/creationContext.test.ts`
- Modify: `apps/web/src/features/brief/CreationContextPanel.tsx`
- Modify: `apps/web/src/features/brief/CreationContextPanel.test.tsx`
- Modify: `packages/poetry-core/src/types.ts`
- Modify: `packages/poetry-core/src/schema.ts`
- Modify: `packages/poetry-core/tests/schema.test.ts`

### Data builders

- Create: `scripts/build_sharded_pack.py`
- Create: `scripts/tests/test_build_sharded_pack.py`
- Create: `scripts/build_allusion_index.py`
- Create: `scripts/tests/test_build_allusion_index.py`
- Modify: `scripts/build_local_poetry_library.py`
- Modify: `scripts/tests/test_build_local_poetry_library.py`
- Modify: `scripts/build_offline_pack.py`
- Modify: `scripts/verify_allusions.py`
- Modify: `scripts/tests/test_verify_allusions.py`
- Modify: `scripts/fetch_sources.py`
- Modify: `scripts/build_corpus.py`
- Modify: `data/curated/allusions.schema.json`
- Modify: `data/sources.lock.json`
- Modify: `THIRD_PARTY_NOTICES.md`

### Verification and docs

- Modify: `apps/web/tests/e2e/offline.spec.ts`
- Create: `apps/web/tests/e2e/library-allusions.spec.ts`
- Modify: `apps/web/src/styles/global.css`
- Modify: `docs/data-provenance.md`
- Modify: `docs/known-limitations.md`
- Modify: `docs/execution-status.md`
- Modify: `docs/test-report.md`

---

## Phase A: Protocol, Storage, and Compatibility

### Task 1: Define and Validate the Sharded Pack Protocol

**Files:**
- Create: `apps/web/src/lib/data/packProtocol.ts`
- Create: `apps/web/src/lib/data/packProtocol.test.ts`

**Interfaces:**
- Produces: `PACK_PROTOCOL_VERSION = 2`
- Produces: `type PackFormat = "legacy-single-file" | "sharded-v1"`
- Produces: `interface PackManifestV2`
- Produces: `interface PackCatalog`
- Produces: `interface PackShard`
- Produces: `type AnyPackManifest`
- Produces: `parsePackManifest(value: unknown): AnyPackManifest`
- Produces: `shardedFileEntries(manifest: PackManifestV2): PackFileEntry[]`

- [ ] **Step 1: Write failing manifest tests**

```ts
import { describe, expect, it } from "vitest";

import {
  parsePackManifest,
  shardedFileEntries
} from "./packProtocol.js";

const hash = "a".repeat(64);

it("parses a sharded manifest without requiring materials.json", () => {
  const manifest = parsePackManifest({
    schemaVersion: 2,
    format: "sharded-v1",
    version: "2026.12.1",
    capabilities: {
      poetry: true,
      allusions: true,
      fullOfflineDownload: true
    },
    catalogs: [
      {
        kind: "allusions",
        path: "catalogs/allusions.json",
        size: 100,
        sha256: hash,
        recordCount: 1
      }
    ],
    shards: [
      {
        id: "allusions-core-1",
        kind: "allusions",
        path: "allusions/core-1.json",
        size: 200,
        sha256: hash,
        contentHash: hash,
        coverage: ["core"]
      }
    ]
  });

  expect(manifest.format).toBe("sharded-v1");
  expect(shardedFileEntries(manifest).map((file) => file.path)).toEqual([
    "catalogs/allusions.json",
    "allusions/core-1.json"
  ]);
});

it("rejects duplicate paths and unsafe shard paths", () => {
  expect(() =>
    parsePackManifest({
      schemaVersion: 2,
      format: "sharded-v1",
      version: "v1",
      capabilities: {},
      catalogs: [
        {
          kind: "poetry",
          path: "catalogs/poetry.json",
          size: 1,
          sha256: hash,
          recordCount: 1
        }
      ],
      shards: [
        {
          id: "bad",
          kind: "poetry",
          path: "../outside.json",
          size: 1,
          sha256: hash,
          contentHash: hash,
          coverage: []
        }
      ]
    })
  ).toThrow(/path/);
});

it("keeps accepting a legacy manifest", () => {
  const manifest = parsePackManifest({
    version: "2026.11.21.2",
    files: [{ path: "materials.json", size: 10, sha256: hash }]
  });

  expect(manifest.format).toBe("legacy-single-file");
});
```

- [ ] **Step 2: Run the test and verify RED**

Run: `pnpm --filter @zhuoju/web test -- --run src/lib/data/packProtocol.test.ts`

Expected: FAIL because `packProtocol.ts` does not exist.

- [ ] **Step 3: Implement strict protocol parsing**

Implement discriminated unions for legacy and sharded manifests, relative-path validation, duplicate-path rejection, safe version validation, catalog/shard count validation, and `shardedFileEntries()`.

- [ ] **Step 4: Run the focused test**

Run: `pnpm --filter @zhuoju/web test -- --run src/lib/data/packProtocol.test.ts`

Expected: PASS.

### Task 2: Remove the Total-Size Rejection While Keeping Integrity Checks

**Files:**
- Modify: `apps/web/src/lib/data/dataPackService.ts`
- Modify: `apps/web/src/lib/data/dataPackService.test.ts`
- Modify: `scripts/build_offline_pack.py`
- Modify: `scripts/tests/test_build_sharded_pack.py`

**Interfaces:**
- Consumes: `parsePackManifest` from Task 1.
- Produces: staged downloads may exceed 50MB.
- Produces: `DataPackService.downloadUpdate()` still rejects size mismatch and hash mismatch.

- [ ] **Step 1: Write a failing no-total-limit test**

```ts
it("accepts manifests whose declared total exceeds the retired 50MB limit", async () => {
  const storage = new MemoryPackStorage();
  const fetchImpl = vi.fn(async () => new Response("[]"));
  const service = new DataPackService({
    storage,
    fetchImpl,
    sha256: async () => "a".repeat(64)
  });

  const largeManifest: DataPackManifest = {
    version: "large",
    totalSize: 60 * 1024 * 1024,
    files: [
      {
        path: "materials.json",
        size: 2,
        sha256: "a".repeat(64)
      }
    ]
  };

  await expect(service.checkManifest(largeManifest)).resolves.toBeUndefined();
});
```

- [ ] **Step 2: Verify RED**

Run: `pnpm --filter @zhuoju/web test -- --run src/lib/data/dataPackService.test.ts`

Expected: FAIL because `checkManifest` and `totalSize` are unsupported.

- [ ] **Step 3: Remove `totalBytes > 50 * 1024 * 1024`**

Keep per-file declared-size checks, actual-byte checks, hash verification, safe paths, and duplicate-path rejection. Add `checkManifest()` as a public validation boundary for staged manifests.

- [ ] **Step 4: Remove Python 50MB checks**

Delete `MAX_PACK_BYTES` and both total-size rejections from `scripts/build_offline_pack.py`. Keep manifest hashes and file sizes.

- [ ] **Step 5: Run focused tests**

Run:

```powershell
pnpm --filter @zhuoju/web test -- --run src/lib/data/dataPackService.test.ts
.\.venv\Scripts\python.exe -m pytest scripts/tests/test_build_sharded_pack.py -q
```

Expected: both suites pass.

### Task 3: Add a Generic Immutable Pack File Cache

**Files:**
- Create: `apps/web/src/lib/data/packFileStorage.ts`
- Create: `apps/web/src/lib/data/packFileStorage.test.ts`
- Modify: `apps/web/src/lib/db/database.ts`
- Modify: `apps/web/src/lib/db/migrations.ts`

**Interfaces:**
- Produces: `interface PackFileRecord`
- Produces: `interface PackFileStorage`
- Produces: `createBrowserPackFileStorage(): PackFileStorage`
- `read(version, path): Promise<ArrayBuffer | null>`
- `write(version, path, bytes): Promise<void>`
- `list(version): Promise<PackFileRecord[]>`
- `removeVersion(version): Promise<void>`
- `markAccessed(version, path, at): Promise<void>`

- [ ] **Step 1: Write failing storage tests**

```ts
it("stores and reads one shard without a whole-version install", async () => {
  const storage = createMemoryPackFileStorage();
  const bytes = new TextEncoder().encode("{}").buffer;

  await storage.write("v1", "poetry/tang/1.json", bytes);

  expect(await storage.read("v1", "poetry/tang/1.json")).toEqual(bytes);
  expect(await storage.list("v1")).toEqual([
    expect.objectContaining({
      version: "v1",
      path: "poetry/tang/1.json",
      size: 2
    })
  ]);
});

it("removes only the selected version", async () => {
  const storage = createMemoryPackFileStorage();
  await storage.write("v1", "a.json", new ArrayBuffer(1));
  await storage.write("v2", "a.json", new ArrayBuffer(1));

  await storage.removeVersion("v1");

  expect(await storage.read("v1", "a.json")).toBeNull();
  expect(await storage.read("v2", "a.json")).not.toBeNull();
});
```

- [ ] **Step 2: Verify RED**

Run: `pnpm --filter @zhuoju/web test -- --run src/lib/data/packFileStorage.test.ts`

Expected: FAIL because the storage module does not exist.

- [ ] **Step 3: Implement the cache and metadata store**

Use Cache Storage for bytes with cache name `zhuoju-pack-${version}`. Add Dexie tables:

```ts
packFiles: "key,version,path,lastAccessedAt"
packVersions: "version,installedAt,format,complete"
```

Use a deterministic record key `${version}:${path}`. Reject unsafe versions and paths. Never store full bytes in IndexedDB.

- [ ] **Step 4: Run storage and database migration tests**

Run:

```powershell
pnpm --filter @zhuoju/web test -- --run src/lib/data/packFileStorage.test.ts src/lib/db/projectRepository.test.ts
```

Expected: PASS.

### Task 4: Implement the On-Demand Sharded Loader

**Files:**
- Create: `apps/web/src/lib/data/shardedPackLoader.ts`
- Create: `apps/web/src/lib/data/shardedPackLoader.test.ts`

**Interfaces:**
- Consumes: `PackManifestV2`, `PackFileStorage`, `PackCatalog`, `PackShard`.
- Produces: `class ShardedPackLoader`
- `loadManifest(): Promise<PackManifestV2>`
- `loadCatalog<T>(kind): Promise<T>`
- `loadJsonShard<T>(shardId): Promise<T>`
- `installAll(onProgress?): Promise<void>`
- `resolveMissingShards(): Promise<string[]>`

- [ ] **Step 1: Write the cache-first RED test**

```ts
it("fetches a catalog and requested shard while leaving other shards untouched", async () => {
  const storage = createMemoryPackFileStorage();
  const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith("/latest.json")) {
      return Response.json(manifestFixture);
    }
    if (url.endsWith("/catalogs/allusions.json")) {
      return Response.json({ records: [] });
    }
    if (url.endsWith("/allusions/core-1.json")) {
      return Response.json({ records: [allusionFixture] });
    }
    return new Response("missing", { status: 404 });
  });
  const loader = new ShardedPackLoader({
    manifestUrl: "/data-packs/latest.json",
    storage,
    fetchImpl,
    sha256: async () => hash
  });

  await loader.loadManifest();
  await loader.loadCatalog("allusions");
  await loader.loadJsonShard("allusions-core-1");

  const requestedUrls = fetchImpl.mock.calls.map(([input]) => String(input));
  expect(
    requestedUrls.some((url) => url.endsWith("/poetry/tang/2.json"))
  ).toBe(false);
  expect(await storage.read("2026.12.1", "allusions/core-1.json")).not.toBeNull();
});
```

- [ ] **Step 2: Verify RED**

Run: `pnpm --filter @zhuoju/web test -- --run src/lib/data/shardedPackLoader.test.ts`

Expected: FAIL because the loader does not exist.

- [ ] **Step 3: Implement cache-first loading**

For every file:

1. Validate the expected manifest entry.
2. Return cache bytes when valid.
3. Fetch only when missing.
4. Reject size or SHA mismatch.
5. Write only after complete verification.
6. Deduplicate concurrent loads with an in-flight `Map<string, Promise<...>>`.

- [ ] **Step 4: Add race and corruption tests**

Add tests proving:

- Two simultaneous requests fetch one shard once.
- A hash mismatch is not cached.
- A failed new-version fetch does not alter the active legacy version.

- [ ] **Step 5: Run the focused suite**

Run: `pnpm --filter @zhuoju/web test -- --run src/lib/data/shardedPackLoader.test.ts`

Expected: PASS.

### Task 5: Adapt Existing Material Loading Without Breaking Old Packs

**Files:**
- Modify: `apps/web/src/lib/data/materialPack.ts`
- Modify: `apps/web/src/lib/data/materialPack.test.ts`

**Interfaces:**
- Consumes: `parsePackManifest`.
- Produces: `LoadedMaterialPack.format: "legacy-single-file" | "sharded-v1"`.
- Existing callers continue receiving `{ version, materials, availability }`.

- [ ] **Step 1: Write a failing legacy/sharded dispatch test**

```ts
it("loads a legacy materials.json through the existing adapter", async () => {
  const pack = await loadBundledMaterials({
    fetchImpl: legacyFetchFixture(),
    preferredVersion: "2026.11.21.2"
  });

  expect(pack.format).toBe("legacy-single-file");
  expect(pack.materials[0]?.id).toBe("legacy-line");
});

it("loads a sharded poetry catalog without requesting every shard", async () => {
  const pack = await loadBundledMaterials({
    fetchImpl: shardedFetchFixture(),
    preferredVersion: "2026.12.1"
  });

  expect(pack.format).toBe("sharded-v1");
  expect(pack.materials[0]?.id).toBe("catalog-line");
  expect(String(shardedFetchFixture.mock.calls.at(-1)?.[0])).not.toContain(
    "poetry/tang/2.json"
  );
});
```

- [ ] **Step 2: Verify RED**

Run: `pnpm --filter @zhuoju/web test -- --run src/lib/data/materialPack.test.ts`

Expected: FAIL because legacy packs omit `format` and sharded manifests are not recognized.

- [ ] **Step 3: Implement a format adapter**

Keep `parseMaterialPayload()` for validation. Add `loadLegacyMaterials()` and `loadShardedPoetryCatalog()`. The first implementation may map catalog records into `SearchMaterial`; later tasks add shard hydration.

- [ ] **Step 4: Run compatibility tests**

Run: `pnpm --filter @zhuoju/web test -- --run src/lib/data/materialPack.test.ts src/lib/data/dataPackService.test.ts`

Expected: PASS.

### Task 6: Build and Verify a Sharded Pack

**Files:**
- Create: `scripts/build_sharded_pack.py`
- Create: `scripts/tests/test_build_sharded_pack.py`
- Modify: `scripts/build_offline_pack.py`

**Interfaces:**
- Consumes: `materials.json` and optional allusion JSONL.
- Produces: manifest, catalogs, poetry shards, allusion shards, hashes and statistics.

- [ ] **Step 1: Write failing builder tests**

```python
def test_builds_manifest_catalogs_and_content_addressed_shards(tmp_path):
    materials = tmp_path / "materials.json"
    allusions = tmp_path / "allusions.jsonl"
    output = tmp_path / "pack"

    materials.write_text(json.dumps([POEM_FIXTURE]), encoding="utf-8")
    allusions.write_text(json.dumps(ALLUSION_FIXTURE) + "\n", encoding="utf-8")

    manifest = build_sharded_pack(
        materials_path=materials,
        allusions_path=allusions,
        output_dir=output,
        version="fixture-1",
        poetry_shard_size=1,
    )

    assert manifest["format"] == "sharded-v1"
    assert manifest["catalogs"][0]["recordCount"] == 1
    assert manifest["shards"][0]["sha256"] == sha256_file(
        output / manifest["shards"][0]["path"]
    )
```

```python
def test_rejects_formal_allusion_without_usage_example(tmp_path):
    with pytest.raises(ValueError, match="usage"):
        build_sharded_pack(..., allusions=[INVALID_ALLUSION], ...)
```

- [ ] **Step 2: Verify RED**

Run: `.\.venv\Scripts\python.exe -m pytest scripts/tests/test_build_sharded_pack.py -q`

Expected: FAIL because the builder does not exist.

- [ ] **Step 3: Implement deterministic packing**

Sort records by stable IDs, split poetry into configurable work or line shards, emit compact poetry/allusion catalogs, compute SHA-256 for every output file, and write a manifest with counts and coverage. Never embed current timestamps inside content-addressed shard bytes.

- [ ] **Step 4: Add a full unpack/verify test**

The verifier must reject:

- duplicate paths
- missing catalog dependencies
- unsafe paths
- malformed JSON
- size mismatch
- hash mismatch
- a formal allusion without an origin or usage example

- [ ] **Step 5: Run focused tests**

Run:

```powershell
.\.venv\Scripts\python.exe -m pytest scripts/tests/test_build_sharded_pack.py -q
.\.venv\Scripts\python.exe scripts/build_offline_pack.py --check --manifest data/generated/manifest.json --input data/generated/pack
```

Expected: PASS for the generated fixture or real pack.

---

## Phase B: Corpus and Allusion Domain

### Task 7: Expand the Licensed Poetry Source

**Files:**
- Modify: `scripts/fetch_sources.py`
- Modify: `scripts/build_corpus.py`
- Modify: `scripts/build_local_poetry_library.py`
- Modify: `scripts/tests/test_build_local_poetry_library.py`
- Modify: `data/sources.lock.json`
- Modify: `THIRD_PARTY_NOTICES.md`

**Interfaces:**
- Consumes: `Werneror/Poetry` commit `4cfe49c06858e00d15f84d192fe5294295f79689`, MIT.
- Produces: normalized pre-Qin-through-Qing work records with source/version metadata.

- [ ] **Step 1: Write a failing dynasty-filter test**

```python
def test_keeps_pre_qin_through_qing_and_removes_modern_periods(tmp_path):
    rows = [
        {"title": "鹿鸣", "dynasty": "先秦", "author": "佚名", "content": "..."},
        {"title": "饮酒", "dynasty": "魏晋", "author": "陶渊明", "content": "..."},
        {"title": "别诗", "dynasty": "元", "author": "作者", "content": "..."},
        {"title": "现代作品", "dynasty": "现代", "author": "现代作者", "content": "..."},
        {"title": "当代作品", "dynasty": "当代", "author": "当代作者", "content": "..."},
    ]

    result = normalize_poetry_rows(rows)

    assert [row["title"] for row in result] == ["鹿鸣", "饮酒", "别诗"]
```

- [ ] **Step 2: Verify RED**

Run: `.\.venv\Scripts\python.exe -m pytest scripts/tests/test_build_local_poetry_library.py -q`

Expected: FAIL because pre-Qin/Wei-Jin/Yuan normalization is incomplete.

- [ ] **Step 3: Implement fixed-source ingestion**

Verify the source lock, archive hash, MIT license, fixed commit, and allowed dynasty set. Normalize CSV rows into stable work IDs and line records. Preserve original text and add separate simplified search fields.

- [ ] **Step 4: Add deduplication and coverage tests**

Test exact duplicate removal, distinct title/author variants, modern-record filtering, and counts for each dynasty family. Do not collapse genuinely different poems that happen to share a line.

- [ ] **Step 5: Run the data tests**

Run:

```powershell
.\.venv\Scripts\python.exe -m pytest scripts/tests/test_build_corpus.py scripts/tests/test_build_local_poetry_library.py -q
```

Expected: PASS.

### Task 8: Extend the Core Allusion Model and Reference Schema

**Files:**
- Modify: `packages/poetry-core/src/types.ts`
- Modify: `packages/poetry-core/src/schema.ts`
- Modify: `packages/poetry-core/tests/schema.test.ts`

**Interfaces:**
- Produces: `AllusionStatus = "verified" | "candidate" | "ai_association"`
- Produces: `AllusionOrigin`
- Produces: `AllusionUsageExample`
- Produces: `AllusionRecord`
- Extends: `CreationReference.kind` with `"verified_allusion"`
- Extends optional properties: `referenceId`, `excerpt`, `dataVersion`, `matchReason`

- [ ] **Step 1: Write failing schema tests**

```ts
it("accepts a verified allusion reference with source-bound metadata", () => {
  const reference = {
    id: "reference-allusion-1",
    kind: "verified_allusion",
    referenceId: "allusion-1",
    text: "庄周梦蝶",
    excerpt: "物我难分，常写梦境与身世之感。",
    sourceName: "庄子·齐物论",
    sourceUrl: "https://ctext.org/zhuangzi/adjustment-of-controversies/zh",
    sourceTier: "primary",
    status: "pinned",
    dataVersion: "2026.12.1",
    matchReason: "匹配方向：梦、自照"
  };

  expect(() => CreationReferenceSchema.parse(reference)).not.toThrow();
});

it("rejects a verified allusion using the AI tier", () => {
  expect(() =>
    CreationReferenceSchema.parse({
      ...verifiedReferenceFixture,
      sourceTier: "ai_association"
    })
  ).toThrow();
});
```

- [ ] **Step 2: Verify RED**

Run: `pnpm --filter @zhuoju/poetry-core test -- --run tests/schema.test.ts`

Expected: FAIL because `verified_allusion` and the optional fields are unsupported.

- [ ] **Step 3: Implement non-breaking optional fields**

Keep schema version 1 and make the new reference fields optional. Add validation proving verified allusions cannot use `ai_association`, and AI associations cannot claim `verified` status.

- [ ] **Step 4: Run core tests**

Run: `pnpm --filter @zhuoju/poetry-core test -- --run tests/schema.test.ts`

Expected: PASS.

### Task 9: Build the Formal Allusion Schema and Recommendation Index

**Files:**
- Modify: `data/curated/allusions.schema.json`
- Modify: `scripts/verify_allusions.py`
- Modify: `scripts/tests/test_verify_allusions.py`
- Create: `scripts/build_allusion_index.py`
- Create: `scripts/tests/test_build_allusion_index.py`

**Interfaces:**
- Produces: verified/candidate/allusion JSONL validation.
- Produces: `allusions/catalog.json` with recommendation-safe fields.
- Produces: `allusions/{shard}.json` with full records.

- [ ] **Step 1: Write failing validator tests**

```python
def test_verified_allusion_requires_origin_and_usage_example():
    record = valid_allusion_fixture()
    record["examples"] = []
    errors = validate_allusion(record)
    assert any("usage" in error for error in errors)


def test_ai_association_cannot_claim_verified():
    record = valid_allusion_fixture()
    record["status"] = "ai_association"
    record["creationMethod"] = "ai_generated"
    errors = validate_allusion(record)
    assert any("AI" in error for error in errors)
```

- [ ] **Step 2: Verify RED**

Run: `.\.venv\Scripts\python.exe -m pytest scripts/tests/test_verify_allusions.py -q`

Expected: FAIL because the current validator only checks the old evidence fields.

- [ ] **Step 3: Implement the structured schema**

Require term, aliases, meanings, themes, emotions, scenes, origin, source URL, source hash, verified date, data version, and at least one usage example for `verified`. Candidate records may omit usage but cannot claim `verified`.

- [ ] **Step 4: Implement catalog/index generation**

Sort by stable ID. Emit catalog fields needed by search and recommendation: ID, headword, aliases, summary, meanings, themes, emotions, scenes, seasons, status, source tier and shard ID. Keep full origin/examples in detail shards.

- [ ] **Step 5: Run focused data tests**

Run:

```powershell
.\.venv\Scripts\python.exe -m pytest scripts/tests/test_verify_allusions.py scripts/tests/test_build_allusion_index.py -q
```

Expected: PASS.

### Task 10: Prepare the First Verified Allusion Dataset

**Files:**
- Modify: `data/curated/allusions.jsonl`
- Modify: `data/sources.lock.json`
- Modify: `THIRD_PARTY_NOTICES.md`

**Interfaces:**
- Consumes: the schema and validator from Task 9.
- Produces: formal records with stable IDs, origins, and classical usage.

- [ ] **Step 1: Add a strict release test**

```python
def test_release_requires_at_least_300_verified_allusions(tmp_path):
    path = tmp_path / "allusions.jsonl"
    path.write_text(
        "\n".join(json.dumps(valid_allusion_fixture(index=i)) for i in range(299)),
        encoding="utf-8",
    )

    assert run_strict_verifier(path) != 0
```

- [ ] **Step 2: Import records through the reviewed pipeline**

For each formal record:

1. Bind a public-domain or licensed original source.
2. Bind at least one exact classical usage example.
3. Store the source URL and source hash.
4. Record provenance and verification date.
5. Reject records that only cite an AI answer.

- [ ] **Step 3: Run strict validation**

Run: `.\.venv\Scripts\python.exe scripts/verify_allusions.py --strict`

Expected: PASS only when at least 300 validated records exist. If source review is incomplete, this task remains incomplete and is reported as a data blocker; fixture records must not be copied into the release file.

- [ ] **Step 4: Generate and verify the allusion shards**

Run:

```powershell
.\.venv\Scripts\python.exe scripts/build_allusion_index.py --input data/curated/allusions.jsonl --output data/generated/allusions
.\.venv\Scripts\python.exe scripts/verify_allusions.py --strict
```

Expected: PASS with count, coverage and source statistics printed.

---

## Phase C: Active Search and Context Recommendations

### Task 11: Implement the Allusion Search Engine

**Files:**
- Create: `apps/web/src/features/evidence/allusionTypes.ts`
- Create: `apps/web/src/workers/allusionSearchEngine.ts`
- Create: `apps/web/src/workers/allusionSearchEngine.test.ts`

**Interfaces:**
- Consumes catalog records from Task 9.
- Produces: `AllusionSearchQuery { q, filters, limit, offset }`
- Produces: `AllusionSearchResultPage { results, total }`
- Produces: `class AllusionSearchEngine { load(records); search(query) }`

- [ ] **Step 1: Write the failing search test**

```ts
it("finds aliases and themes, returns total, and paginates uniquely", () => {
  const engine = new AllusionSearchEngine();
  engine.load([...allusionCatalogFixture]);

  const first = engine.search({
    q: "旧梦",
    filters: { status: "verified" },
    limit: 1,
    offset: 0
  });
  const second = engine.search({
    q: "旧梦",
    filters: { status: "verified" },
    limit: 1,
    offset: 1
  });

  expect(first.total).toBe(2);
  expect(first.results).toHaveLength(1);
  expect(first.results[0]?.id).not.toBe(second.results[0]?.id);
});
```

- [ ] **Step 2: Verify RED**

Run: `pnpm --filter @zhuoju/web test -- --run src/workers/allusionSearchEngine.test.ts`

Expected: FAIL because the engine does not exist.

- [ ] **Step 3: Implement deterministic scoring**

Score exact headword, alias, theme, emotion, scene, meaning and example matches. Return the total before slicing. Normalize case and full-width characters. Preserve source status.

- [ ] **Step 4: Run the focused test**

Run: `pnpm --filter @zhuoju/web test -- --run src/workers/allusionSearchEngine.test.ts`

Expected: PASS.

### Task 12: Add Allusion Search to the Library and Workspace

**Files:**
- Create: `apps/web/src/features/evidence/AllusionCard.tsx`
- Create: `apps/web/src/features/evidence/AllusionCard.test.tsx`
- Create: `apps/web/src/features/evidence/AllusionSearchPanel.tsx`
- Create: `apps/web/src/features/evidence/AllusionSearchPanel.test.tsx`
- Modify: `apps/web/src/routes/LibraryPage.tsx`
- Modify: `apps/web/src/routes/WorkspacePage.tsx`
- Modify: `apps/web/src/styles/global.css`

**Interfaces:**
- Consumes: `AllusionSearchEngine`.
- Produces: library tabs `诗词` and `典故`.
- Produces: workspace shortcut that opens allusion search with current seed/current line.
- Produces callbacks `onAddAllusion(allusionId)` and `onFindAllusions(query)`.

- [ ] **Step 1: Write failing component tests**

```tsx
it("shows verified source status and loads details only on demand", async () => {
  const user = userEvent.setup();
  render(
    <AllusionSearchPanel
      records={[verifiedAllusionCatalogFixture]}
      loadDetails={async () => verifiedAllusionDetailFixture}
    />
  );

  await user.type(screen.getByLabelText("检索典故"), "庄周梦蝶");
  expect(await screen.findByText("有原典")).toBeTruthy();
  expect(screen.queryByText("庄周梦蝶的古典用例")).not.toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "展开详情" }));
  expect(await screen.findByText("庄周梦蝶的古典用例")).toBeTruthy();
});
```

```tsx
it("labels candidate allusions as unverified", () => {
  render(<AllusionCard allusion={candidateAllusionFixture} />);
  expect(screen.getByText("待核实")).toBeTruthy();
  expect(screen.queryByText("有原典")).not.toBeInTheDocument();
});
```

- [ ] **Step 2: Verify RED**

Run: `pnpm --filter @zhuoju/web test -- --run src/features/evidence/AllusionCard.test.tsx src/features/evidence/AllusionSearchPanel.test.tsx`

Expected: FAIL because the components do not exist.

- [ ] **Step 3: Implement the shared components**

Display headword, summary, source tier, match reason and available actions. Implement explicit loading, empty, unavailable, and candidate states. Do not render formal source information for AI associations.

- [ ] **Step 4: Add library tabs and workspace shortcut**

Add accessible tab buttons using `aria-pressed` or `role="tablist"`. Pass the current seed or selected line into the workspace shortcut. Do not auto-scroll or replace the poem.

- [ ] **Step 5: Run focused UI tests**

Run:

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/evidence/AllusionCard.test.tsx src/features/evidence/AllusionSearchPanel.test.tsx src/routes/WorkspacePage.test.tsx
```

Expected: PASS.

### Task 13: Persist Allusion References

**Files:**
- Modify: `apps/web/src/features/brief/creationContext.ts`
- Modify: `apps/web/src/features/brief/creationContext.test.ts`
- Modify: `apps/web/src/routes/LibraryPage.tsx`
- Modify: `apps/web/src/routes/WorkspacePage.tsx`

**Interfaces:**
- Produces: `addAllusionReference(context, allusion, reason, now)`
- Produces: `setAllusionReferenceStatus(context, referenceId, status, now)`
- Produces: `removeAllusionReference(context, referenceId, now)`
- Produces: idempotent add/pin/reject behavior.

- [ ] **Step 1: Write failing context mutation tests**

```ts
it("adds one verified allusion reference and preserves its source metadata", () => {
  const context = createSeedContext("孤灯", NOW);
  const once = addAllusionReference(
    context,
    allusionCatalogFixture,
    "匹配方向：等待、夜",
    NOW
  );
  const twice = addAllusionReference(
    once,
    allusionCatalogFixture,
    "匹配方向：等待、夜",
    NOW
  );

  expect(once.references).toMatchObject([
    {
      kind: "verified_allusion",
      referenceId: "allusion-zhuangzhou-mengdie",
      sourceTier: "primary",
      status: "pinned"
    }
  ]);
  expect(twice).toBe(once);
});

it("records rejection and removes it from later recommendation candidates", () => {
  const context = addAllusionReference(
    createSeedContext("孤灯", NOW),
    allusionCatalogFixture,
    "匹配方向：等待",
    NOW
  );
  const rejected = setAllusionReferenceStatus(
    context,
    context.references[0]!.id,
    "rejected",
    NOW
  );

  expect(rejected.references[0]?.status).toBe("rejected");
});

it("removes an allusion reference and bumps revision once", () => {
  const context = addAllusionReference(
    createSeedContext("孤灯", NOW),
    allusionCatalogFixture,
    "匹配方向：等待",
    NOW
  );
  const referenceId = context.references[0]!.id;
  const removed = removeAllusionReference(context, referenceId, NOW);
  const twice = removeAllusionReference(removed, referenceId, NOW);

  expect(removed.references).toHaveLength(0);
  expect(removed.revision).toBe(context.revision + 1);
  expect(twice).toBe(removed);
});
```

- [ ] **Step 2: Verify RED**

Run: `pnpm --filter @zhuoju/web test -- --run src/features/brief/creationContext.test.ts`

Expected: FAIL because the allusion mutation functions do not exist.

- [ ] **Step 3: Implement idempotent mutations**

Deduplicate by `referenceId`, preserve display snapshot/data version, and bump revision only on actual change.

- [ ] **Step 4: Wire add/pin/reject actions**

Library actions save the current project reference through the repository. Workspace actions update context and persist through the existing save queue. Show a visible failure when persistence fails.

- [ ] **Step 5: Run context and project-schema tests**

Run:

```powershell
pnpm --filter @zhuoju/poetry-core test -- --run tests/schema.test.ts
pnpm --filter @zhuoju/web test -- --run src/features/brief/creationContext.test.ts src/routes/WorkspacePage.test.tsx
```

Expected: PASS.

### Task 14: Implement Local Context Recommendations

**Files:**
- Create: `apps/web/src/features/brief/allusionRecommendations.ts`
- Create: `apps/web/src/features/brief/allusionRecommendations.test.ts`
- Modify: `apps/web/src/features/brief/CreationContextPanel.tsx`
- Modify: `apps/web/src/features/brief/CreationContextPanel.test.tsx`

**Interfaces:**
- Produces: `recommendAllusions(input): AllusionRecommendation[]`
- Input: `context`, `brief`, `currentLine`, `catalog`, `limit`.
- Output: 0–5 recommendations with `allusion`, `score`, `reason`.

- [ ] **Step 1: Write failing deterministic recommendation tests**

```ts
it("ranks a matching allusion above a generic one and explains the match", () => {
  const results = recommendAllusions({
    context: createSeedContext("庄周梦蝶，醒来仍在客中", NOW),
    brief: emptyBrief(),
    currentLine: "一梦不知身是客",
    catalog: [zhuangzhouFixture, pineFixture],
    limit: 3
  });

  expect(results[0]?.allusion.id).toBe("allusion-zhuangzhou-mengdie");
  expect(results[0]?.reason).toMatch(/梦/);
  expect(results.map((item) => item.allusion.id)).not.toContain(
    "allusion-generic-rain"
  );
});

it("excludes rejected allusions and avoids duplicate categories", () => {
  const results = recommendAllusions({
    context: contextWithRejectedAllusion(),
    brief: emptyBrief(),
    currentLine: "梦回旧地",
    catalog: [zhuangzhouFixture, butterflyFixture, pineFixture],
    limit: 3
  });

  expect(results.map((item) => item.allusion.id)).not.toContain(
    "allusion-zhuangzhou-mengdie"
  );
  expect(new Set(results.map((item) => item.allusion.category)).size).toBe(
    results.length
  );
});
```

- [ ] **Step 2: Verify RED**

Run: `pnpm --filter @zhuoju/web test -- --run src/features/brief/allusionRecommendations.test.ts`

Expected: FAIL because the recommendation function does not exist.

- [ ] **Step 3: Implement the local scorer**

Normalize all terms. Score headword exactness, aliases, brief fields, selected direction, current line overlap, themes, emotions and scenes. Exclude rejected references and deduplicate IDs. Apply a relevance threshold, category diversity, and maximum limit.

- [ ] **Step 4: Add the panel UI**

Render up to five recommendations with headword, excerpt, source status, reason, “固定”, “拒绝”, “详情”, and “查看更多”. Add no-result copy and a visible stale/updating state.

- [ ] **Step 5: Run focused tests**

Run:

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/brief/allusionRecommendations.test.ts src/features/brief/CreationContextPanel.test.tsx
```

Expected: PASS.

### Task 15: Wire Recommendation Refresh into the Workspace

**Files:**
- Modify: `apps/web/src/routes/WorkspacePage.tsx`
- Modify: `apps/web/src/routes/WorkspacePage.test.tsx`

**Interfaces:**
- Consumes: `recommendAllusions`.
- Produces: debounced local recalculation keyed by context revision, current line and data version.

- [ ] **Step 1: Write a failing race test**

```tsx
it("does not replace recommendations from a newer context with a stale result", async () => {
  const { rerender } = render(<WorkspaceFixture initialSeed="孤灯" />);

  rerender(<WorkspaceFixture initialSeed="孤灯夜归" />);
  resolveOlderRecommendation();

  expect(await screen.findByText("匹配：夜归")).toBeTruthy();
  expect(screen.queryByText("匹配：等待")).not.toBeInTheDocument();
});
```

- [ ] **Step 2: Verify RED**

Run: `pnpm --filter @zhuoju/web test -- --run src/routes/WorkspacePage.test.tsx`

Expected: FAIL because the workspace does not render recommendations.

- [ ] **Step 3: Implement debounce and cancellation**

Recalculate after current input settles. Use a request token derived from `bodyRevision`, `context.revision`, current line index/text and `dataVersion`. Ignore stale completions.

- [ ] **Step 4: Persist actions through the save queue**

Pin and reject actions must use the same project save flow as other context changes. A storage failure keeps the UI visible and reports failure.

- [ ] **Step 5: Run workspace tests**

Run: `pnpm --filter @zhuoju/web test -- --run src/routes/WorkspacePage.test.tsx`

Expected: PASS.

---

## Phase D: Installation, Recovery, and Acceptance

### Task 16: Update Settings for Sharded Installation and Storage Usage

**Files:**
- Modify: `apps/web/src/lib/data/dataPackService.ts`
- Modify: `apps/web/src/features/settings/DataUpdatePanel.tsx`
- Modify: `apps/web/src/lib/data/dataPackService.test.ts`
- Modify: `apps/web/src/features/settings/DataUpdatePanel.test.tsx`

**Interfaces:**
- Produces: staged version installation, complete offline option, used bytes, and referenced-version protection.

- [ ] **Step 1: Write failing settings tests**

```tsx
it("shows that a sharded pack can be downloaded in full without a 50MB cap", async () => {
  renderWithManifest(shardedManifestWithLargeTotal);

  expect(await screen.findByText(/无总容量上限/)).toBeTruthy();
  expect(screen.getByText(/预计占用 60 MB/)).toBeTruthy();
  expect(screen.queryByText(/超过 50MB/)).not.toBeInTheDocument();
});

it("prevents deleting a version referenced by a project", async () => {
  renderWithReferencedVersion("2026.12.1");
  expect(
    await screen.findByText(/仍被草稿引用，暂不能清理/)
  ).toBeTruthy();
});
```

- [ ] **Step 2: Verify RED**

Run: `pnpm --filter @zhuoju/web test -- --run src/features/settings/DataUpdatePanel.test.tsx`

Expected: FAIL because sharded usage and reference protection are not implemented.

- [ ] **Step 3: Implement staged installation and cleanup**

Download files independently, report progress, validate each hash, and write the version-complete marker only after all required files and catalogs are valid. Query project repositories before removing an old version.

- [ ] **Step 4: Run focused tests**

Run: `pnpm --filter @zhuoju/web test -- --run src/features/settings/DataUpdatePanel.test.tsx src/lib/data/dataPackService.test.ts`

Expected: PASS.

### Task 17: Add End-to-End Active Search and Recommendation Flow

**Files:**
- Create: `apps/web/tests/e2e/library-allusions.spec.ts`
- Modify: `apps/web/tests/e2e/offline.spec.ts`

**Interfaces:**
- Consumes the complete UI and data loaders.
- Produces acceptance evidence for online, installed, offline and failed-shard states.

- [ ] **Step 1: Write the failing E2E**

```ts
test("searches an allusion, adds it to context, and restores it", async ({
  page
}) => {
  await page.goto("/library");
  await page.getByRole("button", { name: "典故" }).click();
  await page.getByLabel("检索典故").fill("庄周梦蝶");
  await page.getByText("有原典").waitFor();
  await page.getByRole("button", { name: "加入参考资料" }).click();

  await page.goto(`/workspace/${projectId}`);
  await page.getByText("庄周梦蝶").waitFor();
  await page.reload();
  await page.getByText("庄周梦蝶").waitFor();
});
```

```ts
test("keeps cached allusion search usable after going offline", async ({
  page,
  context
}) => {
  await installFixturePack(page);
  await page.goto("/library");
  await context.setOffline(true);
  await page.getByRole("button", { name: "典故" }).click();
  await page.getByLabel("检索典故").fill("庄周梦蝶");
  await page.getByText("有原典").waitFor();
});
```

- [ ] **Step 2: Verify RED**

Run: `pnpm exec playwright test apps/web/tests/e2e/library-allusions.spec.ts`

Expected: FAIL because the flow is not wired.

- [ ] **Step 3: Complete wiring and recovery**

Ensure failed detail loading leaves search results usable, pinned references survive reload, and offline mode distinguishes cached data from unavailable data.

- [ ] **Step 4: Run E2E**

Run: `pnpm exec playwright test apps/web/tests/e2e/library-allusions.spec.ts apps/web/tests/e2e/offline.spec.ts`

Expected: PASS.

### Task 18: Update Data Documentation and Run Phase Gates

**Files:**
- Modify: `docs/data-provenance.md`
- Modify: `docs/known-limitations.md`
- Modify: `docs/execution-status.md`
- Modify: `docs/test-report.md`

**Interfaces:**
- Produces accurate status for corpus counts, allusion counts, pack format, tests and blockers.

- [ ] **Step 1: Record source and count evidence**

Write exact source commits, licenses, archive/file hashes, poetry counts by dynasty, allusion counts by status, and generated pack sizes. Do not describe fixture data as release data.

- [ ] **Step 2: Run focused gates**

Run:

```powershell
pnpm --filter @zhuoju/poetry-core test -- --run tests/schema.test.ts
pnpm --filter @zhuoju/web test -- --run src/lib/data/packProtocol.test.ts src/lib/data/packFileStorage.test.ts src/lib/data/shardedPackLoader.test.ts src/lib/data/dataPackService.test.ts src/lib/data/materialPack.test.ts src/features/evidence/AllusionCard.test.tsx src/features/evidence/AllusionSearchPanel.test.tsx src/features/brief/allusionRecommendations.test.ts src/features/brief/CreationContextPanel.test.tsx src/routes/WorkspacePage.test.tsx
.\.venv\Scripts\python.exe -m pytest scripts/tests/test_build_sharded_pack.py scripts/tests/test_verify_allusions.py scripts/tests/test_build_allusion_index.py scripts/tests/test_build_local_poetry_library.py -q
```

Expected: all pass.

- [ ] **Step 3: Run full repository verification**

Run:

```powershell
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm verify
```

Expected: all commands exit 0. If `pnpm verify` includes an external blocker, report the exact blocker and do not fabricate completion.

- [ ] **Step 4: Verify real data gates**

Run:

```powershell
.\.venv\Scripts\python.exe scripts/verify_allusions.py --strict
.\.venv\Scripts\python.exe scripts/build_offline_pack.py --check
```

Expected: strict verification passes only with at least 300 verified records; pack integrity passes for the produced sharded pack.

- [ ] **Step 5: Real browser acceptance**

Use Microsoft Edge to:

1. Search a poem and an allusion.
2. Open allusion details and verify the source link.
3. Add/pin the allusion to a draft.
4. Reload and confirm persistence.
5. Change context and confirm recommendations refresh.
6. Reject one allusion and confirm it stays hidden.
7. Install a pack, go offline, and repeat search/recommendation.

Record screenshots and console errors. Any uncaught browser error blocks completion.

---

## Completion Criteria

- Sharded and legacy packs both load.
- No total-size cap remains in web or Python paths.
- A cold shard downloads on demand and verifies independently.
- Poetry coverage includes pre-Qin through Qing from fixed licensed sources.
- At least 300 formal allusions pass strict validation.
- Library search and workspace recommendations work with no AI configured.
- Pinned and rejected allusions survive reload.
- Formal, candidate and AI layers remain distinct.
- Cached content works offline, while missing content fails visibly.
- Full test, lint, typecheck, build and browser acceptance pass.
