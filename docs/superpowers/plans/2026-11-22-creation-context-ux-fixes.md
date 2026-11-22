# Creation Context UX Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make creation briefs and context respond truthfully to user changes, reduce decision overload, and remove accessibility and viewport blockers identified in the 2026-11-22 Edge audit.

**Architecture:** Extend the existing creation-context versioning instead of adding a parallel state model. Treat body revision, creation-context revision, and brief edits as analysis dependencies; collapse completed workflow stages; keep the workspace context in its own scroll region; and guard compact routing against transient zero-width browser states.

**Tech Stack:** React 19, TypeScript, Vitest, Zod, Playwright, FastAPI/Pydantic, existing CSS design tokens.

**Spec:** `artifacts/audit/2026-11-22-creation-context/report.md`

## Global Constraints

- Desktop editing remains unavailable below 960 CSS pixels.
- AI never auto-inserts text or changes locked content.
- Existing drafts must remain readable; new optional fields need backward-compatible defaults.
- Preserve all unrelated working-tree changes.
- Run targeted tests during each task; do not run the full suite until a milestone is explicitly requested.
- Do not store API keys, prompts, poetry, or request bodies in logs.

---

### Task 1: Make Global Analysis Depend On Body And Context Versions

**Files:**
- Modify: `packages/poetry-core/src/types.ts`
- Modify: `packages/poetry-core/src/schema.ts`
- Modify: `apps/web/src/features/editor/contextSync.ts`
- Test: `apps/web/src/features/editor/contextSync.test.ts`
- Modify: `apps/web/src/features/brief/CreationContextPanel.tsx`
- Test: `apps/web/src/features/brief/CreationContextPanel.test.tsx`
- Modify: `apps/web/src/features/ai/useWorkspaceAi.ts`
- Modify: `apps/web/src/routes/useWorkspaceOperations.ts`

**Interfaces:**
- Produces: `CreationGlobalAnalysis.basisContextRevision?: number`
- Produces: `getGlobalAnalysisState(context): "unsynced" | "current" | "stale"`
- Produces: `markGlobalAnalysisSynced(context, kind, now, bodyRevision, contextRevision)`
- Produces: `onGlobalAnalysisSynced(kind, bodyRevision, contextRevision)`

- [ ] **Step 1: Write failing version tests**

```ts
it("marks analysis stale after question or direction changes", () => {
  const synced = markGlobalAnalysisSynced(context(), "critique", NOW, 0, 2);
  const changed = answerQuestion(
    synced,
    "question-1",
    "等待与未归",
    LATER
  );
  expect(changed.revision).toBe(3);
  expect(getGlobalAnalysisState(changed)).toBe("stale");
});

it("treats legacy analysis without a context revision as stale", () => {
  const legacy = {
    ...context(),
    globalAnalysis: {
      basisBodyRevision: 0,
      syncedAt: NOW,
      kinds: ["critique"] as const
    }
  };
  expect(getGlobalAnalysisState(legacy)).toBe("stale");
});
```

- [ ] **Step 2: Run the tests and verify they fail**

Run: `pnpm --filter @zhuoju/web test -- contextSync.test.ts`

- [ ] **Step 3: Add the optional schema field and version comparison**

```ts
export interface CreationGlobalAnalysis {
  basisBodyRevision: number;
  basisContextRevision?: number | undefined;
  syncedAt: string;
  kinds: GlobalAnalysisKind[];
}

export function getGlobalAnalysisState(context: CreationContext) {
  const analysis = context.globalAnalysis;
  if (!analysis) return "unsynced";
  return analysis.basisBodyRevision === (context.bodyRevision ?? 0) &&
    analysis.basisContextRevision === context.revision
    ? "current"
    : "stale";
}
```

- [ ] **Step 4: Capture the request's context revision**

In `useWorkspaceAi.ts`, capture `project.creationContext?.revision ?? 0` before requests and pass it through `onGlobalAnalysisSynced`. In `syncGlobalAnalysis`, reject a response whose body or context revision no longer matches the live project.

- [ ] **Step 5: Run targeted tests**

