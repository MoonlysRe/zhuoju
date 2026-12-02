# AI Local Candidate And Draft Contract Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make local candidates and complete drafts obey one explicit, inspectable, and locally validated creation contract.

**Architecture:** Compile the effective brief, context, locks, form, selection, and material budget into one frontend contract packet. Local mode applies the packet to one editable range; draft mode applies it to every unlocked character across the full poem. Deterministic validation remains in the browser, while backend services enforce API-level structural constraints and return structured failures.

**Tech Stack:** React 19, TypeScript, Vitest, Zod, Pydantic/FastAPI, `cn-poetry-meter-check`, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-23-ai-candidate-draft-contract.md`

## Global Constraints

- AI never writes directly to the poem.
- Locked characters and positions are immutable.
- Local candidates change only the resolved editable range.
- Drafts may change any unlocked character but must return a complete poem.
- Meter and rhyme warnings stay visible and never block adoption.
- AI associations never become historical evidence.
- Do not hide material truncation or semantic conflicts.
- Use TDD for every behavior change.
- Run targeted tests only until a full verification pass is explicitly requested.
- Preserve unrelated working-tree changes.

---

### Task 1: Compile One Effective AI Contract

**Files:**
- Create: `apps/web/src/features/ai/aiContract.ts`
- Create: `apps/web/src/features/ai/aiContract.test.ts`
- Modify: `apps/web/src/features/ai/creationContextSnapshot.ts`
- Modify: `apps/web/src/features/ai/creationContextSnapshot.test.ts`

**Interfaces:**
- Consumes: `PoemProject`, target line index, optional `TextRange`
- Produces: `compileAiContract(input): AiContract`

```ts
export type AiEditMode = "local_range" | "whole_poem";

export interface AiContract {
  mode: AiEditMode;
  targetLineIndex: number;
  editableRange: { start: number; end: number } | null;
  editableText: string;
  lineText: string;
  neighboringLines: string[];
  hardConstraints: {
    form: Form;
    lineLength: number;
    locks: Array<{ lineIndex: number; start: number; end: number }>;
    mustInclude: string[];
    forbidden: string[];
  };
  context: AiCreationContextSnapshot;
  includedReferenceIds: string[];
  omittedReferenceCount: number;
  omittedSourceCount: number;
}
```

- [ ] **Step 1: Write failing contract tests**

```ts
it("compiles whole-poem draft mode while keeping every lock", () => {
  const contract = compileAiContract({
    project: projectWithThreeLinesAndOneBlank(),
    targetLineIndex: 3
  });
  expect(contract.mode).toBe("whole_poem");
  expect(contract.hardConstraints.locks).toHaveLength(3);
  expect(contract.editableRange).toBeNull();
});

