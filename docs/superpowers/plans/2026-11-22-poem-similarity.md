# 当前句与全篇相似检查 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 用户可以对当前句或整首草稿发起相似古句检查，看到逐句结果，并分别处理集句、化用、保留原创或继续修改。

**Architecture:** 保留现有单句 hook 行为，新增 poem scope 的状态与批量请求。全篇模式只检查非空诗句，每句仍调用现有 `/v1/similarity`；结果按句分组。处理动作必须携带目标句，不能再依赖一个全局 current target。

**Tech Stack:** React、TypeScript、FastAPI similarity API、Vitest、Testing Library、Playwright。

**Spec:** `docs/audit/2026-11-22-data-settings-export-completeness.md` SIM-01、`docs/audit/2026-11-22-main-journey-completeness.md` P1-06

## Global Constraints

- 不自动替换正文。
- 只对非空句请求检查。
- 一条命中被处理后，其他句结果保持不变。
- 当前句切换不清空已完成的全篇结果；对应句内容变化后才把该句结果标为过期。
- 保留既有“检查当前句”按钮名称，新增“全篇相似检查”。
- 不提交、不推送，保留未提交修改。

---

### Task 1: Hook 支持当前句与全篇作用域

**Files:**
- Modify: `apps/web/src/features/editor/useSimilarityCheck.ts`
- Add: `apps/web/src/features/editor/useSimilarityCheck.test.tsx`

**Interfaces:**
- `SimilarityScope = "line" | "poem"`
- `SimilarityLineResult { target: SimilarityTarget; matches: SimilarityMatch[] }`
- `checkPoem(): Promise<void>`
- `resolve(match, target?, message?)`

**Steps:**

- [ ] Write a failing hook/component test with three non-empty lines and one empty line; expect exactly three POST bodies.
- [ ] Assert ready state contains three grouped results, including lineNumber 1,2,3 and no empty line.
- [ ] Run:

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/editor/useSimilarityCheck.test.tsx
```

Expected: FAIL because only `check()` exists.

- [ ] Implement a shared request function, `check()` using it for the active line, and `checkPoem()` using `Promise.all` for non-empty lines.
- [ ] Store `scope` and `lineResults` in state; keep `target/matches` for compatibility with current-line UI.
- [ ] Verify task 1 with the focused test and typecheck.

---

### Task 2: 全篇结果 UI

**Files:**
- Add: `apps/web/src/features/editor/PoemSimilarityReport.tsx`
- Add: `apps/web/src/features/editor/PoemSimilarityReport.test.tsx`
- Modify: `apps/web/src/styles/global.css`

**Interfaces:**
- Report consumes `SimilarityLineResult[]`
- Each action callback receives `{ match, target }`
- Group headings show `第 N 句：“正文”`

**Steps:**

- [ ] Write a failing report test with two line groups and one exact match; expect both line headings and one “完全一致”。
- [ ] Click “标为明示集句” in group 2 and assert callback receives group 2's target, not group 1's.
- [ ] Implement grouped rendering with the same four actions and source details as the current dialog.
- [ ] Verify task 2 with its focused test.

---

### Task 3: 工作台范围按钮、来源处理与刷新安全

**Files:**
- Modify: `apps/web/src/routes/WorkspacePage.tsx`
- Modify: `apps/web/src/routes/WorkspacePage.test.tsx`
- Modify: `apps/web/src/features/editor/useSimilarityCheck.ts`
- Modify: `apps/web/src/styles/global.css`

**Interfaces:**
- Existing “相似古句检查” calls `check()`
- New “全篇相似检查” calls `checkPoem()`
- `markSimilaritySource(match, mode, target)` validates the provided line ID and text

**Steps:**

- [ ] Write a failing WorkspacePage test: three non-empty lines, click “全篇相似检查”, expect three groups and three API calls.
- [ ] Mark group 2 as quote; assert only line 2 gains a span/source and group 2's match is removed.
- [ ] Modify line 2 and assert the full report marks only line 2 as expired while keeping line 1/3 results.
- [ ] Run:

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/editor/PoemSimilarityReport.test.tsx src/routes/WorkspacePage.test.tsx
```

Expected: FAIL because WorkSpace only exposes one current-line flow.

- [ ] Add the second button and loading label “正在检查全篇…”. Route current-line and poem results to their respective UI.
- [ ] On line changes, invalidate only matching poem-scope groups; do not clear the report on focus changes.
- [ ] Verify task 3 with focused tests and typecheck.

---

### Task 4: 真实 Edge 与全量闸门

- [ ] Run `pnpm verify`.
- [ ] In Edge, create/fill at least four lines, click “全篇相似检查”, verify each group and source.
- [ ] Mark one exact match and one adaptation, export JSON, and confirm the corresponding line spans/sources only changed on those lines.
- [ ] Save screenshots under `docs/audit/2026-11-22-round/` and append evidence.

