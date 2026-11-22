# 创作事实与工作台上下文 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让简报、种子、问题答案、方向和骨架成为同一份可编辑、可持久化、可被 AI 正确消费的创作事实，并把上下文放到桌面侧栏。

**Architecture:** `PoemProject` 继续作为持久化根；`CreationContext.revision` 表示用户可见创作事实版本；AI 快照由项目统一生成，包含简报、诗体、锁定和来源摘要。工作台所有上下文修改先走纯函数，再通过现有命令/保存队列自动保存。

**Tech Stack:** React、TypeScript、Zod/Poetry Core、FastAPI/Pydantic、Vitest、Testing Library、Playwright、Microsoft Edge。

**Spec:** `docs/audit/2026-11-22-main-journey-completeness.md` 与 `docs/audit/2026-11-22-shellgap-code-audit.md`

## Global Constraints

- 不自动改动正文，不覆盖用户已确认答案、方向或锁定。
- 旧项目无 `creationContext` 时必须继续打开。
- 所有新增字段必须可选或带默认值，旧 JSON 导入不失败。
- AI 请求不记录 API Key。
- 每项修改必须持久化，刷新后仍存在。
- 真实 Edge 验收使用当前用户配置，不把密钥写入文件。

---

### Task 1: 统一 AI 创作依据快照

**Files:**
- Modify: `apps/web/src/features/ai/creationContextSnapshot.ts`
- Modify: `apps/web/src/features/ai/creationContextSnapshot.test.ts`
- Modify: `apps/web/src/features/ai/WorkspaceAiPanel.tsx`
- Modify: `apps/api/app/schemas/creation_context.py`
- Modify: `apps/api/tests/test_creation_context_contract.py`
- Modify: `apps/api/app/prompts/candidates.md`
- Modify: `apps/api/app/prompts/drafts.md`
- Modify: `apps/api/app/prompts/critique.md`

**Interfaces:**
- Produces: `buildAiCreationContextSnapshot(project: PoemProject): AiCreationContextSnapshot | undefined`
- Produces: snapshot fields `brief`, `form`, `rhymeBook`, `lockedRanges`, `selectedSources`
- API schema accepts optional `brief`, `form`, `rhymeBook`, `lockedRanges`, `selectedSources`

- [x] **Step 1: Write failing snapshot tests**

Add a test asserting a project with brief theme “归乡无人等候”, audience “写给久别故人”, one locked line and one exact-quote source produces:

```ts
expect(snapshot?.brief.theme).toBe("归乡无人等候");
expect(snapshot?.brief.audience).toBe("写给久别故人");
expect(snapshot?.form).toBe("qijue");
expect(snapshot?.rhymeBook).toBe("pingshui");
expect(snapshot?.lockedRanges).toEqual([
  { lineIndex: 0, start: 0, end: 2, level: "phrase" }
]);
expect(snapshot?.selectedSources[0]).toMatchObject({
  sourceName: "维基文库",
  originalText: "春风又绿江南岸"
});
```

- [x] **Step 2: Run the test and verify it fails**

Run:

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/ai/creationContextSnapshot.test.ts
```

Expected: FAIL because the function only accepts `CreationContext` and has no brief/poem control fields.

- [x] **Step 3: Implement project-based snapshot**

Change the function signature to accept `PoemProject`, derive `form`, `rhymeBook`, all non-empty locked ranges and the first five `sourcesUsed` entries. Truncate strings using the same limits used by existing fields. Keep returning `undefined` only when `project.creationContext` is absent.

- [x] **Step 4: Update Pydantic contract**

Add bounded nested models and optional fields for the new snapshot sections. Unknown fields remain forbidden. Add an API contract test for the new payload and one for rejecting an over-limit URL.

- [x] **Step 5: Update prompts**

Add one rule to each prompt: treat `brief` as the user's latest explicit creative instruction; when it conflicts with the seed, preserve both and explain the conflict rather than silently preferring the seed.

- [x] **Step 6: Verify task 1**

Run:

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/ai/creationContextSnapshot.test.ts src/features/ai/WorkspaceAiPanel.test.tsx
.\.venv\Scripts\python.exe -m pytest apps/api/tests/test_creation_context_contract.py -q
.\.venv\Scripts\python.exe -m ruff check apps/api/app apps/api/tests
```

Expected: all commands exit `0`.

---

### Task 2: 工作台简报变化进入统一上下文版本