it("compiles local mode without allowing neighboring lines to change", () => {
  const contract = compileAiContract({
    project: projectWithThreeLinesAndOneBlank(),
    targetLineIndex: 0,
    selection: { start: 3, end: 5 }
  });
  expect(contract.mode).toBe("local_range");
  expect(contract.editableRange).toEqual({ start: 3, end: 5 });
  expect(contract.neighboringLines).toHaveLength(3);
});
```

- [ ] **Step 2: Run the tests and verify they fail**

Run: `pnpm --filter @zhuoju/web test -- aiContract.test.ts`

Expected: FAIL because `compileAiContract` does not exist.

- [ ] **Step 3: Extract current selection and context logic**

Move the effective-range resolution currently embedded in `useWorkspaceAi.ts` into `aiContract.ts`. Keep `findNearestUnlockedRange` as the range-resolution primitive.

- [ ] **Step 4: Add explicit material-budget metadata**

`creationContextSnapshot.ts` must expose:

```ts
includedReferenceIds: string[];
omittedReferenceCount: number;
omittedSourceCount: number;
```

The snapshot still caps references at five for prompt safety, but the omission must be visible.

- [ ] **Step 5: Run targeted tests**

Run: `pnpm --filter @zhuoju/web test -- aiContract.test.ts creationContextSnapshot.test.ts`

- [ ] **Step 6: Commit only task files**

```bash
git add apps/web/src/features/ai/aiContract.ts apps/web/src/features/ai/aiContract.test.ts apps/web/src/features/ai/creationContextSnapshot.ts apps/web/src/features/ai/creationContextSnapshot.test.ts
git commit -m "feat(ai): compile effective candidate and draft contract"
```

---

### Task 2: Show The Effective Contract Before AI Runs

**Files:**
- Create: `apps/web/src/features/ai/EffectiveAiContract.tsx`
- Create: `apps/web/src/features/ai/EffectiveAiContract.test.tsx`
- Modify: `apps/web/src/features/ai/WorkspaceAiPanel.tsx`
- Modify: `apps/web/src/styles/settings-ai.css`

**Interfaces:**
- Consumes: `AiContract`
- Produces: accessible summary of edit mode, range, locks, direction, skeleton, and included materials

- [ ] **Step 1: Write a failing UI test**

```tsx
it("shows the exact effective local range and omitted material count", () => {
  render(<EffectiveAiContract contract={localContract} />);
  expect(screen.getByText("仅修改第 1 句第 3–5 字")).toBeTruthy();
  expect(screen.getByText("已发送 5 条材料，另有 6 条未进入本次上下文")).toBeTruthy();
});
```

- [ ] **Step 2: Implement the compact summary**

Render:

- Mode.
- Effective range or whole-poem mode.
- Locked count.
- Selected direction and answered-question count.
- Included and omitted material counts.

- [ ] **Step 3: Test whole-draft copy**

```tsx
expect(screen.getByText("未锁定文字允许调整，锁定文字不可改")).toBeTruthy();
```

- [ ] **Step 4: Run targeted tests**

Run: `pnpm --filter @zhuoju/web test -- EffectiveAiContract.test.tsx WorkspaceAiPanel.test.tsx`

- [ ] **Step 5: Commit only task files**

```bash
git add apps/web/src/features/ai/EffectiveAiContract.tsx apps/web/src/features/ai/EffectiveAiContract.test.tsx apps/web/src/features/ai/WorkspaceAiPanel.tsx apps/web/src/styles/settings-ai.css
git commit -m "feat(ai): expose effective edit contract"
```

---

### Task 3: Add Local Diff And Deterministic Result Validation

**Files:**
- Create: `apps/web/src/features/ai/aiResultValidation.ts`
- Create: `apps/web/src/features/ai/aiResultValidation.test.ts`
- Modify: `apps/web/src/features/ai/candidateValidation.ts`
- Modify: `apps/web/src/features/ai/CandidatePanel.tsx`
- Modify: `apps/web/src/features/ai/CandidateCard.tsx`

**Interfaces:**
- Produces: `diffFixedLengthRange(before, after): number[]`
- Produces: `reviewLocalCandidate(project, contract, candidate): LocalCandidateReview`

```ts
export interface LocalCandidateReview {
  state: "valid" | "near" | "invalid";
  changedPositions: number[];
  hardConstraintErrors: string[];
  meterIssues: MeterIssue[];
}
```

- [ ] **Step 1: Write failing diff and validation tests**

```ts
expect(diffFixedLengthRange("一肩风雨渡关山", "一肩烟雨渡关山")).toEqual([3]);