Run: `pnpm --filter @zhuoju/web test -- contextSync.test.ts CreationContextPanel.test.tsx WorkspaceAiPanel.test.tsx`

---

### Task 2: Mark Brief-Derived Context Stale And Offer Re-Evaluation

**Files:**
- Modify: `packages/poetry-core/src/types.ts`
- Modify: `packages/poetry-core/src/schema.ts`
- Modify: `apps/web/src/features/brief/creationContext.ts`
- Test: `apps/web/src/features/brief/creationContext.test.ts`
- Modify: `apps/web/src/features/brief/useCreationComposer.ts`
- Modify: `apps/web/src/features/brief/CreationContextPanel.tsx`
- Test: `apps/web/src/features/brief/CreationContextPanel.test.tsx`
- Test: `apps/web/src/features/brief/briefFlow.test.tsx`
- Modify: `apps/web/src/styles/brief.css`

**Interfaces:**
- Produces: optional `CreationContext.derivedStale?: boolean`
- Produces: `markCreationContextDerivedStale(context, now)`
- Produces: `refreshCreationContext(): Promise<void>` in `useCreationComposer`

- [ ] **Step 1: Write failing stale-state tests**

```ts
it("marks directions and skeleton stale after brief edits", () => {
  const stale = markCreationContextDerivedStale(context(), LATER);
  expect(stale.derivedStale).toBe(true);
  expect(stale.revision).toBe(context().revision + 1);
});

it("shows a re-evaluate action when derived context is stale", () => {
  render(
    <CreationContextPanel
      context={{ ...context(), derivedStale: true }}
      onReevaluate={() => undefined}
    />
  );
  expect(screen.getByText(/需要按新简报重新推演/)).toBeTruthy();
  expect(screen.getByRole("button", { name: "重新推演方向" })).toBeTruthy();
});
```

- [ ] **Step 2: Run tests and verify they fail**

Run: `pnpm --filter @zhuoju/web test -- creationContext.test.ts CreationContextPanel.test.tsx`

- [ ] **Step 3: Implement the stale flag**

`markCreationContextDerivedStale` increments `revision`, sets `updatedAt`, and sets `derivedStale: true`. `applyBriefRoutes` and a successful re-evaluation clear it.

- [ ] **Step 4: Re-evaluate with the edited brief**

Serialize the editable brief fields into a concise request string, call `/v1/brief`, replace questions/routes with `applyBriefRoutes`, and keep the user's edited brief unchanged.

- [ ] **Step 5: Run targeted flow tests**

Run: `pnpm --filter @zhuoju/web test -- briefFlow.test.tsx CreationContextPanel.test.tsx creationContext.test.ts`

---

### Task 3: Turn Brief Confirmation Into A Stage-Focused Flow

**Files:**
- Modify: `apps/web/src/features/brief/BriefConfirmationView.tsx`
- Modify: `apps/web/src/features/brief/CreationContextPanel.tsx`
- Modify: `apps/web/src/styles/brief.css`
- Test: `apps/web/src/features/brief/briefFlow.test.tsx`

**Interfaces:**
- Consumes: `CreationContext.stage`
- Produces: one primary next action based on current stage/form

- [ ] **Step 1: Write a failing action-priority test**

```tsx
it("offers adopt-form-and-continue as the primary action", async () => {
  render(<BriefConfirmationView composer={composerWithQijueSuggestion()} />);
  expect(
    screen.getByRole("button", { name: "采用七绝并进入工作台" })
  ).toBeTruthy();
  expect(
    screen.queryByRole("button", { name: "进入无诗体草稿" })
  ).toBeNull();
});
```

- [ ] **Step 2: Collapse completed stages**

Use `<details>` sections with only the current stage open. Completed questions reduce to one-line summaries; future stages stay hidden.

- [ ] **Step 3: Move the form recommendation into the action area**

If AI suggested a form and none is selected, the primary button adopts it and immediately creates the project.

- [ ] **Step 4: Run the brief flow tests**

Run: `pnpm --filter @zhuoju/web test -- briefFlow.test.tsx`

---

### Task 4: Make The Workspace Context Sidebar Independently Scrollable

