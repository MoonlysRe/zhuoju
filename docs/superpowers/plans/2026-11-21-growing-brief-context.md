# Growing Brief and Creation Context Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the old linear “confirm brief” screen with a seed-to-skeleton creation studio that uses AI understanding and preserves the resulting creative context in the workspace.

**Architecture:** Add an optional, versioned `creationContext` to the local `PoemProject`. Reuse the existing `/v1/brief` endpoint for AI routes and form suggestions, generate deterministic questions/skeleton locally, and supplement corpus lines through `/v1/similarity`. Render one shared context component in creation and in the workspace.

**Tech Stack:** React 19, TypeScript, Zod, IndexedDB repository, FastAPI `/v1/brief` and `/v1/similarity`, Vitest, Testing Library, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-21-growing-creation-context-design.md`

## Global Constraints

- Seeds, vernacular paragraphs, partial drafts, and complete drafts can all enter the flow.
- AI never writes final poem lines in the brief/intake phase.
- User statements and AI suggestions remain visibly separate.
- Related ancient lines, allusion candidates, web clues, and AI associations use distinct labels.
- No generated material enters poem text automatically.
- Existing projects without `creationContext` remain readable and editable.
- Preserve the dirty worktree; do not commit without explicit user approval.

---

### Task 1: Versioned Creation Context Domain

**Files:**
- Modify: `packages/poetry-core/src/types.ts`
- Modify: `packages/poetry-core/src/schema.ts`
- Modify: `packages/poetry-core/src/forms.ts`
- Test: `packages/poetry-core/tests/creation-context.test.ts`

**Interfaces:**

```ts
export type CreationStage = "seed" | "intent" | "skeleton" | "partial" | "full";

export interface CreationQuestion {
  id: string;
  prompt: string;
  options: string[];
  whyItMatters: string;
  status: "pending" | "answered" | "skipped";
  answer?: string;
  origin: "ai" | "user";
  basisRevision: number;
}

export interface CreationDirection {
  id: string;
  title: string;
  structure: string;
  materialDirections: string[];
  risk: string;
  status: "suggested" | "selected" | "rejected";
  origin: "ai" | "user";
  basisRevision: number;
}

export interface CreationReference {
  id: string;
  kind: "corpus_line" | "allusion_candidate" | "web_evidence" | "ai_association";
  text: string;
  sourceName: string;
  sourceUrl?: string;
  sourceTier: "primary" | "secondary" | "web" | "ai_association";
  status: "suggested" | "pinned" | "rejected";
}

export interface CreationSkeletonSlot {
  id: string;
  role: string;
  purpose: string;
  materialDirection?: string;
  selected: boolean;
}

export interface CreationContext {
  schemaVersion: 1;
  stage: CreationStage;
  seed: string;
  questions: CreationQuestion[];
  directions: CreationDirection[];
  skeleton: CreationSkeletonSlot[];
  references: CreationReference[];
  revision: number;
  updatedAt: string;
}
```

- [ ] **Step 1: Write a failing round-trip test**

Create a project with `creationContext.stage === "skeleton"`, parse it through `PoemProjectSchema`, and assert the context survives unchanged.

- [ ] **Step 2: Confirm RED**

Run: `pnpm --filter @zhuoju/poetry-core test -- --run tests/creation-context.test.ts`

Expected: schema rejects the unknown `creationContext`.

- [ ] **Step 3: Add the types and schema**

Make `creationContext` optional on `PoemProject` and add a strict Zod schema with duplicate-id refinements. Add `creationContext?: CreationContext` to `CreateBlankProjectInput` and include it in `createBlankProject`.

- [ ] **Step 4: Prove legacy compatibility**

Add:

```ts
expect(PoemProjectSchema.parse(createBlankProject())).not.toHaveProperty("creationContext");
```

- [ ] **Step 5: Verify**

Run: `pnpm --filter @zhuoju/poetry-core test -- --run`

Expected: all Core tests pass.

### Task 2: Deterministic Context Builder

**Files:**
- Create: `apps/web/src/features/brief/creationContext.ts`
- Create: `apps/web/src/features/brief/creationContext.test.ts`

**Interfaces:**

```ts
export interface BriefRouteLike {
  kind: "safe" | "novel" | "contrarian";
  title: string;
  structure: string;
  materialDirections: string[];
  risk: string;
}