expect(
  reviewLocalCandidate(project, contract, {
    text: "烟雨",
    route: "safe",
    reason: "保留句意",
    constraintState: "valid",
    evidenceIds: [],
    isAiAssociation: false
  }).state
).toBe("invalid");
```

- [ ] **Step 2: Implement fixed-length diff**

Return one-based character positions that differ. Do not use a semantic text diff that can shift positions.

- [ ] **Step 3: Run meter checks on the candidate-applied poem**

Create a temporary project, replace only the effective range, then call `checkPoem`. Filter issues to the target line where possible.

- [ ] **Step 4: Update candidate cards**

Show:

- Original effective text.
- Candidate text.
- Changed positions.
- Lock-preservation result.
- Meter or rhyme warning.

- [ ] **Step 5: Keep meter warnings non-blocking**

Hard lock, length, must-include, and forbidden errors hide or disable adoption. Meter warnings display with `采用后仍需人工判断`.

- [ ] **Step 6: Run targeted tests**

Run: `pnpm --filter @zhuoju/web test -- aiResultValidation.test.ts candidateValidation.test.ts CandidatePanel.test.tsx WorkspaceAiPanel.test.tsx`

- [ ] **Step 7: Commit only task files**

```bash
git add apps/web/src/features/ai/aiResultValidation.ts apps/web/src/features/ai/aiResultValidation.test.ts apps/web/src/features/ai/candidateValidation.ts apps/web/src/features/ai/CandidatePanel.tsx apps/web/src/features/ai/CandidateCard.tsx
git commit -m "feat(ai): validate and diff local candidates"
```

---

### Task 4: Make The API Payload Explicit About Local Editable Scope

**Files:**
- Modify: `apps/api/app/schemas/candidates.py`
- Modify: `apps/api/app/services/candidate_service.py`
- Modify: `apps/web/src/features/ai/useWorkspaceAi.ts`
- Modify: `apps/api/tests/test_candidate_service.py`
- Modify: `apps/api/tests/test_creation_context_contract.py`

**Interfaces:**
- Produces: `CandidateRequest.editMode = "local_range"`
- Produces: `CandidateRequest.lineText`
- Produces: `CandidateRequest.editableRange`

```py
class EditableRange(BaseModel):
    start: int = Field(ge=0)
    end: int = Field(gt=0)

class CandidateRequest(BaseModel):
    editMode: Literal["local_range"] = "local_range"
    lineText: str
    editableRange: EditableRange
    currentText: str
```

- [ ] **Step 1: Write failing payload tests**

```py
async def test_candidate_contract_distinguishes_line_text_from_editable_text():
    request = CandidateRequest(
        editMode="local_range",
        level="word",
        form="qijue",
        lineIndex=0,
        lineText="一肩风雨渡关山",
        editableRange={"start": 2, "end": 4},
        currentText="风雨",
    )
    assert request.lineText == "一肩风雨渡关山"
    assert request.currentText == "风雨"
```

- [ ] **Step 2: Remove the neighboring-line prompt hack**

The web request must send the real current line in `lineText`. Neighboring lines remain a separate list.

- [ ] **Step 3: Update prompts**

The candidate prompt must state:

```text
只允许替换 editableRange 对应的 currentText。
锁定字符必须保留在原位置。
不得返回整句、不得改动相邻句。
每条理由必须说明它如何承接选中方向和骨架。
```

- [ ] **Step 4: Run targeted API tests**

Run: `.venv/Scripts/python.exe -m pytest apps/api/tests/test_candidate_service.py apps/api/tests/test_creation_context_contract.py -q`

- [ ] **Step 5: Commit only task files**

```bash
git add apps/api/app/schemas/candidates.py apps/api/app/services/candidate_service.py apps/api/tests/test_candidate_service.py apps/api/tests/test_creation_context_contract.py apps/web/src/features/ai/useWorkspaceAi.ts
git commit -m "feat(ai): make local candidate scope explicit"
```

---

### Task 5: Make Draft Generation A Whole-Poem Repair Contract

**Files:**
- Modify: `apps/api/app/schemas/drafts.py`
- Modify: `apps/api/app/services/draft_service.py`
- Modify: `apps/api/app/prompts/drafts.md`
- Modify: `apps/api/tests/test_draft_service.py`
- Modify: `apps/web/src/features/ai/useWorkspaceAi.ts`

**Interfaces:**
- Produces: `DraftRequest.editMode = "whole_poem"`
- Preserves: `DraftVariant.lines` as the complete poem

- [ ] **Step 1: Write the failing three-lines-plus-blank test**

```py
async def test_whole_poem_draft_can_rewrite_unlocked_lines_and_fill_blank():
    request = DraftRequest(
        editMode="whole_poem",
        form="qijue",
        currentLines=["一肩风雨渡关山", "苦入行衣缝里生", "半肩风雨半肩霜", ""],
        locks=[
            DraftLock(lineIndex=0, start=2, end=4),
            DraftLock(lineIndex=1, start=2, end=4),
            DraftLock(lineIndex=2, start=2, end=4),
        ],
    )
    result = await DraftService(FakeLlm(changed_lines_with_preserved_locks())).generate(request)
    assert all(len(variant.lines) == 4 for variant in result.variants)
    assert result.variants[0].lines[0][2:4] == "风雨"
