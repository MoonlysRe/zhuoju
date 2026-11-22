# Writing Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the correctness and recoverability failures that must be closed before the growing creation-context system can be introduced.

**Architecture:** Keep React, Dexie, and the current `PoetryProject` schema. Bind similarity results to an immutable target line, make no-form projects recoverable inside the workspace, add a first-class local draft library, centralize draft parsing into one import plan, and reuse a read-only poem renderer at compact widths. Do not add server-side draft storage.

**Tech Stack:** React 19, TypeScript, React Router, Dexie/IndexedDB, Zod, Vitest, Testing Library, Playwright, FastAPI.

**Spec:** `docs/superpowers/specs/2026-11-21-growing-creation-context-design.md`, the 2026-11-21 real-user writing audit in this conversation, `docs/product-plan.md`, `AGENTS.md`, and `docs/known-limitations.md`.

**Program phase:** Phase A, correctness foundation. Do not start the creation-context engine until the Completion Gate below passes.

**Completion note (2026-11-21):** Tasks 0–7 passed the full local gate and real Edge acceptance. Gate A exit evidence is recorded in `docs/execution-status.md` and `docs/audit/2026-11-21-edge-manual-acceptance.md`. The next step is to create a detailed Gate B implementation plan; this document remains the historical Gate A plan.

## Global Constraints

- Editing remains desktop-only below 960px, but the read-only route must render the poem rather than only an internal ID.
- Support only `wujue`, `qijue`, `wulv`, `qilv` and `pingshui`, `xinyun`, `tongyun`.
- No accounts, cloud drafts, community, favorites, or public work pages.
- AI never auto-inserts text or changes locked content.
- Browser clients never receive, store, or submit DeepSeek keys.
- Preserve existing dirty-worktree changes; do not commit without explicit user approval.
- Grammar and meter warnings never block saving or export.
- Existing local projects must remain readable; do not require a destructive IndexedDB migration.

---

## Current Baseline

| Area | Current state |
| --- | --- |
| Web unit tests | `105/105` pass |
| Poetry core tests | `42/42` pass |
| Playwright | `19/19` pass |
| Typecheck | Pass |
| Production build | Pass; main JS chunk is about 790 kB and triggers the 500 kB warning |
| Ruff | Pass |
| Web lint | Fail: `materialPack.ts:48` uses a useless assignment |
| API tests | `75 passed, 3 skipped, 1 failed`; the failed test still expects no bundled corpus |
| PostgreSQL integration | 3 tests skipped because `TEST_DATABASE_URL` is absent |
| Worktree | 64 changed/untracked entries, including the untracked 48.5 MB data pack |

The current suite is mostly green, but it does not exercise several cross-state user flows. The bugs below are therefore integration and product-state issues rather than broad compilation failures.

## Runtime Snapshot

- The current browser loads the 90,000-row bundled corpus and local similarity works.
- The browser has no `zhuoju.dataPack.activeVersion` and no CacheStorage entry, so this is bundled/network-backed search rather than an installed offline pack.
- The running API process still returns `available: false` from `/v1/data/manifest`; a freshly started API process reads the current manifest and returns `LOCAL_BETA`.
- `/v1/assistant/config` currently reports `configured: false`; restarting the API discards the in-memory DeepSeek key by design.
- Do not restart the API without accounting for the required Web Settings key re-entry.
- The 48,547,356-byte `materials.json` is untracked. Treat its delivery mechanism as a release decision, not an incidental `git add`.

---

### Task 0: Restore a Green Starting Gate

**Files:**
- Modify: `apps/web/src/lib/data/materialPack.ts:44-58`
- Modify: `apps/api/tests/test_error_shape.py:72-83`

**Interfaces:**
- Consumes: `apps/web/public/data-packs/latest.json`
- Produces: a green baseline before behavior work begins.

- [ ] **Step 1: Reproduce the two known red gates**

Run:

```powershell
pnpm --filter @zhuoju/web lint
Push-Location apps/api
..\..\.venv\Scripts\python.exe -m pytest tests\test_error_shape.py::test_data_manifest_reports_external_block_without_lying -q
Pop-Location
```

Expected: ESLint reports `no-useless-assignment`; pytest expects `available: false` while the current manifest makes it `true`.

- [ ] **Step 2: Remove the ineffective assignment**

Keep `version` scoped to the successful `localStorage` read:

```ts
async function loadActivatedMaterials(): Promise<LoadedMaterialPack | null> {
  try {
    const version = localStorage.getItem(ACTIVE_VERSION_KEY);
    if (!version || typeof caches === "undefined") {
      return null;
    }
    const cached = await caches.match(`/data-packs/${version}/materials.json`);
    if (!cached?.ok) {
      return null;
    }
    return {
      version,
      materials: parseMaterialPayload(await cached.json())
    };
  } catch {
    return null;
  }
}
```

