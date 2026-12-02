# 创作上下文演进与递进提问 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让用户在简报确认和工作台写作阶段都能补充创作理解、选择要更新的 AI 结果，并持续生成方向、问题和骨架。

**Architecture:** 上下文历史保存在现有 `CreationContext` 和本地项目仓库中；AI 只通过新 `/v1/context/evolve` 生成被请求的增量结果。前端用确定性合并与请求版本检查保证幂等、保留用户选择，并按提示预算裁剪发送给 AI 的历史窗口。

**Tech Stack:** React, TypeScript, Zod, Vitest, FastAPI, Pydantic, pytest.

**Spec:** `docs/superpowers/specs/2026-11-22-context-evolution-design.md`

## Execution Status

- [x] Tasks 1–8 implemented and covered by the targeted Web, Poetry Core, and API suites.
- [x] Task 9 Step 1 completed: 10 Web files / 134 tests, Poetry Core / 22 tests, API / 18 tests, both typechecks, ESLint, Ruff, and production build passed.
- [x] Task 8 browser acceptance added in `apps/web/tests/e2e/brief-context-evolution.spec.ts`; the targeted Playwright flow passed.
- [x] Manual Edge smoke confirmed zero-target persistence across reload, multi-target failure preservation, selected-direction retention, and seven-character regulated-verse line labels.
- [ ] The already-running API process predates `/v1/context/evolve`; loading the new route requires a later restart and one-time DeepSeek key re-entry in Settings. No restart was performed because the runtime key exists only in that process.

## Global Constraints

- 不提交、不推送、不执行 `reset`、`checkout` 或清理工作树。
- AI 不自动改诗、自动选方向或覆盖用户已确认内容。
- 补充理解完整保存在本地；发送 AI 时最多 8 条 / 6,000 字符。
- 问题计数只用于提示窗口；本地问题不设总量上限，允许语义重复。
- 首轮问题由 `/v1/brief` 返回 2–5 条；`/v1/context/evolve` 只做 `questionMode=deepen`。
- 多目标演进原子应用；任一目标失败则不修改现有路线、问题或骨架。
- 上下文演进全局互斥，新操作不能抢占正在进行的操作。
- 只运行相关定向测试和类型检查，不跑全量测试。

---

### Task 1: 扩展上下文领域模型与确定性合并

**Files:**
- Modify: `packages/poetry-core/src/types.ts`
- Modify: `packages/poetry-core/src/schema.ts`
- Modify: `packages/poetry-core/tests/schema.test.ts`
- Modify: `apps/web/src/features/brief/creationContext.ts`
- Modify: `apps/web/src/features/brief/creationContext.test.ts`
- Create: `apps/web/src/features/brief/contextEvolution.ts`
- Create: `apps/web/src/features/brief/contextEvolution.test.ts`

**Interfaces:**
- Produces: `ContextUpdateTarget = "directions" | "questions" | "skeleton"`
- Produces: `ContextUpdateStatus = "saved" | "pending" | "applied" | "failed" | "cancelled"`
- Produces: `CreationInterpretation`
- Produces: `appendCreationInterpretation(context, input): CreationContext`
- Produces: `updateInterpretationStatus(context, interpretationId, status, patch): CreationContext`
- Produces: `applyContextEvolution(context, request, response, now): CreationContext`
- Produces: `buildInterpretationPromptView(context)`
- Produces: `buildQuestionPromptView(context)`

- [ ] **Step 1: Write failing schema tests**

Add assertions that old contexts remain valid and a new interpretation round-trips:

```ts
expect(CreationContextSchema.parse(legacyContext)).toEqual(legacyContext);
const parsed = CreationContextSchema.parse({
  ...legacyContext,
  interpretations: [
    {
      id: "interpretation-1",
      text: "后来觉得等待不是对象，而是时间本身。",
      createdAt: NOW,
      updateTargets: ["directions", "questions"],
      requestId: "request-1",
      status: "applied",
      appliedTargets: ["directions", "questions"]
    }
  ]
});
expect(parsed.interpretations?.[0]?.status).toBe("applied");
```

