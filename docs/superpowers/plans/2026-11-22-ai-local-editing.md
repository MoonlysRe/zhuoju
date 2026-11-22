# AI 局部编辑与采用可靠性 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让 AI 真正按用户选区工作，只有成功落盘后才显示“已采用”，并让偏好、结果状态和依据记录不再看起来有效、实际丢失。

**Architecture:** 选区由 `PoemGrid` 上报到工作台；请求层把选区文本和相对锁定传给现有候选 API；采用层按区间替换正文并重建来源 span。采用回调改为 Promise，子面板只在成功后才更新状态。

**Tech Stack:** React、TypeScript、Poetry Core provenance、FastAPI/Pydantic、Vitest、Testing Library、Playwright。

**Spec:** `docs/audit/2026-11-22-main-journey-completeness.md` P1-05/P1-06/P1-07、`docs/audit/2026-11-22-shellgap-code-audit.md` GAP-03/GAP-10/GAP-14/GAP-15/GAP-20/GAP-23/GAP-28

## Global Constraints

- AI 永不自动落字；采用必须由用户点击。
- 被锁定的字符绝不能被局部采用修改。
- 未成功持久化前不得显示“已采用”，也不得自动跳句。
- 选区为空时仍按整句处理。
- 旧 API 不接收新增偏好字段时，前端自动降级，不把兼容问题当普通失败。
- 真实来源与 AI 联想继续分层。
- 保留全部未提交修改，不提交、不推送。

---

### Task 1: 修复描述式约束误杀候选

**Files:**
- Modify: `apps/web/src/features/ai/WorkspaceAiPanel.tsx`
- Modify: `apps/web/src/features/ai/WorkspaceAiPanel.test.tsx`
- Modify: `apps/web/src/features/ai/candidateValidation.ts`
- Modify: `apps/web/src/features/ai/candidateValidation.test.ts`

**Interfaces:**
- Candidate request and local validation both consume `literalPoemConstraints(...)`
- `CandidateValidationRequest.ignoredConstraints` optionally explains omitted descriptive constraints

- [ ] **Step 1: Write failing UI test**

Set `brief.mustInclude` to `["保留上下空间关系"]`, mock a valid seven-character response, request candidates, and assert at least one candidate is visible plus the note “描述性要求仅用于构思，不逐字校验”.

- [ ] **Step 2: Run test and verify failure**

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/ai/WorkspaceAiPanel.test.tsx -t "descriptive"
```

Expected: FAIL because local validation still receives the raw array and marks all candidates invalid.

- [ ] **Step 3: Pass filtered constraints to validation**

Build `validationRequest` with `candidateMustInclude` and `candidateForbidden`, never the raw brief arrays. Add an `ignoredConstraints` count or list for visible explanation.

- [ ] **Step 4: Verify task 1**

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/ai/candidateValidation.test.ts src/features/ai/WorkspaceAiPanel.test.tsx
pnpm --filter @zhuoju/web typecheck
```

---

### Task 2: 选区驱动局部候选与局部采用

**Files:**
- Modify: `apps/web/src/features/editor/PoemGrid.tsx`
- Modify: `apps/web/src/features/editor/PoemGrid.test.tsx`
- Modify: `apps/web/src/routes/WorkspacePage.tsx`
- Modify: `apps/web/src/routes/WorkspacePage.test.tsx`
- Modify: `apps/web/src/features/ai/WorkspaceAiPanel.tsx`
- Modify: `apps/web/src/features/ai/WorkspaceAiPanel.test.tsx`
- Modify: `apps/web/src/features/ai/aiController.ts`
- Modify: `apps/web/src/features/ai/aiController.test.ts`

**Interfaces:**
- `PoemGrid` produces `onSelectionChange(lineIndex: number, range: TextRange)`
- `WorkspacePage` stores `{ lineIndex: number; selection: TextRange }`
- `AiAdoptionRequest` produces optional `start` and `end`
- `adoptAiText(project, options)` replaces only `[start,end)` when provided

- [ ] **Step 1: Write failing selection propagation test**

Select the second character and then Shift+Right in `PoemGrid`; assert `onSelectionChange` last receives `{ start: 1, end: 3 }`.

- [ ] **Step 2: Write failing request test**

