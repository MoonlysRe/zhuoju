# 备份导入与作品出口完整性 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 恢复旧 JSON 时不静默覆盖现有作品，写作结束后可在工作台直接导出可编辑文本、完整 JSON 和带来源的 PNG。

**Architecture:** 备份页先解析并检查 ID 冲突，再让用户选择另存、替换并保留旧版或取消。工作台统一导出对话框直接复用现有 `toText`、`toProjectJson`、`PoemCard`。

**Tech Stack:** React、Dexie repository、Zod import、DOM download、html-to-image、Vitest、Playwright。

**Spec:** `docs/audit/2026-11-22-shellgap-code-audit.md` GAP-04、`docs/audit/2026-11-22-main-journey-completeness.md` P2-04、`docs/audit/2026-11-22-data-settings-export-completeness.md` BACK-01/EXP-01

## Global Constraints

- 纯 JSON 校验失败不能修改现有数据。
- 覆盖同 ID 草稿必须显式确认，并在覆盖前保存可恢复副本。
- 另存副本生成新项目 ID、行 ID、AI 记录 ID和新快照 ID，不能与原项目共享关系 ID。
- 工作台导出的 TXT/JSON/PNG 必须对应用户当前看到的项目。
- 来源声明不自动改写正文。
- 保留未提交修改，不提交、不推送。

---

### Task 1: 同 ID JSON 导入冲突

**Files:**
- Modify: `apps/web/src/features/settings/BackupPanel.tsx`
- Add: `apps/web/src/features/settings/BackupPanel.test.tsx`
- Modify: `apps/web/src/features/export/importProjectJson.ts`
- Modify: `apps/web/src/features/export/export.test.ts`

**Interfaces:**
- Produces `cloneProjectWithNewIds(project, now): PoemProject`
- Import state: `{ project, fileName } | null`
- Conflict actions: `另存为副本`, `替换并保留旧版`, `取消`

**Steps:**

- [ ] Write failing clone test: every project/line/snapshot/AI record ID changes; source spans and adoptedAiRecords point to the cloned AI records.
- [ ] Write failing UI test: importing an existing project ID shows a conflict dialog and performs no `saveProject` before user choice.
- [ ] Run:

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/export/export.test.ts src/features/settings/BackupPanel.test.tsx
```

Expected: FAIL because current import saves immediately and has no conflict UI.

- [ ] Implement deep ID remapping for “另存为副本”; remap `lineId`, `aiRecordId`, span IDs and snapshot references consistently.
- [ ] For “替换并保留旧版”, call `repository.restoreProject`-style snapshot creation or save the current project into the trash table before replacing.
- [ ] Verify task 1 with focused tests and typecheck.

---

### Task 2: 工作台统一导出

**Files:**
- Modify: `apps/web/src/features/export/ExportDialog.tsx`
- Modify: `apps/web/src/features/export/export.test.ts`
- Modify: `apps/web/src/routes/WorkspacePage.tsx`
- Modify: `apps/web/tests/e2e/export.spec.ts`

**Interfaces:**
- `ExportDialog` receives the current `PoemProject`
- Three buttons: `导出文本`, `导出完整 JSON`, `生成 PNG 诗笺`
- Workbench button label: `导出作品`

**Steps:**

- [ ] Write failing component test: dialog shows all three exports and triggers the expected download filenames.
- [ ] Update Playwright test to start from workspace and download all three formats.
- [ ] Run:

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/export/export.test.ts
pnpm test:e2e -- apps/web/tests/e2e/export.spec.ts
```

Expected: FAIL because workspace export only offers PNG.

- [ ] Implement direct TXT/JSON downloads using existing serializers and preserve PNG generation.
- [ ] Verify task 2 with focused tests, typecheck, and Playwright export spec.

---

### Task 3: TXT/PNG 逐句来源档案

**Files:**
- Modify: `apps/web/src/features/export/toText.ts`
- Modify: `apps/web/src/features/export/PoemCard.tsx`
- Modify: `apps/web/src/features/export/PoemCard.test.tsx`
- Modify: `apps/web/src/features/export/export.test.ts`

**Interfaces:**
- Build one shared `buildSourceArchive(project)` used by TXT and PNG.
- Each entry includes line number, range, author/title/dynasty, source tier, URL, retrievedAt, original text and data version.

**Steps:**

- [ ] Write failing archive test with two source spans on different lines; expect two entries and correct line numbers/ranges.
- [ ] Write failing TXT test and PNG DOM test: author, title, dynasty, URL, retrievedAt and data version are visible.
- [ ] Run:

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/export/PoemCard.test.tsx src/features/export/export.test.ts
```

Expected: FAIL because current TXT/PNG aggregate sources without per-line range/meta.

- [ ] Implement the shared archive and render a numbered source appendix. Keep image layout responsive and testable.
- [ ] Verify task 3 with focused tests and build.