- [ ] **Step 2: Run schema tests and verify RED**

Run:

```powershell
pnpm --filter @zhuoju/poetry-core test -- --run tests/schema.test.ts
```

Expected: FAIL because `interpretations` is not accepted.

- [ ] **Step 3: Implement shared types and schema**

Add the public target/status types, optional context field, interpretation schema, and optional question `round`. Preserve old contexts with `.optional()` and no migration.

- [ ] **Step 4: Write failing merge tests**

Cover all P0 rules:

```ts
expect(applyContextEvolution(context, request, response, NOW)).toMatchObject({
  revision: 2,
  questions: [
    expect.objectContaining({ prompt: "旧问题" }),
    expect.objectContaining({ prompt: "更深的问题", round: 2 })
  ]
});
expect(updated.directions.find((item) => item.id === selectedId)?.status).toBe(
  "selected"
);
expect(updated.skeleton).toEqual(context.skeleton);
```

Also test duplicate questions are allowed and same `requestId` does not duplicate already applied results.

- [ ] **Step 5: Run merge tests and verify RED**

Run:

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/brief/contextEvolution.test.ts
```

Expected: FAIL because merge functions do not exist.

- [ ] **Step 6: Implement merge and prompt-view helpers**

Use deterministic IDs:

```ts
const directionId = `direction-${request.requestId}-${route.kind}`;
const questionId = `question-${request.requestId}-${index + 1}`;
```

Apply routes/questions/skeleton atomically, preserve selected and rejected routes, assign question round as `max(existing.round ?? 1) + 1`, and implement the 8-item / 6,000-character interpretation window plus newest-first question budget.

- [ ] **Step 7: Verify Task 1**

Run:

```powershell
pnpm --filter @zhuoju/poetry-core test -- --run tests/schema.test.ts
pnpm --filter @zhuoju/web test -- --run src/features/brief/contextEvolution.test.ts src/features/brief/creationContext.test.ts
pnpm --filter @zhuoju/poetry-core typecheck
pnpm --filter @zhuoju/web typecheck
```

### Task 2: 首轮问题 2–5 条闭环

**Files:**
- Modify: `apps/api/app/schemas/brief.py`
- Modify: `apps/api/app/prompts/brief_parse.md`
- Modify: `apps/api/tests/test_brief_schema.py`
- Modify: `apps/api/tests/test_brief_service.py`
- Modify: `apps/web/src/features/brief/creationContext.ts`
- Modify: `apps/web/src/features/brief/creationContext.test.ts`

**Interfaces:**
- Consumes: `CreationQuestion.round`
- Produces: `/v1/brief` returns 2–5 questions.
- Produces: `applyBriefRoutes` preserves every returned question and assigns `round=1`.

- [ ] **Step 1: Write failing API tests**

```python
def test_brief_response_accepts_five_questions() -> None:
    response = BriefResponse.model_validate(payload_with_questions(5))
    assert len(response.questions) == 5


def test_brief_response_rejects_six_questions() -> None:
    with pytest.raises(ValidationError):
        BriefResponse.model_validate(payload_with_questions(6))
