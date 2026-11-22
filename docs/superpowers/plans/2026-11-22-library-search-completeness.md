# 资料库检索与目标草稿完备性 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让本地资料库对简体/繁体查询、作者筛选、结果总数和“材料加入哪份草稿”给出真实、可完成的结果。

**Architecture:** Worker 首次加载 90,108 条材料时，从每条记录的原文/简体检索字段推导字符级繁简映射；查询和筛选统一规范化。搜索返回分页结果和总数。资料库在挂载时验证最近草稿仍存在并显示其标题。

**Tech Stack:** TypeScript、Web Worker、FlexSearch、React、Vitest、Testing Library、Playwright。

**Spec:** `docs/audit/2026-11-22-data-settings-export-completeness.md` DS-02/DS-03/DS-04、`docs/audit/2026-11-22-shellgap-code-audit.md` GAP-24/GAP-25

## Global Constraints

- 不增加联网依赖；繁简映射必须从已安装本地包离线推导。
- 查询规范化不得修改展示原文。
- 空查询继续按固定顺序展示前 20 条样例。
- 加载更多不得重复结果，筛选或关键词变化必须重置 offset。
- 已删除草稿不得继续显示“加入材料”。
- 保留未提交修改，不提交、不推送。

---

### Task 1: 离线繁简查询与作者筛选

**Files:**
- Modify: `apps/web/src/workers/searchEngine.ts`
- Modify: `apps/web/src/workers/search.types.ts`
- Modify: `apps/web/src/workers/search.test.ts`

**Interfaces:**
- Produces: `normalizeSearchText(value: string): string`
- `load(materials)` derives `traditionalToSimplified`
- Author filter compares `material.searchAuthor ?? material.author`

**Steps:**

- [ ] Write a failing test with `lineText: "春風又綠江南岸"`, `searchText: "春风又绿江南岸"`, query `"春風又綠江南岸"`; expect a result.
- [ ] Write a failing author-filter test with `author: "王維"`, `searchAuthor: "王维"`, filter `"王维"`; expect all matching materials.
- [ ] Run:

```powershell
pnpm --filter @zhuoju/web test -- --run src/workers/search.test.ts
```

Expected: FAIL because query and author filter are compared without normalization.

- [ ] Implement a majority-vote character map from `lineText/searchText`, `title/searchTitle`, and `author/searchAuthor` pairs during `load()`.
- [ ] Normalize `query.q`, author and dynasty filters before matching. Keep returned materials unchanged.
- [ ] Verify task 1 with the same focused command and `pnpm --filter @zhuoju/web typecheck`.

---

### Task 2: 返回总数与分页加载

**Files:**
- Modify: `apps/web/src/workers/search.types.ts`
- Modify: `apps/web/src/workers/searchEngine.ts`
- Modify: `apps/web/src/workers/search.worker.ts`
- Modify: `apps/web/src/features/evidence/LocalSearchPanel.tsx`
- Modify: `apps/web/src/features/evidence/LocalSearchPanel.test.tsx`
- Modify: `apps/web/src/workers/search.test.ts`

**Interfaces:**
- `LocalSearchQuery.offset?: number`
- `LocalSearchResultPage { results: LocalSearchResult[]; total: number }`
- Worker `RESULTS` includes `{ results, total }`

**Steps:**

- [ ] Write a failing engine test with 25 matches, `limit: 20`, `offset: 0`: expect `results.length === 20`, `total === 25`; second page has 5 unique items.
- [ ] Write a failing UI test: status shows `显示 20 / 共 25 条`, and “继续加载 20 条” appends the next page.
- [ ] Run:

```powershell
pnpm --filter @zhuoju/web test -- --run src/workers/search.test.ts src/features/evidence/LocalSearchPanel.test.tsx
```

Expected: FAIL because search returns only an array and UI reports the array length as total.

- [ ] Filter and score all candidates before slicing `[offset, offset + limit]`; return the filtered count as `total`.
- [ ] Add `loadMore` state and reset `offset` to zero whenever filters or query text change.
- [ ] Verify task 2 with focused tests, typecheck and build.

---

### Task 3: 材料卡片始终说明目标草稿

**Files:**
- Modify: `apps/web/src/routes/LibraryPage.tsx`
- Modify: `apps/web/src/features/evidence/MaterialCard.tsx`
- Modify: `apps/web/src/features/evidence/MaterialCard.test.tsx`
- Modify: `apps/web/src/features/evidence/LocalSearchPanel.tsx`
- Modify: `apps/web/src/features/evidence/LocalSearchPanel.test.tsx`

**Interfaces:**
- Library holds `currentProject: { id: string; title: string } | null`
- `MaterialCard` exposes both “复制原文” and one of “加入《标题》” / “先打开草稿”
- On mount, `repository.getProject(lastProjectId)` validates and loads the title; missing project clears the pointer

**Steps:**

- [ ] Write a failing MaterialCard test: with `targetProjectTitle="秋夜旧渡待归"`, both “复制原文” and “加入《秋夜旧渡待归》” are visible.
- [ ] Write a failing no-target test: button text is “先打开草稿”, disabled, with explanation.
- [ ] Write a failing LibraryPage test for stale localStorage: getProject returns null, no add button remains and the stored ID is removed.
- [ ] Run:

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/evidence/MaterialCard.test.tsx src/features/evidence/LocalSearchPanel.test.tsx src/app/router.test.tsx
```

Expected: FAIL because the current card replaces copy with add and emits no target title.

- [ ] Implement target loading and card labels. Keep clipboard copy available regardless of target state.
- [ ] Verify task 3:

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/evidence/MaterialCard.test.tsx src/features/evidence/LocalSearchPanel.test.tsx src/app/router.test.tsx
pnpm --filter @zhuoju/web typecheck
```