- [ ] **Step 3: Update the stale API assertion**

The test must assert the actual governed beta state:

```python
assert body["data"]["available"] is True
assert body["data"]["status"] == "LOCAL_BETA"
assert body["data"]["verifiedAllusionCount"] == 0
```

- [ ] **Step 4: Verify the focused gates**

Run:

```powershell
pnpm --filter @zhuoju/web lint
Push-Location apps/api
..\..\.venv\Scripts\python.exe -m pytest tests\test_error_shape.py -q
Pop-Location
```

Expected: both commands pass.

---

### Task 1: Bind Similarity Results to the Checked Line

**Files:**
- Create: `apps/web/src/features/editor/useSimilarityCheck.ts`
- Modify: `apps/web/src/routes/WorkspacePage.tsx:79-90,339-462,577-624`
- Modify: `apps/web/src/features/editor/SimilarityDialog.tsx:19-84`
- Modify: `apps/web/src/routes/WorkspacePage.test.tsx`
- Modify: `apps/web/tests/e2e/similarity-and-export.spec.ts`

**Interfaces:**

```ts
export interface SimilarityTarget {
  lineId: string;
  lineNumber: number;
  text: string;
}

export interface SimilarityCheckState {
  status: "idle" | "loading" | "ready" | "error";
  target: SimilarityTarget | null;
  matches: SimilarityMatch[];
  message: string | null;
}

export function useSimilarityCheck(
  project: PoemProject,
  activeLineIndex: number | null
): {
  state: SimilarityCheckState;
  check: () => Promise<void>;
  invalidate: () => void;
  resolve: (match: SimilarityMatch) => void;
};
```

`SimilarityDialog` additionally consumes the immutable target:

```ts
interface SimilarityDialogProps {
  target: SimilarityTarget;
  matches: SimilarityMatch[];
  onKeepOriginal: (match: SimilarityMatch) => void;
  onMarkQuote: (match: SimilarityMatch) => void;
  onMarkAdaptation: (match: SimilarityMatch) => void;
  onContinueEditing: (match: SimilarityMatch) => void;
}
```

- [ ] **Step 1: Write the failing cross-line test**

Add a `WorkspacePage.test.tsx` test that returns a match for line 1, focuses line 2, and asserts that stale results are removed:

```tsx
it("does not keep line-one similarity results after focusing line two", async () => {
  const project = createProjectWithText();
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
    new Response(JSON.stringify({
      data: {
        matches: [{
          level: "thematic",
          score: 0.5,
          source: {
            id: "source-1",
            lineText: "清霜九月天",
            title: "雨",
            author: "杜甫",
            dynasty: "唐",
            sourceName: "测试语料",
            sourceUrl: null
          }
        }]
      }
    }))
  ));

  // Render, check line 1, then focus the line 2 input.
  await user.click(screen.getByRole("button", { name: "相似古句检查" }));
  expect(await screen.findByText("清霜九月天")).toBeTruthy();
  await user.click(screen.getByLabelText("第 2 句，七言"));
  expect(screen.queryByText("清霜九月天")).toBeNull();
});
```

- [ ] **Step 2: Run the focused test and confirm RED**

Run:

```powershell
pnpm --filter @zhuoju/web test -- --run src/routes/WorkspacePage.test.tsx
```

Expected: the line-one match remains visible after focusing line two.

- [ ] **Step 3: Capture the line identity at request time**

The hook must copy `lineId`, one-based line number, text, and an incrementing request token before `fetch`. Do not read `selectedCharacter` again after the request resolves.

```ts
const target = {
  lineId: activeLine.id,
  lineNumber: activeLineIndex + 1,
  text: activeLine.text
};
const requestToken = ++requestTokenRef.current;

const response = await fetch("/v1/similarity", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ text: target.text, limit: 8 })
});

if (requestToken !== requestTokenRef.current) {
  return;
}
```

- [ ] **Step 4: Invalidate results on line identity or text change**

Use a hook effect keyed by `activeLine?.id` and `activeLine?.text`. It must:

1. Abort an in-flight request.
2. Increment the request token.
3. Clear `target`, `matches`, and `message`.
4. Return status to `idle`.

Changing character selection inside the same unchanged line must not invalidate results.

- [ ] **Step 5: Make all provenance actions target the captured line**

`markSimilaritySource` must consume `state.target`, locate that exact `lineId`, and reject stale state:

```ts
if (!state.target || currentLine.id !== state.target.lineId || currentLine.text !== state.target.text) {
  setSimilarityError("原句已变化，请重新执行相似句检查。");
  return;
}
```

The dialog must show `正在处理第 N 句：“原文”` above the result cards.

- [ ] **Step 6: Make results discoverable and preserve focus**

When status becomes `ready`, scroll the result region into view with `block: "nearest"`. After resolving one result, focus the next result's “保留原创” button; when no results remain, focus the similarity check button.

- [ ] **Step 7: Add the E2E regression**

Extend `similarity-and-export.spec.ts`:

1. Mock a line-one result.
2. Focus line two.
3. Assert the stale card is hidden.
4. Click check again and assert the request body now contains line two.

- [ ] **Step 8: Verify**

Run:

```powershell
pnpm --filter @zhuoju/web test -- --run src/routes/WorkspacePage.test.tsx
pnpm test:e2e -- apps/web/tests/e2e/similarity-and-export.spec.ts
```

Expected: both pass.

---

### Task 2: Turn No-Form Drafts into a Recoverable State

**Files:**
- Modify: `apps/web/src/routes/WorkspacePage.tsx:186-192,498-612`
- Modify: `apps/web/src/features/brief/HomeComposer.tsx:194-252`
- Modify: `apps/web/src/routes/WorkspacePage.test.tsx`

**Interfaces:**
- Consumes: `changeForm(project, form)` and `applyFormChange(project, preview, true)`.
- Produces: `startWithSelectedForm(form: Form): Promise<void>`.

- [ ] **Step 1: Write the failing workspace recovery test**

```tsx
it("starts an existing no-form draft with the selected form", async () => {
  const project = createBlankProject({
    id: "no-form",
    title: "只有简报",
    form: null,
    now: "2026-11-21T00:00:00Z"
  });

  // Render WorkspacePage with this project.
  await user.click(await screen.findByRole("button", { name: "按七绝开始" }));
  expect(await screen.findByLabelText("第 1 句，七言")).toBeTruthy();
  expect(repository.saveProject).toHaveBeenCalledWith(
    expect.objectContaining({
      form: expect.objectContaining({ type: "qijue" }),
      lines: expect.arrayContaining([
        expect.objectContaining({ text: "" })
      ])
    })
  );
});
```

- [ ] **Step 2: Run the focused test and confirm RED**

Run:

```powershell
pnpm --filter @zhuoju/web test -- --run src/routes/WorkspacePage.test.tsx
```

Expected: only the “预览改体” button exists and it is disabled.

- [ ] **Step 3: Add a recovery action, not a dead-end message**

When `project.form === null`:

- Replace “预览改体” with “按此诗体开始”.
- Keep the target form selector active.
- Use `changeForm(project, formTarget)` and `applyFormChange(..., true)`.
- Commit through `useProjectHistory` and `queueProjectSave`.
- Replace the placeholder explanation with interactive form selection.

- [ ] **Step 4: Keep creation policy explicit**

The confirmation page may continue to create a brief-only project, but its CTA must say “保存简报并选择诗体”; the workspace recovery action is the required safety net. Do not silently assign a form.

- [ ] **Step 5: Verify**

Run the focused workspace tests and full web tests.

---

### Task 3: Add a First-Class Local Draft Library

**Files:**
- Create: `apps/web/src/routes/DraftLibraryPage.tsx`
- Create: `apps/web/src/features/drafts/DraftLibrary.tsx`
- Modify: `apps/web/src/app/router.tsx`
- Modify: `apps/web/src/app/AppShell.tsx`
- Modify: `apps/web/src/features/brief/HomeComposer.tsx:299-342`
- Modify: `apps/web/src/features/settings/BackupPanel.tsx`
- Modify: `apps/web/src/lib/db/projectRepository.ts:8-21,77-98`
- Test: `apps/web/src/features/drafts/DraftLibrary.test.tsx`
- Test: `apps/web/tests/e2e/draft-library.spec.ts`

**Interfaces:**

```ts
export interface ProjectSummary {
  id: string;
  title: string;
  status: PoemProject["status"];
  formType: Form | null;
  lineCount: number;
  excerpt: string;
  updatedAt: string;
}
```

- [ ] **Step 1: Write the failing summary and UI tests**

Assert that `listProjects()` derives `excerpt` from the first non-empty line and that the draft library can:

1. Open a project.
2. Rename a project.
3. Delete a project after explicit confirmation.
4. Distinguish duplicate titles by excerpt, form, line count, and last-modified time.

- [ ] **Step 2: Add `excerpt` without changing the persisted schema**