```

- [ ] **Step 2: Update the draft prompt**

Add:

```text
currentLines 是强参考，不是不可修改模板。
可以改写所有未锁定字符，以修复语义、重复、韵脚、平仄和骨架偏离。
必须保留所有锁定字符及其位置。
即使已有三句完整，也必须返回完整全篇并补足空白句。
三份稿必须说明主要改写策略和改动最大的句子。
```

- [ ] **Step 3: Reject only hard violations**

Reject:

- Wrong line count or length.
- Lock mutation.
- Must-include or forbidden violations.
- Missing safe/novel/contrarian variant.

Do not reject drafts solely because they changed unlocked existing lines.

- [ ] **Step 4: Run targeted tests**

Run: `.venv/Scripts/python.exe -m pytest apps/api/tests/test_draft_service.py -q`

- [ ] **Step 5: Commit only task files**

```bash
git add apps/api/app/schemas/drafts.py apps/api/app/services/draft_service.py apps/api/app/prompts/drafts.md apps/api/tests/test_draft_service.py apps/web/src/features/ai/useWorkspaceAi.ts
git commit -m "feat(ai): generate whole-poem constraint drafts"
```

---

### Task 6: Validate And Diff Every Draft Variant

**Files:**
- Modify: `apps/web/src/features/ai/aiResultValidation.ts`
- Modify: `apps/web/src/features/ai/aiResultValidation.test.ts`
- Modify: `apps/web/src/features/ai/DraftComparePanel.tsx`
- Modify: `apps/web/src/features/ai/WorkspaceAiPanel.tsx`
- Modify: `apps/web/src/styles/settings-ai.css`

**Interfaces:**
- Produces: `reviewDraftVariant(project, variant): DraftReview`

```ts
export interface DraftLineReview {
  lineIndex: number;
  before: string;
  after: string;
  state: "unchanged" | "completed" | "rewritten";
  changedPositions: number[];
  lockedRangesPreserved: boolean;
}
```

- [ ] **Step 1: Write failing draft review tests**

```ts
expect(review.changedLines).toEqual([2, 4]);
expect(review.lines[0]?.state).toBe("unchanged");
expect(review.lines[3]?.state).toBe("completed");
expect(review.lockedRangesPreserved).toBe(true);
```

- [ ] **Step 2: Render line-level diffs**

Show:

- Unchanged.
- Newly filled line.
- Rewritten line.
- Before and after side by side.
- Locked characters.
- Rationale and meter warnings.

- [ ] **Step 3: Preserve manual adoption**

Keep one-button-per-line adoption. Do not add one-click apply-all.

- [ ] **Step 4: Run targeted tests**

Run: `pnpm --filter @zhuoju/web test -- aiResultValidation.test.ts WorkspaceAiPanel.test.tsx`

- [ ] **Step 5: Commit only task files**

```bash
git add apps/web/src/features/ai/aiResultValidation.ts apps/web/src/features/ai/aiResultValidation.test.ts apps/web/src/features/ai/DraftComparePanel.tsx apps/web/src/features/ai/WorkspaceAiPanel.tsx apps/web/src/styles/settings-ai.css
git commit -m "feat(ai): review and diff complete draft variants"
```

---

### Task 7: Handle No-Feasible-Candidate And No-Feasible-Draft States

**Files:**
- Modify: `apps/api/app/schemas/candidates.py`
- Modify: `apps/api/app/schemas/drafts.py`
- Modify: `apps/api/app/services/candidate_service.py`
- Modify: `apps/api/app/services/draft_service.py`
- Modify: `apps/api/app/prompts/candidates.md`
- Modify: `apps/api/app/prompts/drafts.md`
- Modify: `apps/api/tests/test_candidate_service.py`
- Modify: `apps/api/tests/test_draft_service.py`
- Modify: `apps/web/src/features/ai/WorkspaceAiPanel.tsx`

**Interfaces:**
- Candidate failure returns `failure.code` and `failure.conflicts`
- Draft failure returns `failure.code` and `failure.conflicts`

```py
class GenerationFailure(BaseModel):
    code: Literal[
        "LOCKED_RANGE_IMMUTABLE",
        "RHYME_CONFLICT",
        "CONTEXT_CONFLICT",
        "NO_UNIQUE_VARIANTS",
    ]
    message: str
    conflicts: list[str]
