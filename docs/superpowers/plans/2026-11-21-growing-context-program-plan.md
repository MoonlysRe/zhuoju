# Growing Creation Context Program Plan

> **For agentic workers:** Execute the gates in order. Phase A has a detailed TDD plan in `docs/superpowers/plans/2026-11-21-writing-flow-hardening.md`; later phases become executable only after the preceding gate is recorded as passed.

**Goal:** Turn the current local-first poetry editor into a user-centered creation system that grows from a seed to a finished poem while preserving user authority and local data ownership.

**Architecture:** Add a local `CreationContext` above existing `PoemProject` data, connect it to AI draft intake and reference retrieval, expose it through a dynamic workspace sidebar, and recompute whole-context understanding from versioned content snapshots. Keep canonical draft data in IndexedDB and never persist drafts or prompts on the server.

**Tech Stack:** React 19, TypeScript, React Router, Dexie/IndexedDB, Zod, Vitest, Testing Library, Playwright, FastAPI, DeepSeek backend proxy, Web Worker search.

**Spec:** `docs/superpowers/specs/2026-11-21-growing-creation-context-design.md`

## Global Constraints

- Editing remains desktop-only below 960px, but the read-only route must render the poem.
- Support only `wujue`, `qijue`, `wulv`, `qilv` and `pingshui`, `xinyun`, `tongyun`.
- No accounts, cloud drafts, community, favorites, or public work pages.
- AI never auto-inserts text or changes locked content.
- AI suggestions and user-confirmed facts are stored separately.
- Browser clients never receive, store, or submit DeepSeek keys.
- Server persistence of drafts, keys, prompts, and unused AI output is forbidden.
- Grammar and meter warnings never block saving or export.
- Preserve existing dirty-worktree changes and do not commit without explicit user approval.
- PostgreSQL, pgvector, formal allusion curation, and production deployment stay outside this program.

---

## 1. Delivery Gates

### Gate A: Correctness Foundation

**Detailed plan:** `docs/superpowers/plans/2026-11-21-writing-flow-hardening.md`

**Objective:** Make the existing writing loop safe enough for a larger context system.

**Deliverables:**

- Similarity results are bound to `lineId`, line text, and context revision.
- A no-form draft can start writing without leaving the workspace.
- All local drafts are openable and manageable.
- Common Chinese punctuation imports a complete poem without truncation.
- Compact read-only mode renders poem content.
- Offline-pack update works in a real browser context.
- Lint, API tests, web tests, E2E, typecheck, build, and `pnpm verify` are green.

**Exit evidence:**

- Regression tests named in the detailed plan pass.
- `pnpm verify` exits zero.
- `docs/execution-status.md` records the gate result.

**Stop rule:** Do not add `CreationContext` storage before this gate passes. Otherwise new intelligence can continue operating on corrupt or disconnected line state.

### Gate B: Local Creation Context

**Objective:** Persist and evolve a creation context before a full poem exists.

**Core output:**

```ts
type CreationStage = "seed" | "intent" | "skeleton" | "partial" | "full";

interface SuggestedQuestion {
  prompt: string;
  options: string[];
  whyItMatters: string;
}

interface CreationQuestion extends SuggestedQuestion {
  id: string;
  status: "pending" | "answered" | "skipped";
  answer: string | null;
  origin: "ai" | "user";
  basisRevision: number;
}

interface CreationDirection {
  id: string;
  title: string;
  structure: string;
  materialDirections: string[];
  risk: string;
  status: "suggested" | "selected" | "rejected";
  basisRevision: number;
}

interface ContextIntent {
  theme: string | null;
  scene: string | null;
  speaker: string | null;
  conflict: string | null;
  emotion: string | null;
  mustInclude: string[];
  forbidden: string[];
}

interface SkeletonSlot {
  id: string;
  role: string;
  purpose: string;
  materialDirection: string | null;
  selected: boolean;
}

interface ContextReference {
  id: string;
  kind: "corpus_line" | "allusion_candidate" | "web_evidence" | "ai_association";
  sourceName: string;
  sourceUrl?: string;
  sourceTier: "primary" | "secondary" | "web" | "ai_association";
  status: "suggested" | "pinned" | "rejected";
}

interface CreationContext {
  schemaVersion: 1;
  id: string;
  projectId?: string;
  stage: CreationStage;
  seed: string;
  draftLines: string[];
  questions: CreationQuestion[];
  directions: CreationDirection[];
  intent: ContextIntent;
  skeleton: SkeletonSlot[];
  references: ContextReference[];
  revision: number;
  createdAt: string;
  updatedAt: string;
}
```

**Storage boundary:**

- `CreationContext` is a local domain object.
- IndexedDB moves to version 2 with additive `contexts` and `analysisSnapshots` tables.
- Existing `projects` and `snapshots` records remain untouched.
- Project and context are linked by `projectId`, but a context may exist before a project.

**Required behaviors:**