Compute it from existing project data:

```ts
const excerpt =
  project.lines.find((line) => line.text.trim())?.text.trim() ??
  project.brief.theme?.trim() ??
  "还没有正文";
```

- [ ] **Step 3: Create `/drafts` and route “查看全部” there**

The page must show all drafts, not only three. Keep the settings backup panel limited to import/export/restore concerns.

- [ ] **Step 4: Add safe metadata actions**

- Rename through `repository.saveProject({ ...project, title, updatedAt })`.
- Delete through the existing `repository.deleteProject(id)` only after a confirmation dialog that names the draft.
- Keep destructive controls visually separate from “继续写作”.

- [ ] **Step 5: Add navigation and empty states**

Add “草稿” to the main navigation. Empty state should offer both “直接开始写” and “整理已有草稿”.

- [ ] **Step 6: Verify**

Run the draft-library unit test, router tests, and `draft-library.spec.ts`.

---

### Task 4: Centralize Draft Parsing and Preview Import

**Files:**
- Create: `apps/web/src/features/brief/draftParser.ts`
- Create: `apps/web/src/features/brief/draftParser.test.ts`
- Modify: `apps/web/src/features/brief/HomeComposer.tsx:103-160,205-252`
- Modify: `apps/web/src/features/brief/localBriefParser.ts:10-18`
- Modify: `apps/web/src/features/editor/draftImport.ts:1-8`

**Interfaces:**

```ts
export interface DraftImportPlan {
  title?: string;
  lines: string[];
  ignoredText: string[];
  suggestedForm: Form | null;
  warnings: string[];
}

export function planDraftImport(raw: string): DraftImportPlan;
```

- [ ] **Step 1: Write the failing common-punctuation test**

```ts
it("imports four seven-character lines separated by Chinese commas and periods", () => {
  const plan = planDraftImport(
    "秋夜独坐\n清霜落尽月当门，竹影摇窗夜气昏。欲寄相思无雁过，一灯枯坐到更深。"
  );

  expect(plan.title).toBe("秋夜独坐");
  expect(plan.lines).toEqual([
    "清霜落尽月当门",
    "竹影摇窗夜气昏",
    "欲寄相思无雁过",
    "一灯枯坐到更深"
  ]);
  expect(plan.suggestedForm).toBe("qijue");
});
```

- [ ] **Step 2: Write the explicit-form and mixed-note tests**

Cases:

- “想写成七绝” selects `qijue`.
- Title and instructions do not count toward the four poem lines.
- Text outside recognized 5/7-character lines goes to `ignoredText` and is shown, not silently discarded.

- [ ] **Step 3: Replace both splitter functions with the shared parser**

Split on newlines and all common delimiters:

```ts
raw.split(/\r?\n|，|,|。|！|!|？|\?|；|;/u)
```

Do not import a partial line when the parsed source line exceeds the form's character count. Produce a warning and require preview confirmation instead.

- [ ] **Step 4: Preserve the plan in component state**

`HomeComposer` must compute `DraftImportPlan` once during “整理为创作简报” and reuse `plan.lines` when creating the project. Do not re-parse raw input at project creation.

- [ ] **Step 5: Add an import preview**

Before confirming a form with candidate lines, display:

- Detected form.
- Each target line and source line.
- Ignored note count.
- “导入这 4 句” versus “只保留简报”.

- [ ] **Step 6: Verify focused parser and flow tests**

Run:

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/brief/draftParser.test.ts src/features/brief/briefFlow.test.tsx
```

---

### Task 5: Render Poem Content in Compact Read-Only Mode

**Files:**
- Create: `apps/web/src/features/editor/ReadOnlyPoem.tsx`
- Modify: `apps/web/src/routes/ReadOnlyPage.tsx`
- Modify: `apps/web/src/app/router.test.tsx`
- Modify: `apps/web/src/styles/global.css:1682-1720`

**Interfaces:**

```ts
interface ReadOnlyPoemProps {
  project: PoemProject;
}
```

- [ ] **Step 1: Write the failing compact-width test**

At 800px, open a persisted project and assert that its title and four non-empty lines are visible and editable inputs are absent.

- [ ] **Step 2: Load the project in `ReadOnlyPage`**

Use `useProjectRepository().getProject(id)` with explicit loading, missing, and error states.

- [ ] **Step 3: Render the poem**

Show title, form, brief summary when present, and every non-empty line in reading order. Hide the internal project ID from the normal user interface.

- [ ] **Step 4: Verify**

Run the router/read-only component tests and the accessibility E2E.

---

### Task 6: Fix Offline-Pack Access and Surface Runtime Availability

**Files:**
- Modify: `apps/web/src/lib/data/dataPackService.ts:49-68`
- Modify: `apps/web/src/lib/data/materialPack.ts:69-104`
- Modify: `apps/web/src/features/settings/DataUpdatePanel.tsx`
- Modify: `apps/web/src/routes/LibraryPage.tsx`
- Modify: `apps/web/src/features/ai/WorkspaceAiPanel.tsx`
- Test: `apps/web/src/lib/data/dataPackService.test.ts`
- Test: `apps/web/tests/e2e/offline.spec.ts`

**Interfaces:**

```ts
type RuntimeAvailability =
  | { kind: "bundled"; version: string; offlineReady: false }
  | { kind: "installed"; version: string; offlineReady: true }
  | { kind: "unavailable"; reason: string };