export function createSeedContext(seed: string, now: string): CreationContext;
export function applyBriefRoutes(
  context: CreationContext,
  routes: BriefRouteLike[],
  now: string
): CreationContext;
export function selectDirection(
  context: CreationContext,
  directionId: string,
  form: Form | null,
  now: string
): CreationContext;
```

- [ ] **Step 1: Write failing tests**

Assert that “孤灯” creates:

- stage `seed`;
- one key direction question with three options;
- no fake source citations;
- three local fallback routes if AI fails;
- a `起/承/转/合` skeleton after selecting a route for 绝句;
- `首联/颔联/颈联/尾联` for 律诗.

- [ ] **Step 2: Confirm RED**

Run: `pnpm --filter @zhuoju/web test -- --run src/features/brief/creationContext.test.ts`

Expected: module missing.

- [ ] **Step 3: Implement deterministic builders**

Generate stable IDs from `crypto.randomUUID()`, increment revision on each mutation, and preserve raw seed text. Local fallback routes must be visibly labeled as AI/assistant suggestions, never as historical facts.

- [ ] **Step 4: Verify**

Run the focused test, then typecheck.

### Task 3: AI-Enhanced Creation Studio

**Files:**
- Modify: `apps/web/src/features/brief/HomeComposer.tsx`
- Create: `apps/web/src/features/brief/CreationContextPanel.tsx`
- Create: `apps/web/src/features/brief/CreationContextPanel.test.tsx`
- Modify: `apps/web/src/features/brief/briefFlow.test.tsx`
- Modify: `apps/web/src/styles/global.css`

**Interfaces:**

```ts
interface CreationContextPanelProps {
  context: CreationContext;
  interactive?: boolean;
  onAnswerQuestion?: (questionId: string, answer: string) => void;
  onSelectDirection?: (directionId: string) => void;
}
```

AI response reused from `/v1/brief`:

```ts
interface BriefApiData {
  brief: CreationBrief;
  suggestedForm: Form | null;
  formReason: string;
  routes: BriefRouteLike[];
  evidenceIds: string[];
}
```

- [ ] **Step 1: Write failing flow tests**

Mock `/v1/brief` for input “孤灯” and assert:

- local understanding appears immediately;
- the key question appears;
- exactly three direction cards appear after the response;
- selecting a direction reveals a skeleton;
- the generated `PoemProject` contains `creationContext`.

- [ ] **Step 2: Confirm RED**

Run: `pnpm --filter @zhuoju/web test -- --run src/features/brief/briefFlow.test.tsx`

Expected: the old confirmation screen has no context cards.

- [ ] **Step 3: Replace the confirmation hierarchy**

The new order is:

1. “我正在理解你的种子” plus raw input quote.
2. Key direction question with selectable options.
3. Three editable/selectable directions.
4. Skeleton preview.
5. References grouped by evidence type.
6. Existing editable brief fields inside a collapsed “编辑简报字段” section.
7. Existing import preview.

- [ ] **Step 4: Load AI without blocking local understanding**

`prepareBrief()` must produce the local context synchronously. Then call `/v1/brief`; success replaces route suggestions, failure preserves the local fallback and shows a non-blocking warning.

- [ ] **Step 5: Create the project with context**

Pass `creationContext` into `repository.createProject`. If draft lines are imported, stage becomes `partial`; otherwise selecting a direction sets `skeleton`.

- [ ] **Step 6: Verify**

Run focused brief tests and full Web tests.

### Task 4: Local Corpus and Association References

**Files:**
- Modify: `apps/web/src/features/brief/HomeComposer.tsx`
- Modify: `apps/web/src/features/brief/creationContext.ts`
- Modify: `apps/web/src/features/brief/creationContext.test.ts`
- Modify: `apps/web/src/features/brief/briefFlow.test.tsx`

**Interfaces:**

```ts
export function addCorpusReferences(
  context: CreationContext,
  lineText: string,
  matches: Array<{
    source: {
      id: string;
      lineText: string;
      title: string;
      author: string;
      dynasty: string;
      sourceName: string;
      sourceUrl?: string;
    };
  }>,
  now: string
): CreationContext;
```

- [ ] **Step 1: Write failing reference tests**

For imported lines, mock `/v1/similarity` and assert `kind === "corpus_line"` and `sourceTier === "secondary"`. For route `materialDirections`, assert `kind === "ai_association"` and `sourceTier === "ai_association"`.

- [ ] **Step 2: Confirm RED and implement**

Run focused tests, then add at most two corpus references per checked line and at most three AI association references total.

- [ ] **Step 3: Verify**

Assert the UI shows distinct labels:

- `本地古句 · 二手材料`
- `AI 联想 · 非历史证据`

### Task 5: Workspace Context Sidebar

**Files:**
- Modify: `apps/web/src/routes/WorkspacePage.tsx`
- Modify: `apps/web/src/routes/WorkspacePage.test.tsx`
- Modify: `apps/web/src/features/editor/WorkspaceLayout.tsx`
- Reuse: `apps/web/src/features/brief/CreationContextPanel.tsx`
- Modify: `apps/web/src/styles/global.css`

**Interfaces:**
- Consumes `project.creationContext?: CreationContext`
- Produces a persistent, collapsible context panel with stage, confirmed question answers, selected direction, skeleton, and references.

- [ ] **Step 1: Write the failing workspace test**

Render a project with a skeleton context and assert the heading “创作上下文”, stage “骨架”, selected direction, four skeleton slots, and reference labels are visible.

- [ ] **Step 2: Confirm RED**

Run: `pnpm --filter @zhuoju/web test -- --run src/routes/WorkspacePage.test.tsx`

Expected: no creation-context panel.

- [ ] **Step 3: Integrate the panel**

Keep the existing brief editor as a secondary disclosure. Show the new context panel above it. Legacy projects without context use a compact fallback built from `project.brief`.

- [ ] **Step 4: Verify the full sequence**

Run:

```powershell
pnpm --filter @zhuoju/poetry-core test -- --run
pnpm --filter @zhuoju/web test -- --run
pnpm --filter @zhuoju/web typecheck
pnpm --filter @zhuoju/web lint
pnpm build
```

### Task 6: Real Edge Acceptance

**Files:**
- Modify: `docs/audit/2026-11-21-edge-manual-acceptance.md`
- Modify: `docs/execution-status.md`
- Modify: `docs/test-report.md`

- [ ] **Step 1: Run `pnpm verify`**

Expected: exit `0`; external blockers may remain.

- [ ] **Step 2: In Microsoft Edge, test**

1. “孤灯” seed.
2. Key question options.
3. AI directions and form suggestion.
4. Direction selection and skeleton.
5. AI association/local corpus distinction.
6. Create project and see the same context in workspace.
7. Refresh and confirm persistence.
8. Reopen an old project and confirm legacy fallback.

- [ ] **Step 3: Record evidence**

Capture the creation studio and workspace context panel. Document any remaining gaps.

## Explicitly Deferred

- Automatic whole-draft reanalysis.
- Full five-stage editing of every context field in the background.
- Web search evidence inside the creation studio unless the user explicitly triggers it.
- Historical data-pack resolution by project version.
