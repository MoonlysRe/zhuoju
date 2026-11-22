# Experience Optimization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reduce friction in draft discovery, project identity, empty states, AI waiting feedback, and keyboard access without changing the local-first data model.

**Architecture:** Add derived filtering and explicit labels at the UI boundary, introduce a focused project-title editor over the existing autosave command path, distinguish empty drafts from rule violations, and improve long-running AI feedback. Keep all drafts in IndexedDB and keep AI output user-triggered.

**Tech Stack:** React 19, TypeScript, React Router, IndexedDB repository, Vitest, Testing Library, Playwright, Microsoft Edge.

**Spec:** `docs/audit/2026-11-21-edge-optimization-backlog.md` and `docs/superpowers/specs/2026-11-21-growing-creation-context-design.md`

**Completion note (2026-11-21):** Tasks 1–7 were implemented, covered by unit/flow tests, and exercised in real Microsoft Edge. Final `pnpm verify` passed with Web 132 tests, API 94 tests, and Playwright 22/22. Evidence is in `docs/audit/2026-11-21-edge-manual-acceptance.md`.

## Global Constraints

- Editing remains desktop-only below 960px.
- No accounts, cloud drafts, community, favorites, or public pages.
- AI never auto-inserts text or changes locked content.
- Browser clients never receive or store DeepSeek keys.
- Grammar and meter warnings never block saving or export.
- Preserve the dirty worktree and do not commit without explicit user approval.
- A short seed, empty poem, or broad search is not an error.
- All behavior changes use TDD and must be verified in real Microsoft Edge.

---

### Task 1: Draft Discovery and Body-State Filters

**Files:**
- Modify: `apps/web/src/features/drafts/DraftLibrary.tsx`
- Modify: `apps/web/src/features/drafts/DraftLibrary.test.tsx`
- Modify: `apps/web/src/styles/global.css`

**Interfaces:**
- Consumes: `ProjectSummary[]` from `listProjects()`
- Produces: `DraftBodyFilter`, `DraftSort`, and derived `visibleDrafts`

```ts
type DraftBodyFilter = "all" | "with_text" | "without_text";
type DraftSort = "updated_desc" | "title_asc";
```

- [ ] **Step 1: Write failing filter tests**

```tsx
await user.type(screen.getByLabelText("搜索草稿"), "孤灯");
expect(screen.getByText("孤灯")).toBeTruthy();
expect(screen.queryByText("同名诗稿")).toBeNull();

await user.selectOptions(screen.getByLabelText("正文状态"), "without_text");
expect(screen.getByText("显示 1 / 2 份草稿")).toBeTruthy();
```

- [ ] **Step 2: Run the focused test and confirm RED**

Run: `pnpm --filter @zhuoju/web test -- --run src/features/drafts/DraftLibrary.test.tsx`

Expected: FAIL because the controls do not exist.

- [ ] **Step 3: Add derived filtering**

```tsx
const [search, setSearch] = useState("");
const [bodyFilter, setBodyFilter] = useState<DraftBodyFilter>("all");
const [sort, setSort] = useState<DraftSort>("updated_desc");

const visibleDrafts = useMemo(() => {
  const query = search.trim().toLocaleLowerCase("zh-CN");
  return drafts
    .filter(
      (draft) =>
        !query ||
        draft.title.toLocaleLowerCase("zh-CN").includes(query) ||
        draft.excerpt.toLocaleLowerCase("zh-CN").includes(query)
    )
    .filter((draft) =>
      bodyFilter === "all"
        ? true
        : bodyFilter === "with_text"
          ? draft.excerpt !== "还没有正文"
          : draft.excerpt === "还没有正文"
    )
    .sort((left, right) =>
      sort === "title_asc"
        ? left.title.localeCompare(right.title, "zh-CN")
        : right.updatedAt.localeCompare(left.updatedAt)
    );
}, [bodyFilter, drafts, search, sort]);
```

- [ ] **Step 4: Render the discovery toolbar**

Add labeled controls:

```tsx
<fieldset className="draft-library-filters">
  <legend>查找草稿</legend>
  <label>搜索草稿<input value={search} onChange={(event) => setSearch(event.target.value)} /></label>
  <label>正文状态<select value={bodyFilter} onChange={(event) => setBodyFilter(event.target.value as DraftBodyFilter)}>
    <option value="all">全部</option>
    <option value="with_text">有正文</option>
    <option value="without_text">无正文</option>
  </select></label>
  <label>排序<select value={sort} onChange={(event) => setSort(event.target.value as DraftSort)}>
    <option value="updated_desc">最近修改</option>
    <option value="title_asc">标题</option>
  </select></label>
</fieldset>
<p role="status">显示 {visibleDrafts.length} / {drafts.length} 份草稿</p>
```