```

- [ ] **Step 1: Write failing impossible-conflict tests**

```py
assert response.failure.code == "RHYME_CONFLICT"
assert "第一句与第二句押韵不一致" in response.failure.conflicts[0]
```

- [ ] **Step 2: Return actionable conflicts**

For candidate no-solution, explain:

- Locked characters with no editable position.
- Upstream rhyme conflict.
- Must-include and length conflict.

For draft no-solution, explain:

- Locked strings that make the requested form impossible.
- Unresolved context conflicts.
- Missing unique routes.

- [ ] **Step 3: Render recovery actions**

The AI panel must offer:

- `解除相关锁定`
- `进入初稿微调`
- `查看当前生效上下文`

No failed result may leave the poem changed.

- [ ] **Step 4: Run targeted tests**

Run:

```bash
.venv/Scripts/python.exe -m pytest apps/api/tests/test_candidate_service.py apps/api/tests/test_draft_service.py -q
pnpm --filter @zhuoju/web test -- WorkspaceAiPanel.test.tsx
```

- [ ] **Step 5: Commit only task files**

```bash
git add apps/api/app/schemas/candidates.py apps/api/app/schemas/drafts.py apps/api/app/services/candidate_service.py apps/api/app/services/draft_service.py apps/api/app/prompts/candidates.md apps/api/app/prompts/drafts.md apps/api/tests/test_candidate_service.py apps/api/tests/test_draft_service.py apps/web/src/features/ai/WorkspaceAiPanel.tsx
git commit -m "feat(ai): report infeasible generation constraints"
```

---

### Task 8: Real Edge Acceptance

**Files:**
- Create: `apps/web/tests/e2e/ai-candidate-draft-contract.spec.ts`
- Evidence: `artifacts/audit/2026-11-23-ai-candidate-draft-contract/`

- [ ] **Step 1: Automate the product scenario**

Use:

```text
第 1 句：一肩风雨渡关山
第 2 句：苦入行衣缝里生
第 3 句：半肩风雨半肩霜
第 4 句：空
锁定：1-3、2-3、1-4 对应的“风雨”“行衣”“风雨”
```

- [ ] **Step 2: Verify local candidate**

Assert:

- Effective range is shown.
- Candidate does not alter text outside the range.
- Locked overlap is rejected or preserved.
- Changed positions and meter warnings are visible.

- [ ] **Step 3: Verify drafts**

Assert:

- Three complete variants.
- All locks preserved.
- Unlocked lines may change.
- Blank line is filled.
- Diff, rationale, and meter status are visible.

- [ ] **Step 4: Verify no-solution**

Create an impossible rhyme or lock combination and assert an actionable failure, not eight meaningless candidates.

- [ ] **Step 5: Verify manual adoption**

Assert no poem change before clicking an adopt action and only the selected line/range changes afterward.

- [ ] **Step 6: Run targeted browser acceptance in the user's real Edge**

Capture:

1. Effective contract summary.
2. Local candidate diff and validation.
3. Three draft variants.
4. Changed-line comparison.
5. No-solution recovery.
