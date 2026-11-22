# User-Centered Writing Loop Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:test-driven-development while executing each task.

**Goal:** Make the first end-to-end writing session safer, easier to resume, and easier to understand.

**Architecture:** Keep poem data local-first. Add a workspace command history layer around the existing React state, surface project recency on the home page, collapse secondary tools, and move optional AI results into a focused drawer.

**Tech Stack:** React, TypeScript, React Router, IndexedDB repository, Vitest, Testing Library, Playwright.

**Spec:** User feedback in this conversation on 2026-11-21.

**Status (2026-11-21):** Foundational writing-loop items are implemented and verified. Remaining experience work is tracked in `docs/audit/2026-11-21-edge-optimization-backlog.md` and the growing-context program plan.

## Global Constraints

- No accounts, cloud drafts, community, favorites, or public work pages.
- AI never auto-inserts text or changes locked content.
- Editing remains desktop-only below 960px as defined by the existing product.
- Grammar and meter warnings never block saving or export.
- Preserve existing user changes in the dirty worktree.
- Do not commit without explicit user approval.

---

### Task 1: Reversible Writing Loop

**Files:**
- Modify: `apps/web/src/routes/WorkspacePage.tsx`
- Create: `apps/web/src/features/editor/WorkspaceStatusBar.tsx`
- Test: `apps/web/src/routes/WorkspacePage.test.tsx`
- Test: `apps/web/src/features/editor/WorkspaceStatusBar.test.tsx`

**Interfaces:**
- Produces: `WorkspaceStatusBar` props: `canUndo`, `canRedo`, `saveStatus`, `onUndo`, `onRedo`, `onRestoreSnapshot`, `hasSnapshot`.

- [ ] Write a failing test that edits a line, presses Undo, and restores the previous text.
- [ ] Write a failing test that Redo restores the edited text.
- [ ] Write a failing test that shows “正在保存” and then “已保存到本地”.
- [ ] Run the focused tests and confirm RED.
- [ ] Add bounded project history and update every project mutation through one commit function.
- [ ] Add the status bar and keyboard shortcuts.
- [ ] Run focused and full web tests.

### Task 2: Continue Recent Drafts

**Files:**
- Modify: `apps/web/src/features/brief/HomeComposer.tsx`
- Modify: `apps/web/src/styles/global.css`
- Test: `apps/web/src/features/brief/briefFlow.test.tsx`

**Interfaces:**
- Consumes: `ProjectRepositoryPort.listProjects()` returning summaries ordered by `updatedAt`.
- Produces: a home “继续写作” section with links to `/workspace/:id`.

- [ ] Write a failing test with two repository summaries that expects the newest title and “继续写作” link.
- [ ] Run the focused test and confirm RED.
- [ ] Load recent projects on the home page and render up to three links.
- [ ] Render a stable empty/loading state.
- [ ] Run focused and full web tests.

### Task 3: Compact Workspace

**Files:**
- Modify: `apps/web/src/routes/WorkspacePage.tsx`
- Modify: `apps/web/src/styles/global.css`
- Test: `apps/web/src/routes/WorkspacePage.test.tsx`

**Interfaces:**
- Produces: a collapsed-by-default brief `details` section that still exposes form and save actions when opened.

- [ ] Write a failing test that the brief starts collapsed and can be expanded.
- [ ] Run the focused test and confirm RED.
- [ ] Replace the brief sidebar body with an accessible disclosure.
- [ ] Reduce workspace title spacing and remove the standalone project ID line.
- [ ] Run focused and full web tests.

### Task 4: AI Result Drawer

**Files:**
- Modify: `apps/web/src/routes/WorkspacePage.tsx`
- Modify: `apps/web/src/features/ai/WorkspaceAiPanel.tsx`
- Modify: `apps/web/src/styles/global.css`
- Test: `apps/web/src/routes/WorkspacePage.test.tsx`

**Interfaces:**
- Produces: `WorkspaceAiPanel` props `open: boolean`, `onClose: () => void`.

- [ ] Write a failing test that AI results are hidden by default and appear after opening “AI 助手”.
- [ ] Run the focused test and confirm RED.
- [ ] Render AI as a fixed, closable drawer and keep the workspace in two columns.
- [ ] Make candidate and critique grids single-column inside the drawer.
- [ ] Run focused and full web tests.

### Task 5: AI Progress and Cancellation

**Files:**
- Modify: `apps/web/src/features/ai/WorkspaceAiPanel.tsx`
- Test: `apps/web/src/features/ai/WorkspaceAiPanel.test.tsx`

**Interfaces:**
- Produces: `loadingAction: "candidates" | "drafts" | "critique" | null`.

- [ ] Write a failing test that the action button changes to a specific loading label.
- [ ] Write a failing test that “取消请求” aborts the pending fetch and restores controls.
- [ ] Run focused tests and confirm RED.
- [ ] Add `AbortController`, elapsed-time text, cancellation, and `aria-live` status.
- [ ] Run focused and full web tests.

### Task 6: Direct Start and Lock Guidance

**Files:**
- Modify: `apps/web/src/features/brief/HomeComposer.tsx`
- Modify: `apps/web/src/features/editor/LockToolbar.tsx`
- Modify: `apps/web/src/styles/global.css`
- Test: `apps/web/src/features/brief/briefFlow.test.tsx`
- Test: `apps/web/src/features/editor/LockToolbar.test.tsx`

**Interfaces:**
- Produces: a direct blank-start control that creates a qijue project without requiring a brief.
- Produces: persistent lock guidance explaining that lock limits AI rather than permanent user edits.

- [ ] Write a failing test that “直接开始写” creates and navigates to a qijue project.
- [ ] Write a failing test that selecting a qijue form is visible before creation.
- [ ] Run focused tests and confirm RED.
- [ ] Add direct-start controls and create the project through the repository.
- [ ] Add lock guidance near existing lock ranges.
- [ ] Run focused and full web tests.

## Final Verification

- [ ] `pnpm --filter @zhuoju/web test -- --run`
- [ ] `pnpm --filter @zhuoju/web typecheck`
- [ ] `pnpm --filter @zhuoju/web lint`
- [ ] `pnpm build`
- [ ] `pnpm test:e2e`
- [ ] Manual browser pass at 1440px and 1024px.