When the derived list is empty but source drafts are not, show “没有符合条件的草稿” and a “清除筛选” action. Map `visibleDrafts`, not `drafts`.

- [ ] **Step 5: Verify**

Run: `pnpm --filter @zhuoju/web test -- --run src/features/drafts/DraftLibrary.test.tsx`

Expected: PASS, including the existing rename/delete test.

### Task 2: Complete Delete-Dialog Keyboard Containment

**Files:**
- Modify: `apps/web/src/features/drafts/DraftLibrary.tsx`
- Modify: `apps/web/src/features/drafts/DraftLibrary.test.tsx`

**Interfaces:**
- Consumes: existing `deleteTarget`, `cancelDeleteRef`, `deleteTriggerRef`
- Produces: Tab/Shift+Tab focus loop and inert background while the dialog is open

```ts
interface KeyboardEvent {
  key: string;
  shiftKey: boolean;
}
```

- [ ] **Step 1: Write the failing focus-loop test**

```tsx
const confirmDelete = screen.getByRole("button", { name: "确认删除" });
expect(document.activeElement).toBe(cancelDelete);
await user.tab({ shift: true });
expect(document.activeElement).toBe(confirmDelete);
await user.tab();
expect(document.activeElement).toBe(cancelDelete);
```

- [ ] **Step 2: Confirm RED**

Run: `pnpm --filter @zhuoju/web test -- --run src/features/drafts/DraftLibrary.test.tsx`

Expected: focus escapes the dialog after tabbing.

- [ ] **Step 3: Trap Tab inside the two dialog actions**

```tsx
const buttons = [confirmDeleteRef.current, cancelDeleteRef.current].filter(Boolean);
if (event.key === "Tab" && buttons.length > 0) {
  event.preventDefault();
  const direction = event.shiftKey ? -1 : 1;
  const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
  const next = (index + direction + buttons.length) % buttons.length;
  buttons[next]?.focus();
}
```

- [ ] **Step 4: Make the background inert**

Wrap the normal page content in a container whose `inert` prop/attribute is true while `deleteTarget` exists. Keep the dialog outside that container. Do not hide the page from screen readers while the dialog is active; the dialog itself must remain findable.

- [ ] **Step 5: Verify**

Run: `pnpm --filter @zhuoju/web test -- --run src/features/drafts/DraftLibrary.test.tsx`

Expected: PASS for initial focus, Shift+Tab loop, Tab loop, Escape close, and focus restoration.

### Task 3: Visible and Editable Project Title

**Files:**
- Create: `apps/web/src/features/editor/ProjectTitleEditor.tsx`
- Create: `apps/web/src/features/editor/ProjectTitleEditor.test.tsx`
- Modify: `apps/web/src/routes/WorkspacePage.tsx`
- Modify: `apps/web/src/routes/WorkspacePage.test.tsx`
- Modify: `apps/web/src/styles/global.css`

**Interfaces:**
- Consumes: `project.title`
- Produces: `onSave(title: string): Promise<void>`

```ts
interface ProjectTitleEditorProps {
  title: string;
  onSave: (title: string) => Promise<void>;
}
```

- [ ] **Step 1: Write the failing editor test**

```tsx
render(<ProjectTitleEditor title="秋夜独坐" onSave={onSave} />);
await user.click(screen.getByRole("button", { name: "重命名草稿" }));
await user.clear(screen.getByLabelText("草稿标题"));
await user.type(screen.getByLabelText("草稿标题"), "秋夜等灯");
await user.click(screen.getByRole("button", { name: "保存标题" }));
expect(onSave).toHaveBeenCalledWith("秋夜等灯");
```

- [ ] **Step 2: Confirm RED**

Run: `pnpm --filter @zhuoju/web test -- --run src/features/editor/ProjectTitleEditor.test.tsx`

Expected: FAIL because the component does not exist.

- [ ] **Step 3: Implement the focused inline editor**

Display the project title between the workspace heading and status bar. View mode shows the title plus “重命名草稿”. Edit mode has an input labeled “草稿标题”, “保存标题”, and “取消”. Reject an empty trimmed title with visible guidance.

- [ ] **Step 4: Connect autosave**

```ts
async function updateTitle(title: string): Promise<void> {
  if (!project) return;
  const updated = { ...project, title, updatedAt: new Date().toISOString() };
  commitProject(updated);
  await queueProjectSave(updated, "草稿标题已保存。");
}
```