- Create a context from one word and reopen it after refresh.
- Preserve user input separately from AI interpretations.
- Mark questions as answered, skipped, or pending.
- Attach the context to a `PoemProject` when one is created.
- Undo, redo, snapshots, export, and import keep context integrity.
- A legacy project without context can open normally.

**Tests:**

- Zod tests for valid/invalid contexts and unknown schema versions.
- Repository tests for create/get/list/save/delete and additive migration.
- Route tests for seed-only and partially structured contexts.
- Snapshot/undo tests proving context revision rollback.

**Exit evidence:**

- A one-word context survives refresh and can later grow into an editable poem.
- Existing projects from the current browser can still be opened.
- No server request is needed to save or restore the context.

### Gate C: AI Draft Intake and References

**Objective:** Let AI understand seed, intent, and supplied draft material without generating the final poem automatically.

**Core output:**

```ts
interface DraftIntakeResult {
  stage: CreationStage;
  extractedTitle?: string;
  extractedLines: Array<{
    text: string;
    sourceStart: number;
    sourceEnd: number;
  }>;
  ignoredText: string[];
  suggestedForm?: Form;
  formReason: string;
  keyQuestion?: SuggestedQuestion;
  optionalQuestions: SuggestedQuestion[];
  directions: CreationDirection[];
  evidenceIds: string[];
  warnings: string[];
}
```

**API boundary:**

- Extend the existing `/v1/brief` contract instead of adding a second competing draft-intake endpoint.
- Keep `routes` as exactly `safe`, `novel`, and `contrarian`.
- Add typed extraction results and questions.
- Validate the response with Pydantic and reject malformed output without changing local context.
- Keep the existing system rule that the model does not write final poem lines.

**Reference behavior:**

- Local keyword and corpus search starts immediately after a stable input is available.
- AI understanding runs in parallel.
- DeepSeek web search is optional and user-triggered.
- References are labeled `corpus_line`, `allusion_candidate`, `web_evidence`, or `ai_association`.
- Only source-bound records can carry a citation.
- AI associations cannot be labeled as historical allusions.

**Tests:**

- Seed, intent paragraph, partial poem, and full poem intake cases.
- Title/instruction separation and Chinese punctuation parsing.
- Assertion that the prompt forbids writing final poem lines.
- Schema rejection for fabricated evidence IDs or malformed line spans.
- UI test that a user must confirm extracted lines, form, and direction.
- Browser E2E that local references appear when AI is unavailable.

**Exit evidence:**

- “孤灯”, a vernacular paragraph, and a four-line poem each produce a stage-appropriate result.
- AI suggestion, local source, web clue, and user-confirmed intent remain visually distinct.
- A failed AI request leaves the local context unchanged.

### Gate D: Dynamic Creation Sidebar

**Objective:** Replace the request-only AI drawer with a persistent, collapsible writing-context sidebar.

**Information hierarchy:**

1. Current stage and current scope.
2. Confirmed user context.
3. AI interpretation and next-step choices.
4. References and source-backed materials.
5. Current-line, current-couplet, and whole-work controls.

**Interaction rules:**

- The sidebar updates immediately from local state.
- It follows the focused line but retains a compact global summary.
- Every AI result is labeled with its target scope and basis revision.
- Actions are limited to pin, reject, add to brief, add reference, or request another option.
- There is no automatic insertion into poem lines.
- Collapsed state is persisted locally.

**Tests:**

- Sidebar shows seed questions before any poem exists.
- Switching lines never retargets actions to another line.
- Whole-work, couplet, and line scopes remain distinguishable.
- Collapse/expand does not lose context state.
- Keyboard and screen-reader labels cover all tabs, cards, and actions.
- Axe reports no critical or serious issue.

**Exit evidence:**

- A user can go from seed to intent to skeleton while keeping the sidebar open.
- The same sidebar provides reference material and local guidance during writing.
- No action can silently modify poem text.

### Gate E: Automatic Whole-Context Analysis

**Objective:** Keep whole-context understanding aligned with every committed user change without visual noise.

**Analysis snapshot:**

```ts
interface AnalysisSnapshot {
  id: string;
  contextId: string;
  basisRevision: number;
  contentHash: string;
  stage: CreationStage;
  summary: string;
  strengths: string[];
  gaps: string[];
  nextQuestions: SuggestedQuestion[];
  suggestions: AnalysisSuggestion[];
  createdAt: string;
}
```

`AnalysisSuggestion` is defined as:

```ts
interface AnalysisSuggestion {
  scope: "whole" | "couplet" | "line";
  targetLineId?: string;
  text: string;
  reason: string;
  evidenceIds: string[];
}
```

**Scheduler rules:**

- Content mutation increments `revision` immediately.
- Composition events do not trigger analysis.
- After `compositionend`, wait 1200 ms of content stability.
- At most one analysis request is active per context.
- A newer request aborts or supersedes the older request.
- A response is applied only when `basisRevision` and `contentHash` match.
- The previous complete analysis remains visible during recomputation.
- No persistent stale badge is shown during normal typing.
- If analysis exceeds 2500 ms, show only “正在同步最新草稿…”.
- A replaced result highlights materially changed sections briefly.
- Undo restores a cached snapshot by `contentHash` when available.