```

- [ ] **Step 1: Add a browser-like fetch regression test**

The fake implementation must fail unless `this === globalThis`, matching Chromium's native `fetch` receiver requirement.

- [ ] **Step 2: Bind native fetch before storing it**

```ts
this.fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
```

Use the same pattern in `loadBundledMaterials`.

- [ ] **Step 3: Separate “bundled corpus loaded” from “installed offline pack”**

The current browser has no `zhuoju.dataPack.activeVersion` and no CacheStorage entry, so “在线加载的本地 Worker 索引” must not be presented as completed offline installation.

- [ ] **Step 4: Add a real browser update-check E2E**

Click “检查数据更新” against a small mocked manifest and assert that the available version and “下载并校验” action appear.

- [ ] **Step 5: Surface unconfigured AI before the user clicks**

When the AI drawer opens, read `/v1/assistant/config`. If `configured` is false, disable AI generation actions and show a link to Settings. Never persist the key in browser storage.

- [ ] **Step 6: Verify**

Run:

```powershell
pnpm --filter @zhuoju/web test -- --run src/lib/data/dataPackService.test.ts
pnpm test:e2e -- apps/web/tests/e2e/offline.spec.ts apps/web/tests/e2e/deepseek-settings.spec.ts
```

---

### Task 7: Update Documentation and Run the Full Gate

**Files:**
- Modify: `docs/known-limitations.md`
- Modify: `docs/execution-status.md`
- Modify: `docs/test-report.md`
- Modify: `docs/superpowers/plans/2026-11-21-user-centered-writing-loop.md`
- Modify: `docs/superpowers/plans/2026-11-21-local-poetry-library.md`

- [ ] Update test counts and remove outdated blocker language.
- [ ] Record that all 90,000 corpus rows remain `secondary`.
- [ ] Record that the pack is bundled and hash-verified, but browser offline installation is a separate state.
- [ ] Decide how the 48.5 MB public asset will be versioned before Git commit.
- [ ] Run the complete verification gate.

```powershell
pnpm verify
```

Expected: no lint or test failures. PostgreSQL integration may remain skipped only when explicitly reported as external evidence debt.

## Completion Gate

Phase A is complete only when all of the following are true:

- A similarity result cannot act on a different line or a changed version of the same line.
- A project with no selected form has a direct, autosaved recovery action.
- Every local draft can be found and opened from the draft library.
- A four-line poem pasted with Chinese commas and periods imports without truncation.
- Compact read-only mode displays poem content.
- The data-update button succeeds in a real browser context.
- `pnpm verify` exits successfully.

Record the gate result in `docs/execution-status.md` before creating the Phase B plan.

---

## Delivery Order

Use four reviewable batches rather than one large change set:

1. **Correctness gate:** Task 0, Task 1, Task 2.
2. **Draft usability:** Task 3, Task 4.
3. **Resilience:** Task 5, Task 6.
4. **Documentation/release hygiene:** Task 7.

## Acceptance Matrix

| User failure | Required regression |
| --- | --- |
| Similarity result from line 1 can alter line 2 | Unit test for invalidation + E2E request-body assertion |
| No-form project cannot start writing | Workspace recovery test from `form: null` |
| Only three drafts can be found | Draft-library E2E opens the fourth draft |
| Common punctuation paste loses text | Parser test with `，` and `。` |
| Compact read-only page hides the poem | 800px test asserts title and line content |
| Offline update says manifest is missing | Browser-like fetch test + update-check E2E |
| AI failure appears only after clicking | Configuration-state unit test |

## Explicitly Deferred

- PostgreSQL 16 + pgvector + pg_trgm integration testing.
- Embedding generation or semantic search quality.
- 300 manually verified allusion records.
- Cloud drafts, accounts, collaboration, or public poem pages.
- A broad visual redesign; the priority is task continuity and data correctness.