```

- [ ] **Step 2: Verify RED**

Run:

```powershell
.\.venv\Scripts\python -m pytest apps/api/tests/test_brief_schema.py apps/api/tests/test_brief_service.py -q
```

- [ ] **Step 3: Raise the single-batch cap to 5 and update prompt guidance**

Prompt rules must require:

```text
问题数量按复杂度决定：单一意象约 2 条；多个意象、复杂情绪或明确写作目标 4–5 条。不得用无关问题凑数。
```

- [ ] **Step 4: Write failing frontend initial-question test**

```ts
expect(
  applyBriefRoutes(context, routes, NOW, questions.slice(0, 4)).questions
    .map((question) => question.round)
).toEqual([1, 1, 1, 1]);
```

- [ ] **Step 5: Preserve all initial questions and verify**

Remove `.slice(0, 2)`, assign `round: 1`, and run:

```powershell
.\.venv\Scripts\python -m pytest apps/api/tests/test_brief_schema.py apps/api/tests/test_brief_service.py -q
pnpm --filter @zhuoju/web test -- --run src/features/brief/creationContext.test.ts
```

### Task 3: 新增上下文演进后端接口

**Files:**
- Create: `apps/api/app/schemas/context_evolution.py`
- Create: `apps/api/app/services/context_evolution_service.py`
- Create: `apps/api/app/prompts/context_evolve.md`
- Create: `apps/api/app/api/v1/context.py`
- Modify: `apps/api/app/api/v1/router.py`
- Modify: `apps/api/app/schemas/creation_context.py`
- Create: `apps/api/tests/test_context_evolution.py`
- Modify: `apps/api/tests/test_creation_context_contract.py`

**Interfaces:**
- Consumes: `ContextEvolutionRequest` from the spec.
- Produces: `POST /v1/context/evolve`.
- Produces: `ContextEvolutionService.evolve(request, config) -> ContextEvolutionResponse`.

- [ ] **Step 1: Write failing contract tests**

```python
def test_context_evolution_request_accepts_metadata() -> None:
    request = ContextEvolutionRequest.model_validate(payload())
    assert request.requestId == "request-1"
    assert request.contextRevision == 3


def test_skeleton_requires_selected_direction() -> None:
    with pytest.raises(ValidationError):
        ContextEvolutionRequest.model_validate(
            payload(targets=["skeleton"], selectedDirectionId=None)
        )
```

- [ ] **Step 2: Verify RED**

Run:

```powershell
.\.venv\Scripts\python -m pytest apps/api/tests/test_context_evolution.py -q
```

- [ ] **Step 3: Implement request/response Schema**

Enforce:

- non-empty requested targets that match returned keys;
- `questionMode="deepen"` iff questions requested;
- `questions` length 1–3;
- exactly three route kinds when requested;
- `appliedTargets == targets`;
- `requestId` equality;
- skeleton precondition.

- [ ] **Step 4: Write service behavior tests**

Use a fake LLM to assert the prompt receives existing answered questions, selected/rejected route states, interpretation prompt view, and omitted counts.

- [ ] **Step 5: Implement service, prompt, and endpoint**

The endpoint only generates data and never persists. Return an API error for invalid model output through the existing error envelope.

- [ ] **Step 6: Verify Task 3**

Run:

```powershell
.\.venv\Scripts\python -m pytest apps/api/tests/test_context_evolution.py apps/api/tests/test_creation_context_contract.py -q
```

### Task 4: 前端演进客户端与请求幂等

**Files:**
- Create: `apps/web/src/features/brief/contextEvolutionClient.ts`
- Create: `apps/web/src/features/brief/contextEvolutionClient.test.ts`
- Modify: `apps/web/src/lib/api/client.ts` only if an explicit unsupported-endpoint helper is needed.

**Interfaces:**
- Produces: `requestContextEvolution(input, options): Promise<ContextEvolutionResponse>`
- Produces: `isUnsupportedContextEvolution(error): boolean`
- Produces: `contextLinesVersion(lines): string`

- [ ] **Step 1: Write failing client tests**

```ts
expect(
  isUnsupportedContextEvolution(new ApiRequestError({ status: 404, code: "NOT_FOUND", message: "Not found" }))
).toBe(true);
expect(contextLinesVersion(["秋色", ""])).toBe(contextLinesVersion(["秋色", ""]));
expect(contextLinesVersion(["秋色", ""])).not.toBe(contextLinesVersion(["秋色", "雨后"]));
```

- [ ] **Step 2: Verify RED and implement**

Run:

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/brief/contextEvolutionClient.test.ts
```

Only 404, 405, or error code `CONTEXT_EVOLUTION_UNSUPPORTED` count as unsupported.