**Files:**
- Modify: `apps/web/src/features/brief/creationContext.ts`
- Modify: `apps/web/src/features/brief/creationContext.test.ts`
- Modify: `apps/web/src/routes/WorkspacePage.tsx`
- Modify: `apps/web/src/routes/WorkspacePage.test.tsx`
- Modify: `apps/web/src/features/ai/WorkspaceAiPanel.tsx`
- Modify: `apps/web/src/features/ai/WorkspaceAiPanel.test.tsx`

**Interfaces:**
- Produces: `touchCreationContext(context: CreationContext, now: string): CreationContext`
- Workspace brief change increments `creationContext.revision` exactly once
- AI result signature includes snapshot brief and poem controls

- [x] **Step 1: Write failing pure-function test**

```ts
expect(touchCreationContext(context, NOW)).toMatchObject({
  revision: context.revision + 1,
  updatedAt: NOW
});
```

- [x] **Step 2: Write failing workspace regression test**

Open a project with context, edit the brief theme, then assert the saved project contains both the new theme and a bumped context revision.

- [x] **Step 3: Run focused tests and verify failure**

Run:

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/brief/creationContext.test.ts src/routes/WorkspacePage.test.tsx
```

Expected: FAIL because `touchCreationContext` is missing and brief saves do not change revision.

- [x] **Step 4: Implement touch and workspace integration**

`updateBrief()` must replace the brief, call `touchCreationContext`, update `project.updatedAt`, commit once to history and save once. Do not create a second revision when `brief` is structurally unchanged.

- [x] **Step 5: Make stale results cover the full basis**

Build a stable signature in `WorkspaceAiPanel` from the current snapshot and lines. Existing request cancellation, result stale copy and candidate clearing must run whenever it changes.

- [x] **Step 6: Verify task 2**

Run:

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/brief/creationContext.test.ts src/routes/WorkspacePage.test.tsx src/features/ai/WorkspaceAiPanel.test.tsx
pnpm --filter @zhuoju/web typecheck
```

Expected: all commands exit `0`.

---

### Task 3: 工作台上下文可编辑

**Files:**
- Modify: `apps/web/src/features/brief/BriefEditor.tsx`
- Modify: `apps/web/src/features/brief/CreationContextPanel.tsx`
- Modify: `apps/web/src/features/brief/CreationContextPanel.test.tsx`
- Modify: `apps/web/src/routes/WorkspacePage.tsx`
- Modify: `apps/web/src/routes/WorkspacePage.test.tsx`

**Interfaces:**
- `CreationContextPanel` remains controlled through `onAnswerQuestion` and `onSelectDirection`
- Workspace handlers call `answerQuestion` and `selectDirection`, then persist once
- `BriefEditor` exposes `audience`

- [x] **Step 1: Write failing context-panel tests**

Assert workspace context buttons are enabled and that clicking an unanswered option calls the exact question ID and answer. Assert selecting another direction calls its direction ID.

- [x] **Step 2: Write failing persistence test**

Render a project with context, answer a question and select a direction, then assert saved projects contain `origin: "user"` and a higher revision.

- [x] **Step 3: Run focused tests and verify failure**

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/brief/CreationContextPanel.test.tsx src/routes/WorkspacePage.test.tsx
```

Expected: FAIL because workspace passes `interactive={false}` and has no callbacks.

- [x] **Step 4: Implement interactive workspace context**

Add handlers that call the existing pure builders, commit and save once, and preserve the selected direction when answers change. Pass `interactive` to the panel.

- [x] **Step 5: Add audience to the brief editor**

Render a labeled “受众/场合” input bound to `brief.audience`, update through the existing `onChange`, and include clearing via an empty value.

- [x] **Step 6: Verify task 3**

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/brief/CreationContextPanel.test.tsx src/features/brief/BriefEditor.test.tsx src/routes/WorkspacePage.test.tsx
pnpm --filter @zhuoju/web typecheck
```

Expected: all commands exit `0`.

---

### Task 4: 桌面上下文侧栏

**Files:**
- Modify: `apps/web/src/features/editor/WorkspaceLayout.tsx`
- Modify: `apps/web/src/features/editor/WorkspaceLayout.test.tsx`
- Modify: `apps/web/src/routes/WorkspacePage.tsx`
- Modify: `apps/web/src/routes/WorkspacePage.test.tsx`
- Modify: `apps/web/src/styles/global.css`
- Modify: `apps/web/tests/a11y/workspace.a11y.spec.ts`