**Privacy rule:**

The first automatic analysis requires explicit consent that the current local draft will be sent to the backend DeepSeek provider. Consent is remembered locally. Turning it off preserves local deterministic features.

**Tests:**

- Fake-timer scheduler tests for composition, debounce, cancellation, and latest-wins semantics.
- Revision and hash mismatch tests proving stale responses are discarded.
- Cache hit test for undo.
- UI test proving normal typing does not flicker stale labels.
- Long-request status test after 2500 ms.
- Failure test proving the draft is unchanged and retry is available.
- Streaming or repeated edit E2E proving no duplicate stale requests.

**Exit evidence:**

- Any committed content change eventually updates whole-context analysis.
- Late responses never overwrite current context.
- The sidebar remains visually stable throughout continuous writing.

### Gate F: Hardening and Release Readiness

**Objective:** Close performance, accessibility, documentation, and data-delivery gaps introduced by Gates B–E.

**Required work:**

- Lazy-load noncritical AI/sidebar modules if the Web bundle remains above 500 kB.
- Verify 90,000-row local corpus memory behavior alongside the context cache.
- Add accessible loading, failure, retry, and stale-response states.
- Update `docs/known-limitations.md`, `docs/execution-status.md`, and `docs/test-report.md`.
- Record source governance and the 48.5 MB data-pack delivery mechanism.
- Run full desktop, compact read-only, keyboard, and offline tests.

**Exit evidence:**

- `pnpm verify` is green.
- The 90,000-row library does not block editing.
- Context cache cannot grow without a bounded eviction policy.
- Documentation describes exactly what is available locally, through AI, and through web search.

---

## 2. Recommended Release Batches

| Batch | Gates | User-visible outcome | Independent rollback point |
| --- | --- | --- | --- |
| 1 | A | Existing editor is safe and drafts are recoverable | Revert correctness fixes without touching context code |
| 2 | B | One-word ideas can be saved and resumed | Remove context route/table while preserving projects |
| 3 | C | AI can structure seed/draft and suggest materials | Disable AI intake and retain local context |
| 4 | D | Persistent creation sidebar is usable | Restore current AI drawer |
| 5 | E | Whole-context analysis stays current | Disable automatic analysis and retain manual analysis |
| 6 | F | Performance, accessibility, and documentation are release-ready | Hold release without losing data |

## 3. Data Migration Policy

- Database upgrades are additive only.
- If the Dexie upgrade fails, the previous database remains usable.
- Context parsing failures never delete a project or raw user input.
- AI-derived snapshots may be evicted; user-authored context may not.
- Context export/import uses a versioned JSON schema.
- A future schema version must be rejected with a visible recovery message rather than coerced silently.

## 4. Context Cache Retention

- Keep the latest three analysis snapshots per context.
- Keep any snapshot explicitly pinned by the user.
- Expire unpinned snapshots after 30 days.
- Never evict user facts, confirmed directions, or selected references.
- Clear cache writes are transactional with context save where possible.

## 5. Security and Privacy Acceptance

- Network inspection shows no API Key in browser storage or requests.
- Automatic-analysis consent is explicit and revocable.
- Server logs contain no poem text, prompt text, question answers, or reference queries.
- AI association cannot be exported with a source tier higher than `ai_association`.
- Web evidence cannot be relabeled as a primary source.
- No draft or context row is added to server-side storage.

## 6. Verification Commands

Run focused tests during each task, then:

```powershell
pnpm --filter @zhuoju/poetry-core test -- --run
pnpm --filter @zhuoju/web test -- --run
pnpm --filter @zhuoju/web typecheck
pnpm --filter @zhuoju/web lint
pnpm build
Push-Location apps/api
..\..\.venv\Scripts\python.exe -m ruff check app tests
..\..\.venv\Scripts\python.exe -m pytest -q
Pop-Location
pnpm test:e2e
pnpm verify
```

Expected: all required tests pass; PostgreSQL integration may remain skipped only when documented as external evidence debt.

## 7. Manual Acceptance Journey

1. Enter only “孤灯”.
2. Answer or skip the key direction questions.
3. Choose a direction and review intent.
4. Accept or edit a skeleton without generating a final poem.
5. Write one line manually.
6. Switch to another line and confirm guidance follows the correct line.
7. Add one local ancient-line reference without inserting it into the poem.
8. Continue editing and confirm the sidebar updates without repeated stale badges.
9. Undo an edit and confirm cached context returns.
10. Close and reopen the browser, then resume the same stage and context.
11. Disable automatic AI analysis and confirm local tools still work.
12. Complete the form and run whole-poem analysis.

## 8. Gate Ownership

Each gate requires:

- implementation review;
- test review;
- product-flow review against the manual acceptance journey;
- explicit user approval before the next gate;
- no Git commit without explicit user approval.