Render a project with line text `春风又绿江南岸` and selection `{ start: 2, end: 5 }`. Request candidates and assert the request body has:

```json
{
  "level": "word",
  "currentText": "又绿江",
  "locks": []
}
```

- [ ] **Step 3: Write failing partial adoption test**

Adopt `入青山` at `{ start: 2, end: 5 }` and assert the line becomes `春风入青山南岸`, only the replaced range has an AI span, and no character outside the range changes.

- [ ] **Step 4: Run focused tests and verify failure**

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/editor/PoemGrid.test.tsx src/features/ai/aiController.test.ts src/features/ai/WorkspaceAiPanel.test.tsx
```

Expected: FAIL because selection is private to `PoemGrid` and adoption always replaces the full line.

- [ ] **Step 5: Propagate selection and derive candidate scope**

Report every character selection and native input selection. Map selected length to `character` for 1, `word` for 2–4, and `line` when it covers the full non-empty line. Send the selected substring as `currentText` and convert overlapping full-line locks to selection-relative locks.

- [ ] **Step 6: Implement range-aware provenance replacement**

Validate the proposed full line against its existing locks. Remove spans intersecting the replaced range, shift spans after it by text-length delta, append one AI span for the replacement, and record the exact adopted range.

- [ ] **Step 7: Verify task 2**

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/editor/PoemGrid.test.tsx src/features/ai/aiController.test.ts src/features/ai/WorkspaceAiPanel.test.tsx src/routes/WorkspacePage.test.tsx
pnpm --filter @zhuoju/web typecheck
```

---

### Task 3: 采用结果成功后再生效

**Files:**
- Modify: `apps/web/src/features/ai/WorkspaceAiPanel.tsx`
- Modify: `apps/web/src/features/ai/CandidatePanel.tsx`
- Modify: `apps/web/src/features/ai/CandidateCard.tsx`
- Modify: `apps/web/src/features/ai/DraftComparePanel.tsx`
- Modify: `apps/web/src/features/ai/DraftComparePanel.test.tsx`
- Modify: `apps/web/src/routes/WorkspacePage.tsx`
- Modify: `apps/web/src/routes/WorkspacePage.test.tsx`

**Interfaces:**
- `onAdopt(request): Promise<boolean>`
- Line-level local state: `pendingLineIndex`, `adoptionErrors`
- Target line advances only after `true`

- [ ] **Step 1: Write failing failure-state test**

Mock `onAdoptLine` to resolve `false`. Click “采用此句” and assert no “已采用”, target sentence does not move, and the clicked row shows “采用失败，请重试”.

- [ ] **Step 2: Write failing success-state test**

Mock `onAdoptLine` to resolve `true`. Assert “已采用 · 稳妥稿” appears only after resolution and the button becomes “改用此句”.

- [ ] **Step 3: Run tests and verify failure**

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/ai/DraftComparePanel.test.tsx src/features/ai/WorkspaceAiPanel.test.tsx
```

Expected: FAIL because adoption is synchronous and updates local state before the parent result.

- [ ] **Step 4: Return explicit adoption outcomes**

Change `WorkspacePage.adoptAi()` to return `true` after `queueProjectSave()` succeeds and `false` after writing a visible save error. Wire Candidate/Draft panels to await the result and maintain per-line errors and busy state.

- [ ] **Step 5: Verify task 3**

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/ai/DraftComparePanel.test.tsx src/features/ai/WorkspaceAiPanel.test.tsx src/routes/WorkspacePage.test.tsx
pnpm --filter @zhuoju/web typecheck
```

---

### Task 4: 保留 AI 标签页内状态并持久化减少方向

**Files:**
- Modify: `apps/web/src/features/ai/WorkspaceAiPanel.tsx`
- Modify: `apps/web/src/features/ai/CandidatePanel.tsx`
- Modify: `apps/web/src/features/ai/CandidatePanel.test.tsx`
- Modify: `apps/web/src/features/ai/sessionPreference.ts`
- Modify: `apps/web/src/features/ai/sessionPreference.test.ts`
- Modify: `apps/web/src/features/ai/WorkspaceAiPanel.test.tsx`
- Modify: `apps/api/app/schemas/candidates.py`
- Modify: `apps/api/app/prompts/candidates.md`
- Modify: `apps/api/tests/test_candidate_service.py`