- [ ] **Step 3: Verify**

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/brief/contextEvolutionClient.test.ts
pnpm --filter @zhuoju/web typecheck
```

### Task 5: 共用演进对话框与理解历史 UI

**Files:**
- Create: `apps/web/src/features/brief/ContextEvolutionDialog.tsx`
- Create: `apps/web/src/features/brief/ContextEvolutionDialog.test.tsx`
- Create: `apps/web/src/features/brief/InterpretationHistory.tsx`
- Modify: `apps/web/src/features/brief/CreationContextPanel.tsx`
- Modify: `apps/web/src/features/brief/CreationContextPanel.test.tsx`
- Modify: `apps/web/src/styles/brief.css`

**Interfaces:**
- Produces: `EvolutionTargetSelection = ContextUpdateTarget[]`
- Produces: `onSubmitInterpretation({ text, targets })`
- Produces: `onContinueQuestions()`
- Produces: `onRefreshDirections()`
- Produces: `onRegenerateSkeleton()`

- [ ] **Step 1: Write failing dialog tests**

Cover:

- zero targets shows “仅保存理解”;
- one and multiple targets submit correctly;
- skeleton checkbox is disabled without selected direction;
- close during pending requires confirmation;
- Esc returns focus to opener.

- [ ] **Step 2: Write failing panel/history tests**

Assert the shared panel renders the toolbar in interactive mode, newest interpretations appear first, statuses are visible, and the rejected-direction section is collapsed.

- [ ] **Step 3: Verify RED**

Run:

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/brief/ContextEvolutionDialog.test.tsx src/features/brief/CreationContextPanel.test.tsx
```

- [ ] **Step 4: Implement dialog, history, controls, and CSS**

Use a native dialog-style overlay with focus trap and `fieldset/legend`. Loading disables all four evolution actions. Use `role="status"` for loading/success and `role="alert"` for failure.

- [ ] **Step 5: Verify Task 5**

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/brief/ContextEvolutionDialog.test.tsx src/features/brief/CreationContextPanel.test.tsx
pnpm --filter @zhuoju/web typecheck
```

### Task 6: 简报确认阶段持久化与演进

**Files:**
- Modify: `apps/web/src/features/brief/useCreationComposer.ts`
- Modify: `apps/web/src/features/brief/BriefConfirmationView.tsx`
- Modify: `apps/web/src/features/brief/briefFlow.test.tsx`
- Modify: `apps/web/src/features/brief/creationSession.ts`
- Modify: `apps/web/src/features/brief/creationSession.test.ts`

**Interfaces:**
- Consumes: Task 1 merge helpers and Task 4 client.
- Consumes: `CreationContextPanel` evolution props.
- Produces on controller:
  - `submitInterpretation(text, targets): Promise<void>`
  - `continueCreationQuestions(): Promise<void>`
  - `refreshCreationDirections(): Promise<void>`
  - `regenerateCreationSkeleton(): Promise<void>`
  - `contextEvolutionLoading: boolean`
  - `contextEvolutionError: string | null`

- [ ] **Step 1: Write failing brief-flow tests**

Test:

- zero-target note survives rerender through creation session;
- multi-target response applies once;
- request uses `projectId: null`;
- 404 shows unsupported notice without deleting the record;
- context/body change during request discards result.

- [ ] **Step 2: Verify RED and implement**

Persist the pending interpretation to the creation session before the network call. After success, apply via `applyContextEvolution`, update status to `applied`, and persist again. On error preserve `failed` or `cancelled`.

- [ ] **Step 3: Verify Task 6**

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/brief/briefFlow.test.tsx src/features/brief/creationSession.test.ts
pnpm --filter @zhuoju/web typecheck
```

### Task 7: 工作台侧栏持久化与演进

**Files:**
- Modify: `apps/web/src/routes/WorkspacePage.tsx`
- Modify: `apps/web/src/routes/WorkspaceContextSidebar.tsx`
- Modify: `apps/web/src/routes/useWorkspaceOperations.ts`
- Modify: `apps/web/src/routes/WorkspacePage.test.tsx`
- Create: `apps/web/src/routes/WorkspaceContextSidebar.test.tsx`

**Interfaces:**
- Produces in workspace operations:
  - `submitContextInterpretation(text, targets): Promise<void>`
  - `continueContextQuestions(): Promise<void>`
  - `refreshContextDirections(): Promise<void>`
  - `regenerateContextSkeleton(): Promise<void>`
