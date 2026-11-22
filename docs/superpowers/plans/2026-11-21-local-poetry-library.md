# Local Poetry Library Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:test-driven-development while executing each task.

**Goal:** Build a reproducible public-domain poetry library that powers local search and similarity checks without PostgreSQL.

**Architecture:** Fetch a deterministic file subset from a fixed MIT source commit, normalize 5/7-character lines into SearchMaterial records, generate a hashed offline pack, load it into the Web Worker library, and use the same corpus as a server-side local similarity fallback.

**Tech Stack:** Python ingestion scripts, JSON/JSONL, FastAPI, React, Web Worker, CacheStorage.

**Spec:** User request on 2026-11-21 to establish the local library without manual allusion verification.

**Status (2026-11-21):** The 90,000-row local corpus, local search, similarity fallback, manifest hashing, browser download and explicit activation are implemented. Formal allusion verification remains external evidence debt.

## Global Constraints

- Source: `palemoky/chinese-poetry` at commit `a905560ff0655b5464debd688d3830722cf080d1`.
- License: MIT.
- Keep `sourceTier="secondary"`; do not claim manual verification or primary-source status.
- Never present fixture data or AI associations as formal materials.
- Offline pack must stay below 50MB.
- Preserve existing user changes and do not commit Git.

---

### Task 1: Deterministic Source Import

**Files:**
- Create: `scripts/build_local_poetry_library.py`
- Create: `scripts/tests/test_build_local_poetry_library.py`
- Modify: `data/sources.lock.json`

**Interfaces:**
- Produces: `select_source_files(tree, tang_count, song_count)`
- Produces: `extract_materials(records, dynasty, source_name, source_url)`
- Produces: `data/raw/poetry-source-manifest.json`
- Produces: `data/generated/pack/materials.json`

### Task 2: Local Similarity Fallback

**Files:**
- Modify: `apps/api/app/services/similarity_service.py`
- Add: `apps/api/tests/test_local_similarity_index.py`
- Modify: `apps/api/app/api/v1/similarity.py` only if user-facing error text requires it.

**Interfaces:**
- Produces: `LocalPoetrySimilarityIndex.load(path)` and `.check(query, limit)`.

### Task 3: Data Pack and Library Loading

**Files:**
- Create: `apps/web/src/lib/data/materialPack.ts`
- Modify: `apps/web/src/routes/LibraryPage.tsx`
- Add: `apps/web/src/lib/data/materialPack.test.ts`
- Modify: `apps/web/src/lib/data/dataPackService.ts` only if file-read support is needed.

**Interfaces:**
- Produces: `loadBundledMaterials(fetchImpl?)` returning `SearchMaterial[]`.
- LibraryPage renders the loaded pack and an explicit loading/error state.

### Task 4: Build and Verify Pack

**Files:**
- Generate: `apps/web/public/data-packs/latest.json`
- Generate: `apps/web/public/data-packs/<version>/materials.json`
- Generate: `data/generated/manifest.json`

**Steps:**
- Run deterministic source import.
- Build and verify the offline manifest.
- Confirm pack size is below 50MB.
- Run focused Python/Web tests.
- Run full typecheck, lint, build, and relevant E2E.

## Final Verification

- [ ] Similarity endpoint returns real matches without `DATABASE_URL`.
- [ ] Library page loads public poetry materials.
- [ ] Materials are visibly marked `二手材料`.
- [ ] Offline pack manifest validates.