Render `<ProjectTitleEditor title={project.title} onSave={updateTitle} />`.

- [ ] **Step 5: Verify**

Run: `pnpm --filter @zhuoju/web test -- --run src/features/editor/ProjectTitleEditor.test.tsx src/routes/WorkspacePage.test.tsx`

Expected: PASS and autosave receives the new title.

### Task 4: Empty Draft and Empty Search Guidance

**Files:**
- Modify: `apps/web/src/features/meter/MeterPanel.tsx`
- Modify: `apps/web/src/features/meter/MeterPanel.test.tsx`
- Modify: `apps/web/src/features/evidence/LocalSearchPanel.tsx`
- Create: `apps/web/src/features/evidence/LocalSearchPanel.test.tsx`
- Modify: `apps/web/src/routes/WorkspacePage.tsx`
- Modify: `apps/web/src/styles/global.css`

**Interfaces:**
- `MeterPanel` consumes `emptyDraft: boolean`.
- `LocalSearchPanel` consumes the same `SearchMaterial[]` and produces an explicit idle state.

```ts
function hasSearchCriteria(q: string, dynasty: string, author: string, lineLength: string): boolean {
  return Boolean(q.trim() || dynasty.trim() || author.trim() || lineLength);
}
```

- [ ] **Step 1: Write failing empty-state tests**

```tsx
render(<MeterPanel report={checkPoem(emptyProject)} emptyDraft />);
expect(screen.getByText(/写入第一句后再检查格律/)).toBeTruthy();
expect(screen.queryByText(/需要 7 字，现有 0 字/)).toBeNull();

expect(screen.getByText(/输入关键词，或点击“浏览样例”/)).toBeTruthy();
expect(screen.queryByText(/找到 \\d+ 条材料/)).toBeNull();
```

- [ ] **Step 2: Confirm RED**

Run: `pnpm --filter @zhuoju/web test -- --run src/features/meter/MeterPanel.test.tsx src/features/evidence/LocalSearchPanel.test.tsx`

Expected: both empty-state assertions fail.

- [ ] **Step 3: Add neutral empty-draft meter copy**

In `WorkspacePage`, calculate:

```ts
const emptyDraft = Boolean(project && project.lines.every((line) => !line.text.trim()));
```

When `emptyDraft`, `MeterPanel` shows “诗稿尚未开始。写入第一句后再检查格律。” and does not render the per-line length issue list. Keep the rule disclaimer.

- [ ] **Step 4: Stop searching until the user provides criteria**

When no criteria exist, do not post `SEARCH`, clear results, and show:

```tsx
<div className="search-idle" role="status">
  <p>输入关键词，或点击“浏览样例”查看已安装的本地语句。</p>
  <button onClick={() => setBrowseSamples((value) => value + 1)}>浏览样例</button>
</div>
```

The browse action should explicitly send an empty query with `limit: 20` and label the state “固定顺序样例 20 条”, not “推荐”.

- [ ] **Step 5: Verify**

Run: `pnpm --filter @zhuoju/web test -- --run src/features/meter/MeterPanel.test.tsx src/features/evidence/LocalSearchPanel.test.tsx`

Expected: PASS; filtering still searches and returns results.

### Task 5: User-Readable AI Waiting Stages and SPA Settings Path

**Files:**
- Modify: `apps/web/src/features/ai/WorkspaceAiPanel.tsx`
- Modify: `apps/web/src/features/ai/WorkspaceAiPanel.test.tsx`
- Modify: `apps/web/src/routes/WorkspacePage.tsx`
- Modify: `apps/web/src/routes/SettingsPage.tsx`
- Modify: `apps/web/src/app/router.test.tsx`

**Interfaces:**
- `WorkspaceAiPanel` consumes `onOpenSettings?: () => void`
- Produces elapsed-time copy without claiming server streams
- Settings accepts `?returnTo=/workspace/<id>`

```ts
interface WorkspaceAiPanelProps {
  onOpenSettings?: () => void;
}
```

- [ ] **Step 1: Write the failing waiting-stage test**

```tsx
vi.useFakeTimers();
fireEvent.click(screen.getByRole("button", { name: "请求局部候选" }));
vi.advanceTimersByTime(3_000);
expect(screen.getByText(/DeepSeek 正在生成，已等待 3 秒/)).toBeTruthy();
vi.advanceTimersByTime(7_000);
expect(screen.getByText(/响应较慢，仍可取消/)).toBeTruthy();
```