- Passes the four callbacks and loading/error state to `WorkspaceContextSidebar`.

- [ ] **Step 1: Write failing workspace tests**

Assert:

- interpretation is saved to repository before fetch resolves;
- success applies one revision and keeps selected direction/skeleton;
- failed request retains interpretation with `failed`;
- concurrent evolution buttons are disabled;
- only 404/405 marks endpoint unsupported.

- [ ] **Step 2: Implement persistence and stale checks**

Capture `contextRevision`, `linesVersion`, and `requestId` before fetching. Use `queueProjectSave` after local interpretation save and after final result application. Discard mismatched responses without partial mutation.

- [ ] **Step 3: Verify Task 7**

```powershell
pnpm --filter @zhuoju/web test -- --run src/routes/WorkspacePage.test.tsx src/routes/WorkspaceContextSidebar.test.tsx
pnpm --filter @zhuoju/web typecheck
```

### Task 8: AI 上下文快照传播与端到端验收

**Files:**
- Modify: `apps/web/src/features/ai/creationContextSnapshot.ts`
- Modify: `apps/web/src/features/ai/creationContextSnapshot.test.ts`
- Modify: `apps/api/app/schemas/creation_context.py`
- Modify: `apps/api/tests/test_creation_context_contract.py`
- Modify: `apps/web/src/features/ai/WorkspaceAiPanel.test.tsx`
- Create: `apps/web/tests/e2e/brief-context-evolution.spec.ts`

**Interfaces:**
- Consumes: `buildInterpretationPromptView`.
- Produces: candidate, draft, and critique requests include bounded interpretations and omitted counts.

- [ ] **Step 1: Write failing propagation tests**

Assert a candidate/draft/critique snapshot contains the newest interpretation and never exceeds the prompt-window limits. Assert older records remain in local context.

- [ ] **Step 2: Implement shared prompt-window snapshot**

Use the same `buildInterpretationPromptView` and `buildQuestionPromptView` from Task 1. Do not duplicate truncation logic in AI hooks.

- [ ] **Step 3: Write failing end-to-end flow test**

Flow:

1. Generate a complex brief with more than two questions.
2. Answer a question.
3. Submit a note selecting directions and questions.
4. Assert the selected direction remains and questions append.
5. Enter workspace.
6. Submit another note selecting questions.
7. Refresh and assert history/status/questions persist.

- [ ] **Step 4: Verify Task 8**

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/ai/creationContextSnapshot.test.ts src/features/ai/WorkspaceAiPanel.test.tsx
.\.venv\Scripts\python -m pytest apps/api/tests/test_creation_context_contract.py -q
pnpm --filter @zhuoju/web typecheck
```

### Task 9: 最终定向验收

**Files:**
- Modify only files needed to fix failures from earlier tasks.

- [ ] **Step 1: Run the affected suites**

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/brief/contextEvolution.test.ts src/features/brief/contextEvolutionClient.test.ts src/features/brief/ContextEvolutionDialog.test.tsx src/features/brief/CreationContextPanel.test.tsx src/features/brief/briefFlow.test.tsx src/routes/WorkspacePage.test.tsx src/features/ai/creationContextSnapshot.test.ts src/features/ai/WorkspaceAiPanel.test.tsx
pnpm --filter @zhuoju/poetry-core test -- --run tests/schema.test.ts
.\.venv\Scripts\python -m pytest apps/api/tests/test_brief_schema.py apps/api/tests/test_brief_service.py apps/api/tests/test_context_evolution.py apps/api/tests/test_creation_context_contract.py -q
pnpm --filter @zhuoju/web typecheck
pnpm --filter @zhuoju/poetry-core typecheck
```

- [ ] **Step 2: Browser smoke test**

Use Edge against the local app:

1. Complex brief produces 3–5 questions.
2. Zero-target note survives reload.
3. Multi-target note updates only selected targets.
4. Direction refresh preserves selected direction and skeleton.
5. Continue questions appends without limit.
6. Failed request displays retry and correct status.

- [ ] **Step 3: Report exact evidence**

Record counts, commands, browser findings, remaining limitations; leave Edge open.