**Files:**
- Modify: `apps/web/src/routes/WorkspaceContextSidebar.tsx`
- Modify: `apps/web/src/routes/WorkspacePage.tsx`
- Modify: `apps/web/src/styles/editor.css`
- Test: `apps/web/src/routes/WorkspacePage.test.tsx`

**Interfaces:**
- Consumes: `CreationContextPanel`
- Produces: stable context sidebar viewport with independent scrolling

- [ ] **Step 1: Add a failing structure test**

```tsx
expect(
  screen.getByTestId("workspace-context-scroll")
).toHaveClass("workspace-context-scroll");
```

- [ ] **Step 2: Add the scroll container and sticky summary**

Keep the context title and sync status sticky, while only the detailed sections scroll.

- [ ] **Step 3: Collapse empty and completed sections**

The empty allusion section becomes one line. Confirmed questions collapse to summaries.

- [ ] **Step 4: Run workspace tests**

Run: `pnpm --filter @zhuoju/web test -- WorkspacePage.test.tsx`

---

### Task 5: Fix Selection Semantics, Field Hierarchy, And Default Title

**Files:**
- Modify: `apps/web/src/features/brief/CreationContextPanel.tsx`
- Modify: `apps/web/src/features/brief/BriefEditor.tsx`
- Modify: `apps/web/src/features/brief/useCreationComposer.ts`
- Test: `apps/web/src/features/brief/CreationContextPanel.test.tsx`
- Test: `apps/web/src/features/brief/briefFlow.test.tsx`
- Modify: `apps/web/src/styles/brief.css`

**Interfaces:**
- Produces: `role="radiogroup"` for each exclusive question
- Produces: `defaultProjectTitle(brief): string`

- [ ] **Step 1: Write failing accessibility and title tests**

```tsx
expect(screen.getByRole("radiogroup")).toBeTruthy();
expect(screen.getAllByRole("radio")).toHaveLength(3);
expect(defaultProjectTitle({ ...brief, theme: "年华（长说明）" })).toBe("年华");
```

- [ ] **Step 2: Implement radio semantics and minimum target sizing**

Change question choices to `role="radio"` with `aria-checked`; keep directions as pressed buttons.

- [ ] **Step 3: Group editable fields**

Show theme/form first; move scene and emotion into “补充信息”; place constraints and notes in “高级限制”.

- [ ] **Step 4: Generate concise titles**

Strip parenthetical AI explanation and fall back to the raw seed.

- [ ] **Step 5: Run targeted tests**

Run: `pnpm --filter @zhuoju/web test -- CreationContextPanel.test.tsx briefFlow.test.tsx`

---

### Task 6: Guard The 960px Route From Transient Zero Width

**Files:**
- Modify: `apps/web/src/app/useViewport.ts`
- Test: `apps/web/src/app/router.test.tsx`

- [ ] **Step 1: Write a failing zero-width test**

```ts
expect(isCompactViewportWidth(0)).toBe(false);
expect(isCompactViewportWidth(959)).toBe(true);
expect(isCompactViewportWidth(1440)).toBe(false);
```

- [ ] **Step 2: Implement a pure width predicate**

```ts
export function isCompactViewportWidth(width: number): boolean {
  return width > 0 && width < EDITABLE_MIN_WIDTH;
}
```

- [ ] **Step 3: Run router tests**

Run: `pnpm --filter @zhuoju/web test -- router.test.tsx`

---

### Task 7: Real Edge Acceptance

**Files:**
- Evidence: `artifacts/audit/2026-11-22-creation-context/`

- [ ] **Step 1: Test “年华” end to end**
- [ ] **Step 2: Change the brief theme and confirm stale messaging**
- [ ] **Step 3: Re-evaluate and confirm directions/skeleton refresh**
- [ ] **Step 4: Change an answer after analysis and confirm stale state**
- [ ] **Step 5: Confirm one primary next action and accessible radio semantics**
- [ ] **Step 6: Confirm workspace context scrolls independently at 1440px**
- [ ] **Step 7: Confirm no false read-only redirect during the flow**