**Interfaces:**
- `ProjectSessionPreferences.rejectedRoutes(projectId): CandidateRoute[]`
- localStorage key `zhuoju.ai.rejectedRoutes`
- Candidate request optional `avoidRoutes: CandidateRoute[]`

- [ ] **Step 1: Write failing persistence test**

Reject `safe` for project A, create a new preference instance, and assert `rejectedRoutes("A")` is `["safe"]`; project B is unaffected.

- [ ] **Step 2: Write failing request test**

After rejecting `safe`, request candidates and assert `avoidRoutes: ["safe"]` is sent.

- [ ] **Step 3: Write failing tab-switch test**

Generate candidates and drafts. Hide `safe`, adopt a draft line, switch to candidates and back, then assert the hidden direction and adopted mark remain.

- [ ] **Step 4: Implement persistent preferences and mounted panels**

Store rejected routes as bounded JSON in localStorage with corruption fallback. Render Candidate, Draft and Critique panels with `hidden={displayedResult !== ...}` instead of unmounting them.

- [ ] **Step 5: Update API prompt**

Accept `avoidRoutes` at the API boundary and instruct the model to avoid those route tags unless it cannot supply eight unique entries; never pretend preference was applied when the fallback request dropped it.

- [ ] **Step 6: Verify task 4**

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/ai/sessionPreference.test.ts src/features/ai/CandidatePanel.test.tsx src/features/ai/WorkspaceAiPanel.test.tsx
.\.venv\Scripts\python.exe -m pytest apps/api/tests/test_candidate_service.py -q
```

---

### Task 5: 显示候选证据并记录真实模型

**Files:**
- Modify: `apps/web/src/features/ai/CandidateCard.tsx`
- Modify: `apps/web/src/features/ai/CandidatePanel.tsx`
- Modify: `apps/web/src/features/ai/WorkspaceAiPanel.tsx`
- Modify: `apps/web/src/features/ai/WorkspaceAiPanel.test.tsx`
- Modify: `apps/web/src/features/ai/aiController.ts`
- Modify: `apps/web/src/features/ai/aiController.test.ts`
- Modify: `packages/poetry-core/src/types.ts`
- Modify: `packages/poetry-core/src/schema.ts`
- Modify: `packages/poetry-core/tests/schema.test.ts`

**Interfaces:**
- `AiGenerationRecord.evidenceIds?: string[]`
- Workspace AI config state stores `model`
- Adoption request carries `model`, `evidenceIds`, `promptSnapshot`

- [ ] **Step 1: Write failing evidence display test**

Pass sources `{ id: "s1", sourceName: "维基文库" }` and a candidate with `evidenceIds: ["s1"]`; assert the candidate card shows “依据：维基文库”.

- [ ] **Step 2: Write failing adoption audit test**

Adopt a candidate with configured model `deepseek-v4-pro`, context revision `7`, and evidence ID `s1`; assert the record stores all three and `projectHash` input remains unchanged.

- [ ] **Step 3: Implement model and evidence plumbing**

Store the real configured model when `/v1/assistant/config` succeeds. Pass candidate evidence IDs through adoption. Extend the optional Zod/type field so old JSON remains valid. Build the prompt snapshot from revision, seed hash and brief theme, never from the Key or raw request headers.

- [ ] **Step 4: Verify task 5**

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/ai/WorkspaceAiPanel.test.tsx src/features/ai/aiController.test.ts
pnpm --filter @zhuoju/poetry-core test -- --run
pnpm --filter @zhuoju/web typecheck
```

---

### Task 6: 真实 Edge 与全量闸门

**Files:**
- Modify: `docs/audit/2026-11-22-edge-completeness-round.md`
- Add screenshots under `docs/audit/2026-11-22-round/`

- [ ] **Step 1: Run full verification**

```powershell
pnpm verify
```

- [ ] **Step 2: Execute Edge flow**

1. Select one character and request candidates.
2. Verify candidates are replacement text for that character, not a full line.
3. Adopt a candidate; verify only the selected character changes.
4. Select a two-character phrase and repeat.
5. Lock a character, generate a conflicting candidate, and verify failure feedback appears without “已采用”.
6. Reduce one direction, switch result tabs, refresh, and verify preference remains.
7. Export JSON and confirm adopted model and evidence IDs are present.