**Interfaces:**
- Desktop `WorkspaceLayout` renders `contextPanel` as a sticky left column
- At `max-width: 1299px`, context returns to the first stacked section
- Context disclosure remains keyboard accessible and collapsible

- [x] **Step 1: Write failing layout test**

Render `WorkspaceLayout` with a context node and editor node. Assert both are present and the page exposes `data-testid="workspace-context-slot"` and `data-testid="workspace-editor-slot"` in DOM order context then editor.

- [x] **Step 2: Run test and verify failure**

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/editor/WorkspaceLayout.test.tsx
```

Expected: FAIL because current vertical wrapper has no named test slots.

- [x] **Step 3: Implement split layout**

Keep the existing details summary visible at the top of the context card. On wide screens, use a 320–360px context column and `minmax(0,1fr)` writing column. Remove the redundant outer page heading space only when the workspace project has loaded.

- [x] **Step 4: Add responsive and accessibility coverage**

At 1440×900, editor input must be visible without expanding the context. At 1100px, stack context before editor. Axe critical/serious violations remain zero.

- [x] **Step 5: Verify task 4**

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/editor/WorkspaceLayout.test.tsx src/routes/WorkspacePage.test.tsx
pnpm --filter @zhuoju/web typecheck
pnpm --filter @zhuoju/web test:e2e -- --grep "workspace has no critical"
```

Expected: all commands exit `0`.

---

### Task 5: 直接开始写也创建正式上下文

**Files:**
- Modify: `apps/web/src/features/brief/HomeComposer.tsx`
- Modify: `apps/web/src/features/brief/briefFlow.test.tsx`
- Modify: `apps/web/src/routes/WorkspacePage.tsx`
- Modify: `apps/web/src/routes/WorkspacePage.test.tsx`

**Interfaces:**
- Direct-start project receives `createSeedContext("", now)` or an explicit `startingMode` seed label
- Workspace never calls a newly created project “旧项目”

- [x] **Step 1: Write failing direct-start test**

Click “直接开始写” and assert the persisted project has `creationContext.stage === "seed"` and `seed` is a user-facing “尚无种子，直接起句” marker rather than missing.

- [x] **Step 2: Run test and verify failure**

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/brief/briefFlow.test.tsx
```

Expected: FAIL because direct-start currently omits `creationContext`.

- [x] **Step 3: Implement seed context for direct start**

Create the context before persistence and pass it to `createProject`. Update workspace heading logic so a context with the direct-start marker displays “从第一句开始”，while truly context-less persisted projects retain the legacy fallback.

- [x] **Step 4: Verify task 5**

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/brief/briefFlow.test.tsx src/routes/WorkspacePage.test.tsx
pnpm --filter @zhuoju/web typecheck
```

Expected: all commands exit `0`.

---

### Task 6: 真实 Edge 验收本阶段

**Files:**
- Modify: `docs/audit/2026-11-22-edge-completeness-round.md`
- Add screenshots: `docs/audit/2026-11-22-round/10-workspace-sidebar.png`
- Add screenshots: `docs/audit/2026-11-22-round/11-context-edited-ai.png`

**Interfaces:**
- Uses live Web `http://127.0.0.1:5173`
- Uses live API and user-configured DeepSeek without exposing the key

- [ ] **Step 1: Run all automated gates**

```powershell
pnpm verify
```

Expected: exit `0`; external blockers remain explicit.

- [ ] **Step 2: Execute the Edge journey**

1. Start with the seed “深秋夜雨，旧渡口没有船，只剩一盏将熄的灯，和仍在等归人的我。”
2. Answer the two AI questions and choose “以灯为眼，物我同守”.
3. Enter the workspace; verify the context is a visible side column and the first poem input is in the initial viewport.
4. Edit the brief theme, audience and notes.
5. Change one answered question and select another direction.
6. Request local candidates and a critique.
7. Verify requests use the edited values and old results become stale.
8. Refresh and verify every edit persists.

- [ ] **Step 3: Capture and inspect evidence**

Save the two named screenshots, inspect both files, record viewport, URL, console errors and any limitation. Do not mark the task complete if the console contains an application error.

- [ ] **Step 4: Update evidence**

Write the exact observed results and limitations to `docs/audit/2026-11-22-edge-completeness-round.md`.