- [ ] **Step 2: Confirm RED**

Run: `pnpm --filter @zhuoju/web test -- --run src/features/ai/WorkspaceAiPanel.test.tsx`

Expected: FAIL because only a static progress message exists.

- [ ] **Step 3: Add elapsed-time feedback and cleanup**

Start an interval only while `loadingAction !== null`. Reset elapsed seconds when loading completes or aborts. Render:

```tsx
<p role="status" aria-live="polite">
  DeepSeek 正在生成，已等待 {elapsedSeconds} 秒
  {elapsedSeconds >= 10 ? "。响应较慢，仍可取消。" : "。"}
</p>
```

- [ ] **Step 4: Add SPA settings navigation**

In `WorkspacePage`, use `useNavigate()` and pass:

```ts
onOpenSettings={() =>
  navigate(`/settings?returnTo=${encodeURIComponent(`/workspace/${project.id}`)}`)
}
```

In `SettingsPage`, read the `returnTo` search parameter and render “返回工作台” only when it starts with `/workspace/`.

- [ ] **Step 5: Verify**

Run: `pnpm --filter @zhuoju/web test -- --run src/features/ai/WorkspaceAiPanel.test.tsx src/app/router.test.tsx`

Run: `pnpm test:e2e -- apps/web/tests/e2e/deepseek-settings.spec.ts`

Expected: PASS, settings navigation does not full-reload, and the return link points to the source workspace.

### Task 6: Similarity Result Source Structure

**Files:**
- Modify: `apps/web/src/features/editor/SimilarityDialog.tsx`
- Modify: `apps/web/src/features/editor/SimilarityDialog.test.tsx`

**Interfaces:**
- Consumes: `SimilarityMatch.source.dynasty`, `author`, `title`, `sourceName`
- Produces: complete source line in each result card

```tsx
<p>
  {match.source.dynasty || "朝代待核"} · {match.source.author || "未署作者"} ·{" "}
  {match.source.title} · {match.source.sourceName}
</p>
```

- [ ] **Step 1: Write the failing source-structure test**

```tsx
expect(screen.getByText(/宋 · 佚名 · 秋江 · 宋诗钞/)).toBeTruthy();
```

- [ ] **Step 2: Confirm RED and implement the complete source line**

Run: `pnpm --filter @zhuoju/web test -- --run src/features/editor/SimilarityDialog.test.tsx`

Expected before implementation: FAIL. Update the card heading and rerun to PASS.

### Task 7: Full Verification and Real Edge Acceptance

**Files:**
- Modify: `docs/audit/2026-11-21-edge-optimization-backlog.md`
- Modify: `docs/audit/2026-11-21-edge-manual-acceptance.md`
- Modify: `docs/execution-status.md`
- Modify: `docs/known-limitations.md`
- Modify: `docs/test-report.md`

- [ ] **Step 1: Run focused suites after Tasks 1–6**

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/drafts/DraftLibrary.test.tsx src/features/editor/ProjectTitleEditor.test.tsx src/features/meter/MeterPanel.test.tsx src/features/evidence/LocalSearchPanel.test.tsx src/features/ai/WorkspaceAiPanel.test.tsx src/features/editor/SimilarityDialog.test.tsx
```

- [ ] **Step 2: Run the complete gate**

```powershell
pnpm verify
```

Expected: exit `0`; external blockers may remain `BLOCKED_EXTERNAL`.

- [ ] **Step 3: Re-run the user journey in real Edge**

1. Open the 21-draft library and search/rename/filter to a known draft.
2. Rename the selected draft from the workspace title bar and refresh.
3. Open the empty “孤灯” draft and confirm neutral meter guidance.
4. Open the library with empty search and confirm the sample guidance.
5. Open configured DeepSeek, request candidates, observe elapsed feedback, adopt, and confirm stale results disappear.
6. Open the AI settings link and use “返回工作台”.
7. Check a similarity result and confirm dynasty/author/title/source are all visible.
8. Test delete dialog Tab/Shift+Tab trap and Escape.
9. Capture the final Edge screenshot.

- [ ] **Step 4: Record actual evidence and any deferred items**

Do not mark subjective optimization complete from automation alone. Record the actual Edge result and keep unresolved items in the backlog.

## Explicitly Deferred

- Historical data-pack resolution by `project.dataVersion`; it needs the Gate B versioned context model and is not safe to fake with the active pack.
- Remote/cloud/user-account optimizations.
- Streaming model transport; this plan adds truthful elapsed feedback first.
