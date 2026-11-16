# 琢句 V1 AI 执行计划（决策完整版）

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` when multiple agents are available, otherwise use `superpowers:executing-plans`. Execute each checkbox in order. AI self-acceptance runs only at milestone nodes K1–K5.

> **给执行代理：** 本文件是实施合同。不得跳读，不得跳过失败任务，不得在未通过关键节点验收时进入下一阶段。

**Goal:** 从零实现“琢句”V1：桌面优先、本地优先、人在回路的中国古典诗词创作 IDE。包含结构化编辑、格律与韵书、材料检索、四级锁定、出处追踪、离线 PWA、用户自带 Key 的 AI 候选与独立初稿、相似度检查、关键快照和完整导出。

**Architecture:** React + TypeScript PWA 负责诗稿、格律、锁定、来源、历史、离线检索和导出；FastAPI 只负责公共语料检索、联网证据和 BYOK 模型代理；PostgreSQL + pgvector 承载公共索引。服务器不持久化诗稿、提示、API Key 或未采用 AI 文本。

**Tech Stack:** Node.js 22.23.2、pnpm 10.9.8、React、TypeScript、Vite、Zustand、Dexie、Zod、TanStack Query、Vitest、Testing Library、Playwright、Python 3.13.5、FastAPI、Pydantic v2、SQLAlchemy 2、Alembic、PostgreSQL 16、pgvector、pytest、Ruff。

**Spec:** [`琢句产品与技术计划.md`](./琢句产品与技术计划.md)

**Execution Root:** `C:\Users\24850\Desktop\人工智能社团\zhuoju`

---

## 0. 执行规则与 AI 自验收

### 0.1 当前环境事实

已检查当前 Windows 环境：

```text
Node.js: 22.23.2
npm:     10.9.8
pnpm:    available through the Codex runtime
Python:  3.13.5
Git:     2.48.1.windows.1
Docker:  not installed
uv:      not installed
global pytest: not installed
```

执行要求：

- JavaScript 依赖统一使用 pnpm。
- Python 依赖统一安装到仓库根目录 `.venv`。
- Docker 不是前端开发和单元测试的前置条件。
- PostgreSQL 集成测试需要 `TEST_DATABASE_URL`；没有时标记 `BLOCKED_EXTERNAL`，不能标记通过。
- 腾讯云实际部署需要云凭据；没有时只完成部署配置和本地构建。
- 所有自动化测试使用 fake LLM 和 fake search server，不消耗真实 Key。

### 0.2 任务级执行循环

每个任务必须执行以下循环：

1. 完整阅读任务文件、接口、验收条件和依赖。
2. 先写失败测试。
3. 运行定向测试并确认失败原因正确。
4. 写最小实现。
5. 运行定向测试直到通过。
6. 运行本任务列出的定向测试；只有改动影响公共契约时，才额外运行受影响范围内的 typecheck、lint 或 build。
7. 检查完整 diff：范围、密钥、吞错、空实现、跳过测试、伪造成功。
8. 按需求清单二次验收，不以“代码看起来对”代替证据。
9. 在 `docs/execution-status.md` 记录任务状态、测试命令和提交哈希。普通任务不生成独立自验收报告。
10. 通过后才提交。

若外部资源不可用，任务状态为 `BLOCKED_EXTERNAL`，记录缺失资源与可复现命令；不得以 mock 冒充线上测试完成。

### 0.3 全部任务状态

状态只允许：

```text
PENDING
IN_PROGRESS
PASS
BLOCKED_EXTERNAL
```

最终 `docs/execution-status.md` 必须列出全部任务和证据路径。

### 0.4 关键自验收节点

除普通任务的必要定向检查外，只在以下五个节点执行全量 AI 自验收：

| 节点 | 时机 | 产出 |
| --- | --- | --- |
| K1 | Task 11 完成后 | `docs/self-acceptance/K1-local-core.md` |
| K2 | Task 15 完成后 | `docs/self-acceptance/K2-offline.md` |
| K3 | Task 21 完成后 | `docs/self-acceptance/K3-retrieval.md` |
| K4 | Task 25 完成后 | `docs/self-acceptance/K4-ai.md` |
| K5 | Task 30 完成后 | `docs/self-acceptance/K5-release.md` |

每个 K 节点必须：

- 运行 lint、typecheck、单元测试、构建和可用 E2E。
- 检查 1440×900、1024×768；存在只读移动页时检查 390×844。
- 检查浏览器控制台没有未处理错误。
- 检查键盘焦点、状态文案、空状态、加载状态和错误状态。
- 进行代码、安全、数据许可和产品边界四项复核。
- 有阻塞缺陷时修复后重跑全部节点，不只重跑失败项。

### 0.5 自验收报告模板

```markdown
# <K 节点> 自验收

## 结论
- 状态：PASS / BLOCKED_EXTERNAL
- 时间：
- 分支：
- 提交：

## 需求覆盖
- 需求：
- 实现：
- 测试：

## 命令
- 命令：
- 退出码：
- 结果：

## 截图
- 1440x900：
- 1024x768：
- 390x844（如适用）：

## 独立复核
- 代码质量：
- 事实与许可：
- 隐私与安全：
- 产品边界：

## 残余风险
- 无
```

任何真实阻塞必须写明缺失资源和恢复步骤。普通测试失败不能写成 `BLOCKED_EXTERNAL`。

---

## 1. 不可违反的产品边界

- 产品名：琢句。
- 只做五绝、七绝、五律、七律。
- 支持平水韵、中华新韵、中华通韵，默认平水韵。
- 无账号、云草稿、社区、评论、收藏、公开作品页、付费和多人协作。
- 桌面浏览器可编辑；小于 960px 只读并提示使用桌面。
- AI 永不自动落字、自动覆盖或自动改题。
- AI 初稿只进入独立对比区，必须逐句采用。
- 支持字、词、句、联四级锁定。
- 支持原创、明示集句、化用、AI 草稿和 AI 后改写。
- 集句改字后自动变为“化用自……”，保留原句和来源。
- 格律错误只警告，不阻止保存或导出。
- 用户必须能区分四种来源：古籍可核实、二手材料、待核实线索、AI 联想。
- AI 联想只能给主题、方向、候选词，不能编造作者、篇名、卷次和伪原文。
- 诗稿和 Key 不进入服务器持久化存储。
- 不新增词曲、移动编辑、AI 标题、收藏或公众作品页。

---

## 2. 固定数据源与许可

| 来源 | 固定提交 | 许可 | 用途 |
| --- | --- | --- | --- |
| `palemoky/chinese-poetry` | `a905560ff0655b5464debd688d3830722cf080d1` | MIT | 唐宋校对话料 |
| `Werneror/Poetry` | `4cfe49c06858e00d15f84d192fe5294295f79689` | MIT | 先秦、汉魏、元、明、清补充语料 |
| `charlesix59/chinese_word_rhyme` | `ff0e9c13fb037c43e0eaa5dc929c0fe4fa2ffb18` | MIT | 平水韵、新韵、通韵等数据 |
| `MonoKelvin/cn-poetry-meter-check` | `75683f3f356d4319543c788fc4cac02ebbab5fb8` | MIT | 格律规则基础 |
| `BAAI/bge-small-zh-v1.5` | `7999e1d3359715c523056ef9478215996d62a620` | MIT | 512 维语义向量 |

禁止进入仓库或构建：

- `rococostudio/Allusion_detection`：仓库没有 LICENSE，只可开发者本机做评测。
- THUNLP-AIPoet 学术专用数据。
- 未记录来源的现代译注、整页抓取内容或无法定位原文的所谓典故。

`cn-poetry-meter-check` 尚未发布到 npm registry，必须固定 GitHub commit 并以本地 workspace 依赖方式引入，不能写一个不存在的 npm 依赖。

---

## 3. 目标目录

```text
zhuoju/
  .gitignore
  .nvmrc
  .editorconfig
  LICENSE
  README.md
  THIRD_PARTY_NOTICES.md
  package.json
  pnpm-workspace.yaml
  tsconfig.base.json
  apps/
    web/
      src/
        app/
        routes/
        features/
          brief/
          editor/
          meter/
          evidence/
          ai/
          history/
          export/
          settings/
        lib/
          api/
          db/
          data/
          telemetry/
        workers/
        styles/
        test/
      tests/
        e2e/
        a11y/
      vite.config.ts
      playwright.config.ts
    api/
      app/
        api/v1/
        db/
        models/
        schemas/
        services/
        providers/
        security/
        prompts/
      migrations/
      tests/
        fixtures/
        integration/
      pyproject.toml
      Dockerfile
  packages/
    poetry-core/
      src/
      tests/
  vendor/
    cn-poetry-meter-check/
  data/
    sources.lock.json
    licenses/
    raw/
    fixtures/
    curated/
    generated/
  scripts/
    fetch_sources.py
    build_corpus.py
    build_embeddings.py
    build_offline_pack.py
    generate_allusion_candidates.py
    verify_allusions.py
    verify_acceptance.py
    verify_sources.py
    tests/
  infra/
    tencent-cloud/
    github-actions/
  docs/
    product-plan.md
    architecture.md
    data-provenance.md
    privacy.md
    deployment.md
    testing.md
    execution-status.md
    self-acceptance/
  artifacts/
    visual/
```

---

## 4. 固定领域契约

在 `packages/poetry-core/src/types.ts` 实现：

```ts
export type Form = "wujue" | "qijue" | "wulv" | "qilv";
export type RhymeBook = "pingshui" | "xinyun" | "tongyun";
export type SkillLevel = "beginner" | "intermediate" | "advanced";
export type SourceTier = "primary" | "secondary" | "web" | "ai_association";
export type LineOrigin =
  | "user"
  | "exact_quote"
  | "adaptation"
  | "ai"
  | "ai_edited";
export type SnapshotReason =
  | "form_change"
  | "rhyme_change"
  | "ai_adoption"
  | "finalize";
export type IssueState = "ok" | "warning" | "uncertain";

export interface TextRange {
  start: number;
  end: number;
}

export interface LockTarget extends TextRange {
  level: "character" | "word" | "line" | "couplet";
}

export interface LineSpan extends TextRange {
  origin: LineOrigin;
  sourceId?: string;
  aiRecordId?: string;
  originalText?: string;
}

export interface PoemLine {
  id: string;
  text: string;
  locks: LockTarget[];
  spans: LineSpan[];
  tonePattern: Array<"ping" | "ze" | "free">;
  rhymeMark: boolean;
}

export interface CreationBrief {
  rawInputs: string[];
  theme?: string;
  scene?: string;
  emotion?: string;
  audience?: string;
  season?: string;
  mustInclude: string[];
  forbidden: string[];
  notes: string;
}

export interface FormConfig {
  type: Form;
  rhymeBook: RhymeBook;
  rhymeGroup?: string;
  firstLineRhymes: boolean;
}

export interface EvidenceItem {
  id: string;
  originalText: string;
  sourceName: string;
  sourceUrl?: string;
  sourceTier: SourceTier;
  retrievedAt?: string;
  isAiSummary: boolean;
  variants?: string[];
  explanation?: string;
}

export interface AiGenerationRecord {
  id: string;
  provider: string;
  model: string;
  promptSnapshot: string;
  generatedAt: string;
  adoptedText: string;
  adoptedLineId: string;
  adoptedRange: LineSpan;
}

export interface ProjectSnapshot {
  id: string;
  reason: SnapshotReason;
  createdAt: string;
  projectHash: string;
  project: PoemProject;
}

export interface PoemProject {
  schemaVersion: 1;
  id: string;
  title: string;
  status: "scratch" | "draft" | "final";
  skillLevel: SkillLevel;
  brief: CreationBrief;
  form: FormConfig | null;
  lines: PoemLine[];
  sourcesUsed: EvidenceItem[];
  snapshots: ProjectSnapshot[];
  adoptedAiRecords: AiGenerationRecord[];
  dataVersion: string;
  coreVersion: string;
  createdAt: string;
  updatedAt: string;
}
```

### 4.1 数据不变量

- `TextRange.end` 为开区间。
- 锁定和来源区间必须落在当前句长度内。
- 字符区间不得重叠。
- `exact_quote` 和 `adaptation` 必须有 `sourceId`。
- `ai` 和 `ai_edited` 必须有 `aiRecordId`。
- 用户改编集句后，区间从 `exact_quote` 变为 `adaptation`。
- `uncertain` 不能被转换成 `ok`。
- AI 联想不能被转换成 `primary` 或 `secondary`。
- 改体、改韵、采用 AI 和定稿前必须保存快照。

---

## 5. 实施任务

### Task 1：初始化独立仓库和项目治理

**Files:**

- Create: `zhuoju/.gitignore`
- Create: `zhuoju/.nvmrc`
- Create: `zhuoju/.editorconfig`
- Create: `zhuoju/LICENSE`
- Create: `zhuoju/README.md`
- Create: `zhuoju/AGENTS.md`
- Create: `zhuoju/package.json`
- Create: `zhuoju/pnpm-workspace.yaml`
- Create: `zhuoju/tsconfig.base.json`
- Create: `zhuoju/docs/product-plan.md`
- Create: `zhuoju/docs/execution-status.md`
- Create: `zhuoju/scripts/verify.ps1`

**Interfaces:**

- `pnpm dev:web`, `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm verify`.
- `docs/execution-status.md` 是唯一任务状态文件。

**Steps:**

- [ ] 创建目录并初始化 Git：

```powershell
New-Item -ItemType Directory -Path 'C:\Users\24850\Desktop\人工智能社团\zhuoju'
Set-Location 'C:\Users\24850\Desktop\人工智能社团\zhuoju'
git init
```

- [ ] `.nvmrc` 写入 `22`。
- [ ] 根 `package.json` 使用 `packageManager: "pnpm@10.9.8"`，至少包含：

```json
{
  "scripts": {
    "dev:web": "pnpm --filter @zhuoju/web dev",
    "build": "pnpm --filter @zhuoju/poetry-core build && pnpm --filter @zhuoju/web build",
    "lint": "pnpm -r lint",
    "typecheck": "pnpm -r typecheck",
    "test": "pnpm -r test",
    "verify": "powershell -ExecutionPolicy Bypass -File scripts/verify.ps1"
  }
}
```

- [ ] `pnpm-workspace.yaml` 包含 `apps/web`、`packages/*`、`vendor/cn-poetry-meter-check`。
- [ ] 复制产品计划为 `docs/product-plan.md`。
- [ ] `AGENTS.md` 写入本文件第 0、1 节的全部硬约束。
- [ ] `.gitignore` 至少忽略：

```gitignore
node_modules/
.venv/
dist/
coverage/
playwright-report/
test-results/
.env
.env.*
!.env.example
data/raw/
data/generated/
*.db
*.sqlite
artifacts/visual/
```

- [ ] 创建 `docs/execution-status.md`，列出 Task 1–30 初始状态 `PENDING`。
- [ ] 创建 `scripts/verify.ps1` 基础骨架；后续任务只能扩展，不能删除已有检查。
- [ ] 验证：

```powershell
git diff --check
Test-Path docs/product-plan.md
Test-Path AGENTS.md
```

Expected: `True`、`True`，无 diff whitespace 错误。

- [ ] 提交：

```powershell
git add .
git commit -m "chore: initialize zhuoju repository"
```

---

### Task 2：建立 Web、Core、API 三工程骨架

**Files:**

- Create: `apps/web/package.json`
- Create: `apps/web/index.html`
- Create: `apps/web/src/main.tsx`
- Create: `apps/web/src/app/App.tsx`
- Create: `packages/poetry-core/package.json`
- Create: `packages/poetry-core/src/index.ts`
- Create: `packages/poetry-core/tests/smoke.test.ts`
- Create: `apps/api/pyproject.toml`
- Create: `apps/api/app/main.py`
- Create: `apps/api/tests/test_health.py`

**Interfaces:**

- Web can import `@zhuoju/poetry-core`.
- `GET /health` returns `{"status":"ok"}`.
- Root tests run across JS workspaces; API tests run through root `.venv`.

**Steps:**

- [ ] Scaffold Vite React TypeScript:

```powershell
pnpm create vite apps/web --template react-ts
```

- [ ] 安装 Web 依赖：

```powershell
pnpm --dir apps/web add react react-dom react-router-dom zustand dexie zod @tanstack/react-query @radix-ui/react-dialog @radix-ui/react-tabs @radix-ui/react-tooltip @radix-ui/react-select @radix-ui/react-popover @radix-ui/react-switch flexsearch
pnpm --dir apps/web add -D typescript vite @vitejs/plugin-react vitest jsdom @testing-library/react @testing-library/user-event fake-indexeddb @types/react @types/react-dom @playwright/test
```

- [ ] 写失败测试：`POETRY_CORE_VERSION === "1.0.0"`。
- [ ] 创建最小 Core export 使测试通过。
- [ ] 创建 Python 环境：

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install --upgrade pip
.\.venv\Scripts\python -m pip install -e ".\apps\api[dev]"
```

- [ ] 写 FastAPI 健康测试，再实现最小 app。
- [ ] 运行：

```powershell
pnpm install
pnpm --filter @zhuoju/poetry-core test -- --run
.\.venv\Scripts\python -m pytest apps/api/tests/test_health.py -q
pnpm typecheck
pnpm build
```

- [ ] 提交：`chore: scaffold web core and api`

---

### Task 3：实现领域类型、Zod Schema 和形式定义

**Files:**

- Create: `packages/poetry-core/src/types.ts`
- Create: `packages/poetry-core/src/schema.ts`
- Create: `packages/poetry-core/src/forms.ts`
- Create: `packages/poetry-core/tests/schema.test.ts`
- Create: `packages/poetry-core/tests/forms.test.ts`

**Interfaces:**

- `PoemProjectSchema`、`PoemLineSchema`、`EvidenceItemSchema`。
- `FORM_LAYOUTS` 固定四种诗体的句数和每句字数。
- `createBlankProject(input)` 生成 scratch 项目。

**Steps:**

- [ ] 写失败测试：合法项目通过；未知 schemaVersion、缺字段、越界区间和重叠 span 被拒绝。
- [ ] 写失败测试：五绝 `4×5`、七绝 `4×7`、五律 `8×5`、七律 `8×7`。
- [ ] 用 Zod 实现 4 节的数据契约和全部不变量。
- [ ] 所有 Schema 必须 `.strict()`，禁止未声明字段穿过。
- [ ] 运行：

```powershell
pnpm --filter @zhuoju/poetry-core test -- --run
pnpm --filter @zhuoju/poetry-core typecheck
```

- [ ] 提交：`feat(core): add strict project schemas`

---

### Task 4：实现 IndexedDB 项目仓库和本地恢复

**Files:**

- Create: `apps/web/src/lib/db/database.ts`
- Create: `apps/web/src/lib/db/projectRepository.ts`
- Create: `apps/web/src/lib/db/migrations.ts`
- Create: `apps/web/src/lib/db/projectRepository.test.ts`

**Interfaces:**

- `createProject(input): Promise<PoemProject>`
- `getProject(id): Promise<PoemProject | null>`
- `listProjects(): Promise<ProjectSummary[]>`
- `saveProject(project): Promise<void>`
- `deleteProject(id): Promise<void>`

**Steps:**

- [ ] 用 `fake-indexeddb` 写失败测试：创建、保存、读取、列表、删除。
- [ ] 写失败测试：损坏记录返回带原因的错误，不返回半合法项目。
- [ ] 使用 Dexie 的两个表：`projects`、`snapshots`。
- [ ] 保存前执行 Zod 校验。
- [ ] 数据库升级失败时保留旧版本，不自动清库。
- [ ] 运行：

```powershell
pnpm --filter @zhuoju/web test -- --run projectRepository
pnpm --filter @zhuoju/web typecheck
```

- [ ] 提交：`feat(storage): add validated indexeddb project repository`

---

### Task 5：实现项目命令、撤销重做和关键快照

**Files:**

- Create: `apps/web/src/features/editor/projectStore.ts`
- Create: `apps/web/src/features/editor/commands.ts`
- Create: `apps/web/src/features/editor/snapshots.ts`
- Create: `apps/web/src/features/editor/projectStore.test.ts`
- Create: `apps/web/src/features/editor/snapshots.test.ts`

**Interfaces:**

- 命令：`replaceLine`、`setLocks`、`changeOrigin`、`adoptAiLine`、`changeForm`、`changeRhyme`、`finalize`。
- `undo()`、`redo()`。
- `snapshot(reason)` 仅用于四种快照原因。

**Steps:**

- [ ] 写失败测试：编辑、撤销、重做、100 步上限。
- [ ] 写失败测试：四种 reason 在动作前保存完整快照。
- [ ] 写失败测试：快照哈希对同一项目稳定。
- [ ] 实现不可变命令，命令包含 apply/invert。
- [ ] 不在每次按键时持久化完整快照。
- [ ] 运行：

```powershell
pnpm --filter @zhuoju/web test -- --run projectStore snapshots
```

- [ ] 提交：`feat(editor): add immutable history and key snapshots`

---

### Task 6：实现应用壳、路由、设计 token 和只读降级

**Files:**

- Create: `apps/web/src/app/router.tsx`
- Create: `apps/web/src/routes/HomePage.tsx`
- Create: `apps/web/src/routes/WorkspacePage.tsx`
- Create: `apps/web/src/routes/LibraryPage.tsx`
- Create: `apps/web/src/routes/SettingsPage.tsx`
- Create: `apps/web/src/routes/ReadOnlyPage.tsx`
- Create: `apps/web/src/styles/tokens.css`
- Create: `apps/web/src/styles/global.css`

**Interfaces:**

- Routes: `/`、`/workspace/:id`、`/library`、`/settings`、`/read-only/:id`。
- 小于 960px 时编辑路由跳转只读页。
- 来源颜色 token 与文案分离，文字标签永远存在。

**Steps:**

- [ ] 写失败测试：五个路由可渲染；小屏进入只读。
- [ ] 建立纸色、墨色、警告、古籍可核实、二手、网页、AI 联想、焦点和错误 token。
- [ ] 建立全局错误边界和 404。
- [ ] 添加页头、主内容、侧栏和底部状态栏的最小布局。
- [ ] 运行：

```powershell
pnpm --filter @zhuoju/web test -- --run
pnpm --filter @zhuoju/web build
```

- [ ] 截图 1440×900 和 1024×768，检查没有横向滚动和遮挡。
- [ ] 提交：`feat(web): add application shell and read-only fallback`

---

### Task 7：实现熟练度选择、统一入口和可编辑创作简报

**Files:**

- Create: `apps/web/src/features/brief/BriefEditor.tsx`
- Create: `apps/web/src/features/brief/SkillSelector.tsx`
- Create: `apps/web/src/features/brief/localBriefParser.ts`
- Create: `apps/web/src/features/brief/HomeComposer.tsx`
- Create: `apps/web/src/features/brief/briefFlow.test.tsx`

**Interfaces:**

- 首次进入只询问一次技能档位，可跳过，默认 beginner。
- `parseBriefLocally(input)` 无网络可用。
- `suggestFormFromDraft(lines)` 返回建议和理由，不自动确认。
- 输入支持题意、短笔记、单句、多句和整首草稿。

**Steps:**

- [ ] 写失败测试：空输入拒绝，文本创建 scratch 项目并保留原始输入。
- [ ] 写失败测试：四条七言建议 qijue，四条五言建议 wujue。
- [ ] 写失败测试：建议诗体需用户确认。
- [ ] 输入后进入工作台，左边显示可编辑创作简报。
- [ ] 简短说明如何选择诗体，不创建多步向导。
- [ ] 运行：

```powershell
pnpm --filter @zhuoju/web test -- --run briefFlow
```

- [ ] 截图首页和工作台首屏，检查首屏只有一个主动作。
- [ ] 提交：`feat(brief): add unified creation entry`

---

### Task 8：实现结构化诗句网格和中文 IME

**Files:**

- Create: `apps/web/src/features/editor/PoemGrid.tsx`
- Create: `apps/web/src/features/editor/LineEditor.tsx`
- Create: `apps/web/src/features/editor/editorState.ts`
- Create: `apps/web/src/features/editor/PoemGrid.test.tsx`

**Interfaces:**

- 五/七言，4/8 句，严格显示字符位置。
- 支持 paste、Enter 下一句、行首 Backspace 上一句、ArrowUp/Down。
- IME composition 期间不得算作已完成字符。

**Steps:**

- [ ] 写失败测试：IME 输入“长”时 composition 中不触发错误规则。
- [ ] 写失败测试：粘贴四行七言自动填充，多余行提示。
- [ ] 写失败测试：句数和字数达到上限后继续输入被阻止。
- [ ] 以独立 input layer 支持中文输入法，不把每个字实现成 contentEditable 原子。
- [ ] 在 Task 11 前使用中性 tone placeholder，不声称已经校验。
- [ ] 运行：

```powershell
pnpm --filter @zhuoju/web test -- --run PoemGrid
pnpm --filter @zhuoju/web typecheck
```

- [ ] 提交：`feat(editor): add structured poem grid with ime support`

---

### Task 9：实现四级锁定、字符区间和集句转化用

**Files:**

- Create: `packages/poetry-core/src/provenance.ts`
- Create: `packages/poetry-core/tests/provenance.test.ts`
- Create: `apps/web/src/features/editor/LockToolbar.tsx`
- Create: `apps/web/src/features/editor/SourceBadge.tsx`
- Create: `apps/web/src/features/editor/LockToolbar.test.tsx`

**Interfaces:**

- `normalizeLocks()`、`mergeAdjacentLocks()`。
- `markExactQuote(line, range, sourceId)`。
- `markAdaptation(line, range, sourceId, originalText)`。
- `validateNoLockedMutation(line, candidate)`。
- 固定状态文案：古籍可核实、二手材料、待核实线索、AI 联想、明示集句、化用、AI 草稿、AI 后改写。

**Steps:**

- [ ] 写失败测试：重叠锁定合并，越界锁定拒绝。
- [ ] 写失败测试：AI 候选修改任一锁定字符即拒绝。
- [ ] 写失败测试：完整集句改一字后转为化用并保存原句。
- [ ] 写失败测试：AI 联想采用后标签仍为 AI 联想。
- [ ] UI 同时显示颜色和文字，不用颜色作为唯一信息。
- [ ] 运行：

```powershell
pnpm --filter @zhuoju/poetry-core test -- --run provenance
pnpm --filter @zhuoju/web test -- --run LockToolbar
```

- [ ] 提交：`feat(editor): add locks and provenance transitions`

---

### Task 10：实现整稿导入、诗体映射、改体和改韵

**Files:**

- Create: `apps/web/src/features/editor/draftImport.ts`
- Create: `apps/web/src/features/editor/formChange.ts`
- Create: `apps/web/src/features/editor/FormChangeDialog.tsx`
- Create: `apps/web/src/features/editor/draftImport.test.ts`
- Create: `apps/web/src/features/editor/formChange.test.ts`

**Interfaces:**

- `splitDraft(raw): string[]`
- `inferForm(lines): Form | null`
- `changeForm(project, form): FormChangePreview`
- 改体前创建快照；只复制兼容诗句，删除项需用户确认。
- 改韵前创建快照；不兼容韵脚需用户逐项确认。

**Steps:**

- [ ] 写失败测试：换行、句号、问号、感叹号和分号拆分。
- [ ] 写失败测试：混合长度保持 scratch。
- [ ] 写失败测试：七绝改五绝时七言句被列为 dropped 且不静默删除。
- [ ] 写失败测试：改体和改韵都产生快照。
- [ ] 实现预览对话框，显示保留句、被删句和韵脚冲突。
- [ ] 运行：

```powershell
pnpm --filter @zhuoju/web test -- --run draftImport formChange
```

- [ ] 提交：`feat(editor): add draft import and safe form changes`

---

### Task 11：接入格律、韵书和逐字面板

**Files:**

- Create: `vendor/cn-poetry-meter-check/` at pinned commit
- Create: `data/licenses/cn-poetry-meter-check.LICENSE`
- Create: `data/licenses/chinese_word_rhyme.LICENSE`
- Create: `packages/poetry-core/src/meter.ts`
- Create: `packages/poetry-core/tests/meter.test.ts`
- Create: `apps/web/src/features/meter/MeterPanel.tsx`
- Create: `apps/web/src/features/meter/CharacterInspector.tsx`
- Create: `apps/web/src/features/meter/MeterPanel.test.tsx`

**Interfaces:**

- `checkPoem(project): ConstraintReport`
- `IssueState = ok | warning | uncertain`
- 问题类别至少包含 lineLength、tone、rhyme、coupling、polyphone、unsupported。
- 逐字面板折叠三级：音韵释义、多读入声、来源用例。

**Steps:**

- [ ] 将固定 commit 克隆到 `vendor/cn-poetry-meter-check`，保留 MIT LICENSE。
- [ ] 写失败测试：四种诗体正例、句数错误、字数错误、押韵错误。
- [ ] 写失败测试：多音字和未支持规则返回 `uncertain`。
- [ ] 写失败测试：格律错误时保存和导出按钮仍可用。
- [ ] 以 Zhuoju-owned adapter 包装 vendor 类型，UI 不直接依赖 vendor 类型。
- [ ] 默认 pingshui；切换 xinyun/tongyun 时显示解释。
- [ ] 运行：

```powershell
pnpm --filter @zhuoju/poetry-core test -- --run meter
pnpm --filter @zhuoju/web test -- --run MeterPanel
pnpm build
```

- [ ] K1 自验收：运行 `pnpm lint`、`pnpm typecheck`、`pnpm test -- --run`、`pnpm build`；启动应用，人工走通“创建草稿 → 编辑 → 锁定 → 格律提示 → 改体快照”，截图 1440×900 和 1024×768，记录到 `docs/self-acceptance/K1-local-core.md`。
- [ ] 提交：`feat(meter): integrate deterministic prosody checking`

---

### Task 12：构建固定语料、首批典故库和离线核心包

**Files:**

- Create: `data/sources.lock.json`
- Create: `data/curated/allusions.schema.json`
- Create: `data/curated/allusions.jsonl`
- Create: `scripts/fetch_sources.py`
- Create: `scripts/build_corpus.py`
- Create: `scripts/generate_allusion_candidates.py`
- Create: `scripts/verify_allusions.py`
- Create: `scripts/build_offline_pack.py`
- Create: `scripts/tests/test_build_corpus.py`
- Create: `scripts/tests/test_verify_allusions.py`
- Create: `data/generated/manifest.json`

**Interfaces:**

- 语料只接受先秦到清；过滤 `现代`、`当代`、`民国`。
- 每条正式典故必须有 `originalText`、`sourceName`、`sourceUrl`、`sourceTier`、`verifiedAt`、`dataVersion`。
- `verify_allusions.py --strict` 非零退出表示不可发布。
- 离线包 ≤50MB，含版本、文件大小和 SHA-256。

**Steps:**

- [ ] 写失败测试：现代记录被拒绝，来源或许可缺失被拒绝。
- [ ] 写失败测试：AI 联想不能生成 primary/secondary。
- [ ] 写失败测试：正式典故缺原文或 URL 时拒绝。
- [ ] 写失败测试：离线 manifest 的假哈希被拒绝。
- [ ] 实现固定 commit 下载、清洗、分句、去重和可复现排序。
- [ ] AI 可以生成候选，但脚本必须重新绑定公开来源和原文；无法核验者只写入 AI 联想，不进入正式库。
- [ ] 至少 300 条正式典故通过严格验证；无 Key 或搜索能力时任务状态 `BLOCKED_EXTERNAL`，不得提交虚构数据。
- [ ] 运行：

```powershell
.\.venv\Scripts\python -m pytest scripts/tests -q
.\.venv\Scripts\python scripts/verify_allusions.py --strict
.\.venv\Scripts\python scripts/build_offline_pack.py --check
```

- [ ] 提交：`data: add versioned corpus and evidence pack`

---

### Task 13：实现离线 Web Worker 搜索和资料库

**Files:**

- Create: `apps/web/src/workers/search.worker.ts`
- Create: `apps/web/src/workers/search.types.ts`
- Create: `apps/web/src/features/evidence/LocalSearchPanel.tsx`
- Create: `apps/web/src/features/evidence/MaterialCard.tsx`
- Create: `apps/web/src/features/evidence/EvidenceBadge.tsx`
- Create: `apps/web/src/routes/LibraryPage.tsx`
- Create: `apps/web/src/workers/search.test.ts`
- Create: `apps/web/src/features/evidence/MaterialCard.test.tsx`

**Interfaces:**

- `LOAD_PACK`、`SEARCH`、`CLEAR` worker messages。
- `LocalSearchQuery {q, filters, limit}`。
- `LocalSearchResult {id,lineText,title,author,dynasty,score}`。
- 搜索在 Worker 中执行，不阻塞输入。

**Steps:**

- [ ] 写失败测试：正文、标题、作者、朝代、五/七言过滤。
- [ ] 使用 FlexSearch 或等效字符索引；不得每次输入重建索引。
- [ ] 结果按创作贴合度排序，来源状态通过文字标签显示。
- [ ] 正式材料与 AI 联想在数据和 UI 上都有独立类型。
- [ ] 无当前项目时“复制原文”，有项目时“加入材料”。
- [ ] 运行：

```powershell
pnpm --filter @zhuoju/web test -- --run search MaterialCard
```

- [ ] 提交：`feat(library): add offline search and evidence cards`

---

### Task 14：实现 PWA 和数据包手动更新

**Files:**

- Create/modify: `apps/web/vite.config.ts`
- Create: `apps/web/public/manifest.webmanifest`
- Create: `apps/web/src/lib/data/dataPackService.ts`
- Create: `apps/web/src/features/settings/DataUpdatePanel.tsx`
- Create: `apps/web/tests/e2e/offline.spec.ts`

**Interfaces:**

- `checkForUpdate()`、`downloadUpdate()`、`activateUpdate()`。
- 新包下载后不自动启用。
- 项目保存 `dataVersion`；切换后旧项目继续使用旧版本指针。

**Steps:**

- [ ] 写失败 E2E：在线安装、断网刷新、编辑、检索、格律、导出。
- [ ] 写失败测试：哈希错误不替换旧包。
- [ ] Service Worker 只缓存应用壳和已确认数据包。
- [ ] 设置页显示当前版本、可用版本、大小、来源和更新时间。
- [ ] 用户确认后才更新激活 manifest。
- [ ] 运行：

```powershell
pnpm --filter @zhuoju/web build
pnpm --filter @zhuoju/web exec playwright test apps/web/tests/e2e/offline.spec.ts
```

- [ ] 测量包体积，必须 ≤50MB。
- [ ] 提交：`feat(pwa): add offline core and manual updates`

---

### Task 15：实现文本、JSON、关键快照和损坏恢复

**Files:**

- Create: `apps/web/src/features/export/toText.ts`
- Create: `apps/web/src/features/export/toProjectJson.ts`
- Create: `apps/web/src/features/export/importProjectJson.ts`
- Create: `apps/web/src/features/export/export.test.ts`
- Create: `apps/web/src/lib/db/recovery.ts`
- Create: `apps/web/src/features/settings/BackupPanel.tsx`

**Interfaces:**

- `toText(project): string`
- `toProjectJson(project): string`
- `importProjectJson(raw): PoemProject`
- JSON 必须包含数据版本、核心版本、快照、来源和采用过的 AI 记录。

**Steps:**

- [ ] 写失败测试：文本不含内部 ID 和撤销栈。
- [ ] 写失败测试：JSON round-trip 保留正文、锁定、来源、快照和 AI 采纳记录。
- [ ] 写失败测试：坏 JSON 返回字段级错误，当前项目不变。
- [ ] 写失败测试：未采用候选不导出。
- [ ] 在“清理浏览器数据”前持续提示导出，提供下载备份。
- [ ] 运行：

```powershell
pnpm --filter @zhuoju/web test -- --run export
```

- [ ] K2 自验收：运行全量 JS 测试与离线 E2E，验证无网络编辑/检索/格律/导出、四种来源标签、许可与哈希，截图 1440×900 和 1024×768，写入 `docs/self-acceptance/K2-offline.md`。
- [ ] 提交：`feat(export): add reproducible project transfer`

---

### Task 16：建立 FastAPI 安全外壳和统一错误协议

**Files:**

- Create: `apps/api/app/config.py`
- Create: `apps/api/app/main.py`
- Create: `apps/api/app/api/v1/router.py`
- Create: `apps/api/app/schemas/common.py`
- Create: `apps/api/app/security/redaction.py`
- Create: `apps/api/app/security/url_guard.py`
- Create: `apps/api/tests/test_health.py`
- Create: `apps/api/tests/test_error_shape.py`
- Create: `apps/api/tests/test_redaction.py`
- Create: `apps/api/tests/test_url_guard.py`
- Create: `apps/api/.env.example`

**Interfaces:**

- `GET /health`
- `GET /v1/data/manifest`
- `ApiSuccess<T>` 和 `ApiError` 外壳。
- `assert_safe_https_url()`。
- `redact_secrets()`。

**Steps:**

- [ ] 写失败测试：404、500 都返回统一 JSON 且生产环境无堆栈。
- [ ] 写失败测试：日志不含 body、Authorization、Key。
- [ ] 写失败测试：http、localhost、私网、链路本地、IPv6 loopback、云元数据地址被拒绝。
- [ ] 设置 CORS 白名单，不默认允许 `*`。
- [ ] 结构化日志只含 requestId、route、status、duration。
- [ ] 运行：

```powershell
.\.venv\Scripts\python -m pytest apps/api/tests -q
.\.venv\Scripts\python -m ruff check apps/api
```

- [ ] 提交：`feat(api): add secure error and url foundation`

---

### Task 17：建立 PostgreSQL 公共索引和迁移

**Files:**

- Create: `apps/api/app/db/base.py`
- Create: `apps/api/app/db/session.py`
- Create: `apps/api/app/db/models.py`
- Create: `apps/api/migrations/env.py`
- Create: `apps/api/migrations/versions/0001_initial.py`
- Create: `apps/api/tests/test_schema_contract.py`
- Create: `apps/api/tests/integration/test_postgres_schema.py`
- Create: `infra/github-actions/postgres-service.yml`

**Interfaces:**

- Tables: `source_datasets`、`poems`、`poem_lines`、`evidence_items`、`search_cache`、`analytics_events`.
- `poem_lines.embedding vector(512)`。
- 禁止表：`users`、`projects`、`drafts`、`api_keys`、`prompts`。

**Steps:**

- [ ] 写失败测试：metadata 中存在必需表且不存在禁止表。
- [ ] 写失败测试：analytics 只允许白名单字段。
- [ ] 建立 `pg_trgm` 和 `vector` 扩展。
- [ ] 建立文本 trigram 与向量 HNSW cosine 索引。
- [ ] 如无 `TEST_DATABASE_URL`，集成测试状态为 `BLOCKED_EXTERNAL`。
- [ ] 在当前环境运行可执行单元测试：

```powershell
.\.venv\Scripts\python -m pytest apps/api/tests/test_schema_contract.py -q
```

- [ ] 提交：`feat(api): add public retrieval schema`

---

### Task 18：导入语料、生成向量和实现混合检索

**Files:**

- Create: `apps/api/app/services/import_service.py`
- Create: `apps/api/app/services/embedding.py`
- Create: `apps/api/app/services/search.py`
- Create: `apps/api/app/schemas/search.py`
- Create: `apps/api/app/api/v1/search.py`
- Create: `scripts/import_postgres.py`
- Create: `scripts/build_embeddings.py`
- Create: `apps/api/tests/test_search_ranker.py`
- Create: `apps/api/tests/test_search_api.py`
- Create: `apps/api/tests/integration/test_search_postgres.py`

**Interfaces:**

```python
class SearchRequest(BaseModel):
    query: str
    mode: Literal["keyword", "semantic", "hybrid"] = "hybrid"
    limit: int = Field(default=20, ge=1, le=50)
    dynasty: str | None = None
    author: str | None = None
    line_length: Literal[5, 7, None] = None
    source_tiers: list[SourceTier] = []
```

Response item: `id`、`lineText`、`title`、`author`、`dynasty`、`sourceName`、`sourceTier`、`sourceUrl`、`score`、`fitReason`。

**Steps:**

- [ ] 写失败测试：关键词、语义、混合三种模式。
- [ ] 写失败测试：作者、朝代、五/七言过滤在排序前生效。
- [ ] 写失败测试：同一作者前 8 条最多 2 条；显式作者过滤时例外。
- [ ] 用 RRF 融合关键词与向量结果。
- [ ] 来源状态不阻断创作贴合排序，但必须随结果返回。
- [ ] 语义服务不可用时降级关键词并返回 `degraded: true`，不得整体 500。
- [ ] 查询编码不得在 Serverless 冷启动下载模型；优先独立 embedding 服务或 BYOK embedding。
- [ ] 单元测试使用确定性 fake vectors；真实 Postgres 测试有 `TEST_DATABASE_URL` 才运行。
- [ ] 运行：

```powershell
.\.venv\Scripts\python -m pytest apps/api/tests/test_search_ranker.py apps/api/tests/test_search_api.py -q
```

- [ ] 提交：`feat(search): add reproducible hybrid retrieval`

---

### Task 19：实现 BYOK 联网证据搜索

**Files:**

- Create: `apps/api/app/services/search_providers/base.py`
- Create: `apps/api/app/services/search_providers/tavily.py`
- Create: `apps/api/app/services/search_providers/serper.py`
- Create: `apps/api/app/services/search_providers/searxng.py`
- Create: `apps/api/app/services/evidence_service.py`
- Create: `apps/api/app/schemas/evidence.py`
- Create: `apps/api/app/api/v1/evidence.py`
- Create: `apps/api/tests/fixtures/fake_search.py`
- Create: `apps/api/tests/test_evidence_service.py`
- Create: `apps/api/tests/test_evidence_auth.py`
- Create: `apps/web/src/features/evidence/WebEvidenceDialog.tsx`

**Interfaces:**

- `SearchProvider.search(query, apiKey, baseUrl, limit) -> list[WebEvidence]`.
- `WebEvidence` 只含标题、短摘录、URL、时间、域名、`sourceTier="web"`。
- Key 由一次性请求传入，读取后清除。

**Steps:**

- [ ] 写失败测试：普通网页结果不能升格为 primary。
- [ ] 写失败测试：超时、鉴权失败、私网 URL 和重定向绕过。
- [ ] 只使用 provider 返回的短摘录，不抓取整页。
- [ ] 白名单域名也最多为 secondary，除非另有已验证原文绑定。
- [ ] 前端显示 provider、查询摘要、外部链接和状态标签。
- [ ] Key 不出现在错误、日志、URL 或缓存。
- [ ] 运行定向 API 和 UI 测试。
- [ ] K3 阶段复核时运行全部检索和证据测试，记录数据库是否外部阻塞。
- [ ] 提交：`feat(evidence): add byok web evidence providers`

---

### Task 20：实现按需相似度和重复检查

**Files:**

- Create: `apps/api/app/services/similarity_service.py`
- Create: `apps/api/app/schemas/similarity.py`
- Create: `apps/api/app/api/v1/similarity.py`
- Create: `apps/web/src/features/editor/SimilarityDialog.tsx`
- Create: `apps/api/tests/test_similarity.py`
- Create: `apps/api/tests/integration/test_similarity_postgres.py`
- Create: `apps/web/src/features/editor/SimilarityDialog.test.tsx`

**Interfaces:**

- `SimilarityMatch {level: "exact"|"one_char"|"high"|"thematic",score,source}`。
- 用户动作：保留原创、标为集句、标为化用、继续修改。
- 不自动触发、不自动替换。

**Steps:**

- [ ] 写失败测试：完全一致、改一字、高相似、无关文本。
- [ ] 使用 pg_trgm 候选加字符级二次距离，不只看向量。
- [ ] 输入长度和返回条数设上限。
- [ ] 标为集句前检查原文一致；不一致则必须转为化用。
- [ ] 运行定向测试。
- [ ] 提交：`feat(similarity): add on-demand quote handling`

---

### Task 21：实现安全 BYOK 模型客户端

**Files:**

- Create: `apps/api/app/services/llm/base.py`
- Create: `apps/api/app/services/llm/openai_compatible.py`
- Create: `apps/api/app/services/llm/client.py`
- Create: `apps/api/app/security/provider_guard.py`
- Create: `apps/api/tests/test_llm_client.py`
- Create: `apps/api/tests/test_provider_guard.py`
- Create: `apps/api/tests/test_llm_no_log.py`
- Create: `apps/web/src/features/settings/ProviderSettings.tsx`
- Create: `apps/web/src/features/settings/ProviderSettings.test.tsx`

**Interfaces:**

- `LlmConfig {providerName,baseUrl,model,apiKey}` 只存在单次请求。
- `LlmClient.complete_json(messages, schema, timeout) -> dict`。
- 预置 OpenAI-compatible、DeepSeek、Qwen-compatible、Kimi-compatible、Custom HTTPS。
- 连接超时 10 秒、读取超时 90 秒、最大响应 2MB。

**Steps:**

- [ ] 写失败测试：私网、localhost、DNS 解析到私网、重定向到私网全部拒绝。
- [ ] 写失败测试：非法 JSON 返回 `MODEL_OUTPUT_INVALID`。
- [ ] 写失败测试：Key 不出现在日志、异常、响应或持久化存储。
- [ ] 自定义地址只允许 HTTPS，关闭自动重定向。
- [ ] 前端 Key 只放组件内存态，不进入 persist、IndexedDB、URL 或 React Query cache。
- [ ] 刷新页面后 Key 为空。
- [ ] 运行：

```powershell
.\.venv\Scripts\python -m pytest apps/api/tests/test_provider_guard.py apps/api/tests/test_llm_no_log.py -q
pnpm --filter @zhuoju/web test -- --run ProviderSettings
```

- [ ] K3 自验收：运行 API、检索、相似度和安全 URL 测试；有 `TEST_DATABASE_URL` 时运行 PostgreSQL 集成测试。将命令、退出码和阻塞状态写入 `docs/self-acceptance/K3-retrieval.md`。
- [ ] 提交：`feat(ai): add secure byok model client`

---

### Task 22：实现创作简报解析和三条立意路线

**Files:**

- Create: `apps/api/app/prompts/brief_parse.md`
- Create: `apps/api/app/schemas/brief.py`
- Create: `apps/api/app/services/brief_service.py`
- Create: `apps/api/app/api/v1/brief.py`
- Create: `apps/web/src/features/brief/RouteChooser.tsx`
- Create: `apps/api/tests/test_brief_schema.py`
- Create: `apps/api/tests/test_brief_service.py`
- Create: `apps/web/src/features/brief/RouteChooser.test.tsx`

**Interfaces:**

```ts
interface BriefResponse {
  brief: CreationBrief;
  suggestedForm: Form | null;
  formReason: string;
  routes: Array<{
    kind: "safe" | "novel" | "contrarian";
    title: string;
    structure: string;
    materialDirections: string[];
    risk: string;
  }>;
  evidenceIds: string[];
}
```

**Steps:**

- [ ] 写失败测试：恰好三条路线，各一种 kind。
- [ ] 写失败测试：用户编辑简报后不会被原模型结果覆盖。
- [ ] 写失败测试：无 Key 时手工简报仍能进入 scratch 草稿。
- [ ] 模型只给建议，不创建最终诗句。
- [ ] UI 显示三条路线、材料方向与风险，用户主动选择或跳过。
- [ ] 运行 API 和 web 定向测试。
- [ ] 提交：`feat(brief): add ai augmentation for editable brief`

---

### Task 23：实现局部候选和严格前端复验

**Files:**

- Create: `apps/api/app/prompts/candidates.md`
- Create: `apps/api/app/schemas/candidates.py`
- Create: `apps/api/app/services/candidate_service.py`
- Create: `apps/api/app/api/v1/candidates.py`
- Create: `apps/web/src/features/ai/CandidatePanel.tsx`
- Create: `apps/web/src/features/ai/CandidateCard.tsx`
- Create: `apps/web/src/features/ai/candidateValidation.ts`
- Create: `apps/api/tests/test_candidate_service.py`
- Create: `apps/web/src/features/ai/CandidatePanel.test.tsx`

**Interfaces:**

```ts
interface CandidateRequest {
  level: "character" | "word" | "line" | "couplet";
  form: FormConfig;
  lineIndex: number;
  currentText: string;
  neighboringLines: string[];
  locks: LockTarget[];
  mustInclude: string[];
  forbidden: string[];
  selectedEvidenceIds: string[];
  allowMaterialExpansion: boolean;
}

interface CandidateItem {
  text: string;
  route: "safe" | "novel" | "contrarian";
  reason: string;
  constraintState: "valid" | "near" | "invalid";
  evidenceIds: string[];
  isAiAssociation: boolean;
}
```

**Steps:**

- [ ] 写失败测试：返回 5–8 条；稳妥 4、创新 2、反向 2；缺数量不得用重复补齐。
- [ ] 写失败测试：锁定越界、禁用词、必含词缺失、字数或韵部错误。
- [ ] 后端先做 Schema 和长度校验，前端重新做全部本地约束。
- [ ] `invalid` 默认隐藏，`near` 在用户展开后显示。
- [ ] AI 联想采用后仍保留标签和 `ai_association`。
- [ ] 默认不扩展材料；放开后新增材料逐条列状态。
- [ ] 运行定向 API 和 UI 测试。
- [ ] 提交：`feat(ai): add constrained candidate workflow`

---

### Task 24：实现三份独立初稿、逐句采用和整体鉴赏

**Files:**

- Create: `apps/api/app/prompts/drafts.md`
- Create: `apps/api/app/prompts/critique.md`
- Create: `apps/api/app/services/draft_service.py`
- Create: `apps/api/app/services/critique_service.py`
- Create: `apps/api/app/schemas/drafts.py`
- Create: `apps/api/app/schemas/critique.py`
- Create: `apps/api/app/api/v1/drafts.py`
- Create: `apps/api/app/api/v1/critique.py`
- Create: `apps/web/src/features/ai/DraftComparePanel.tsx`
- Create: `apps/web/src/features/ai/CritiquePanel.tsx`
- Create: `apps/api/tests/test_draft_service.py`
- Create: `apps/api/tests/test_critique_service.py`
- Create: `apps/web/src/features/ai/DraftComparePanel.test.tsx`

**Interfaces:**

- `DraftResponse` 恰好三个 variants：safe、novel、contrarian。
- 每份行数与诗体一致，每行字数正确。
- `CritiqueResponse` 六维：meaning、structure、imagery、language、allusion、form；无 score。
- 采纳前保存 `ai_adoption` 快照并创建 AiGenerationRecord。

**Steps:**

- [ ] 写失败测试：不是三份、route 重复、行数或字数错误时拒绝。
- [ ] 写失败测试：初稿不写 store，只在用户点击采用时生成命令。
- [ ] 写失败测试：锁定内容不能被草稿覆盖。
- [ ] 写失败测试：鉴赏有总体分数、提供“一键全部应用”时拒绝。
- [ ] UI 三份并排，1024px 可切换标签；小屏只读。
- [ ] 忽略文本不进入项目或导出。
- [ ] 运行定向测试。
- [ ] 提交：`feat(ai): add independent drafts and non-destructive critique`

---

### Task 25：整合 AI 侧栏、会话偏好和完整工作台

**Files:**

- Create: `apps/web/src/features/editor/WorkspaceLayout.tsx`
- Create: `apps/web/src/features/ai/aiController.ts`
- Create: `apps/web/src/features/ai/sessionPreference.ts`
- Create: `apps/web/src/features/editor/LineSourceInspector.tsx`
- Create: `apps/web/src/features/ai/WorkspaceAiPanel.tsx`
- Create: `apps/web/src/features/editor/WorkspaceLayout.test.tsx`
- Create: `apps/web/tests/e2e/byok-ai-flow.spec.ts`

**Interfaces:**

- AI suggestion requests include current project ID, selection, locks, form, selected evidence IDs.
- Rejections/acceptances only influence current project ranking; no cross-project profile.
- Workspace shows brief left, grid center, evidence/AI right, meter bottom.

**Steps:**

- [ ] 写失败测试：AI 请求只在点击后发送。
- [ ] 写失败测试：拒绝某类材料后当前项目排序改变，另一个项目不受影响。
- [ ] 写失败测试：三份初稿切换不影响正文。
- [ ] 写失败测试：采用、改写后采用、忽略都产生正确来源。
- [ ] 写失败测试：模型超时、错误 Key、坏 JSON 时诗稿不变。
- [ ] 运行：

```powershell
pnpm --filter @zhuoju/web test -- --run WorkspaceLayout byok-ai-flow
pnpm build
```

- [ ] K4 自验收：运行全量 AI API/UI 测试和 `byok-ai-flow` E2E，截图 1440×900 与 1024×768，复核锁、来源和 Key 隐私，写入 `docs/self-acceptance/K4-ai.md`。
- [ ] 提交：`feat(workspace): integrate controlled ai assistance`

---

### Task 26：实现 PNG 诗笺和完整来源声明

**Files:**

- Create: `apps/web/src/features/export/PoemCard.tsx`
- Create: `apps/web/src/features/export/exportPng.ts`
- Create: `apps/web/src/features/export/ExportDialog.tsx`
- Create: `apps/web/src/features/export/PoemCard.test.tsx`
- Create: `apps/web/tests/e2e/export.spec.ts`

**Interfaces:**

- `exportPng(element, filename)` 完全在浏览器完成。
- PNG 显示诗题、正文、匿名署名、来源、集句标识和 AI 参与声明。
- 用户不能关闭来源和 AI 声明。

**Steps:**

- [ ] 写失败测试：含集句时底部显示来源；含 AI 时显示声明。
- [ ] 写失败测试：未采用 AI 草案不出现。
- [ ] 写失败测试：匿名署名可空，不要求真实姓名。
- [ ] 检查中文字体、换行和长来源文本不裁切。
- [ ] 生成样例 PNG 并人工检查。
- [ ] 运行 E2E export。
- [ ] 提交：`feat(export): add annotated poem card`

---

### Task 27：实现匿名事件和隐私控制

**Files:**

- Create: `apps/api/app/api/v1/events.py`
- Create: `apps/api/app/schemas/events.py`
- Create: `apps/api/app/services/analytics_service.py`
- Create: `apps/api/tests/test_events.py`
- Create: `apps/web/src/lib/telemetry/events.ts`
- Create: `apps/web/src/lib/telemetry/client.ts`
- Create: `apps/web/src/features/settings/PrivacySettings.tsx`
- Create: `apps/web/src/lib/telemetry/client.test.ts`
- Create: `docs/privacy.md`

**Interfaces:**

- Allowed events: `project_created`、`candidate_adopted`、`lock_created`、`meter_checked`、`critique_requested`、`exported`、`project_abandoned`、`app_error`。
- Event fields: `eventName`、`sessionHash`、`timestamp`、`route`、`errorCode`。
- 禁止 `text`、`query`、`prompt`、`apiKey`、`authorization`。

**Steps:**

- [ ] 写失败测试：额外字段、诗稿、查询、提示和 Key 全部拒绝。
- [ ] 实现固定函数 API，调用方不能传任意对象。
- [ ] 支持 Do Not Track 和 Global Privacy Control。
- [ ] 记录保留 30 天并提供清理脚本。
- [ ] 设置页显示匿名统计开关。
- [ ] 运行 API 和 web 测试。
- [ ] 提交：`feat(privacy): add minimal anonymous telemetry`

---

### Task 28：完成 CI、Docker 和腾讯云部署配置

**Files:**

- Create: `apps/api/Dockerfile`
- Create: `apps/api/.dockerignore`
- Create: `.github/workflows/ci.yml`
- Create: `.github/workflows/deploy.yml`
- Create: `infra/tencent-cloud/README.md`
- Create: `infra/tencent-cloud/env.example`
- Create: `infra/tencent-cloud/deploy.ps1`
- Create: `docs/deployment.md`
- Modify: `README.md`

**Interfaces:**

- CI: install、lint、typecheck、unit、build、pytest、ruff、Playwright。
- Postgres 16 + pgvector service for integration tests.
- 部署仅手动触发，缺少 secrets 时立即失败并说明。
- 不保存真实密钥。

**Steps:**

- [ ] 写静态配置测试或 YAML 解析测试。
- [ ] CI 缓存 pnpm 和 pip，但不上传 `.venv`。
- [ ] Dockerfile 使用非 root 用户。
- [ ] `deploy.ps1` 检查 `TENCENTCLOUD_SECRET_ID`、`TENCENTCLOUD_SECRET_KEY`、托管环境 ID 和数据库 URL。
- [ ] 文档说明静态站点、Serverless、数据库、CORS、临时域名和备案边界。
- [ ] 没有凭据时 live deploy 标记 `BLOCKED_EXTERNAL`。
- [ ] 运行本地等价 CI。
- [ ] 提交：`chore: add ci and tencent deployment`

---

### Task 29：完成全量 E2E、可访问性和性能验收

**Files:**

- Create: `playwright.config.ts`
- Create: `apps/web/tests/e2e/home-to-poem.spec.ts`
- Create: `apps/web/tests/e2e/line-to-poem.spec.ts`
- Create: `apps/web/tests/e2e/material-to-poem.spec.ts`
- Create: `apps/web/tests/e2e/import-and-form-change.spec.ts`
- Create: `apps/web/tests/e2e/mixed-provenance.spec.ts`
- Create: `apps/web/tests/e2e/no-key-offline.spec.ts`
- Create: `apps/web/tests/e2e/byok-ai-flow.spec.ts`
- Create: `apps/web/tests/e2e/similarity-and-export.spec.ts`
- Create: `apps/web/tests/a11y/workspace.a11y.spec.ts`
- Create: `apps/web/tests/performance/local-search.perf.spec.ts`

**Interfaces:**

- 所有 E2E 使用 mock LLM 和 mock search。
- 1440×900、1024×768 桌面可编辑；390×844 只读。
- 关键截图保存到 `artifacts/visual/`。

**Steps:**

- [ ] 写八条 E2E，先全部失败。
- [ ] 用可访问角色和中文可见文本定位控件。
- [ ] 测试四个入口、混合来源、无 Key、断网、AI 错误、相似度、导出。
- [ ] 运行 Axe，不能有 critical 或 serious。
- [ ] 用 10,000 条 fixture 测本地搜索，P95 <300ms。
- [ ] 收集浏览器 console errors，任何未处理错误导致失败。
- [ ] 运行：

```powershell
pnpm --filter @zhuoju/web exec playwright install chromium
pnpm exec playwright test
```

- [ ] 提交：`test: add full e2e and performance coverage`

---

### Task 30：最终 AI 自验收和交付

**Files:**

- Create: `scripts/verify_acceptance.py`
- Create: `docs/test-report.md`
- Create: `docs/release-notes.md`
- Create: `docs/known-limitations.md`
- Create: `docs/data-provenance.md`
- Create: `docs/self-acceptance/K5-release.md`
- Modify: `docs/execution-status.md`
- Modify: `README.md`
- Modify: `scripts/verify.ps1`

**Interfaces:**

- `verify_acceptance.py` 退出码非零表示未通过。
- 最终状态只能是 `SELF_ACCEPTED`、`PASS_WITH_LIMITATIONS` 或 `BLOCKED_EXTERNAL`。
- 用户测试 7/10 结果只能由真实用户测试填写，不能由 AI 伪造。

**Steps:**

- [ ] `verify.ps1` 最终执行：

```powershell
pnpm lint
pnpm typecheck
pnpm test -- --run
pnpm build
.\.venv\Scripts\python -m ruff check apps/api scripts
.\.venv\Scripts\python -m pytest apps/api/tests scripts/tests -q
pnpm exec playwright test
.\.venv\Scripts\python scripts/verify_acceptance.py
```

- [ ] `verify_acceptance.py` 检查：

  - `docs/execution-status.md` 没有 PENDING 或 IN_PROGRESS。
  - K1–K5 报告存在且非空。
  - 每个报告有提交、命令、退出码和结果。
  - 无 TODO/TBD、`test.skip`、无理由的 pytest skip。
  - 无 `.env`、真实 Key、未许可数据。
  - `THIRD_PARTY_NOTICES.md` 包含固定数据源。
  - 所有 `primary` 卡有原文、URL、核对日期和哈希。
  - AI 联想没有任何路径可进入 verified evidence。
- [ ] 生成 1440×900、1024×768、390×844 截图并检查。
- [ ] 最终报告明确列出：

  - 未运行的 PostgreSQL 集成测试。
  - 未完成的线上部署。
  - 待真实用户测试的 7/10 目标。
- [ ] README 包含安装、运行、数据构建、BYOK、测试、许可、已知限制。
- [ ] 提交：

```powershell
git add README.md docs scripts/verify_acceptance.py scripts/verify.ps1
git commit -m "docs: publish final self acceptance evidence"
```

---

## 6. 测试矩阵

### 6.1 单元

| 模块 | 必测 |
| --- | --- |
| Schema | 合法/非法项目、未知版本、区间和来源引用 |
| 编辑命令 | insert/delete/replace、undo/redo、100 步上限 |
| 快照 | 四种 reason、哈希稳定、恢复 |
| 来源 | 集句、改字、化用、AI 后改写 |
| 锁定 | 字词句联、重叠、越界、AI 修改拒绝 |
| 形式 | 四种布局、句式、改体映射 |
| 格律 | 四诗体、三韵书、多音字、uncertain |
| 搜索排序 | 关键词、语义、RRF、过滤、多样性 |
| AI Schema | 条数、三稿、六维、锁定、坏 JSON |
| 安全 | URL、重定向、DNS rebinding、Key 脱敏 |

### 6.2 集成

- IndexedDB 保存和刷新恢复。
- 格律与锁定在编辑时实时工作。
- 集句改字自动转化用。
- 改体、改韵产生快照。
- 离线包 hash 校验。
- Worker 本地搜索。
- fake web evidence 只返回未核实网页。
- fake LLM 返回候选，不能自动写入。
- AI 采用产生记录。
- 相似度点击后才发请求。

### 6.3 E2E

1. 题意 → 简报 → 七绝。
2. 单句 → 成诗。
3. 材料库 → 成诗。
4. 整稿导入 → 改体。
5. 原创 + 集句 + 化用 + AI 混合。
6. 无网络、无 Key 完成并导出。
7. 三份 AI 初稿逐句采用。
8. 鉴赏六维无总分。
9. 相似度四种处理。
10. JSON 导出再导入。
11. PNG 来源与 AI 声明。
12. 手机只读。
13. 无效 Key、超时、坏 JSON 不破坏诗稿。

### 6.4 事实和许可

- `primary`：原文 + 来源名 + URL + 核对日期 + hash。
- `secondary`：明确二手来源 + URL。
- `web`：短摘录 + URL + 检索时间，状态为待核实。
- `ai_association`：无伪史实字段。
- 禁止数据不存在于构建包、数据库、fixture 或缓存。

### 6.5 性能

- 本地按键状态更新 <100ms。
- 离线搜索 <300ms。
- 项目加载 <500ms。
- 服务端普通检索 P95 <2s。
- 单诗 PNG 导出 <3s。

---

## 7. 独立复核清单

每个 K 节点和最终验收都要不看实现者解释，只看代码和运行结果。

### 7.1 代码

- [ ] 是否有吞错、空 catch、假成功或未处理 Promise？
- [ ] 是否把 `uncertain` 改成 `ok`？
- [ ] 是否把 AI 内容升格为正式来源？
- [ ] 是否有自动写入诗稿的 AI 路径？
- [ ] 是否有 Key 进入持久化、日志、URL 或错误？
- [ ] 是否有不安全 URL、SQL 拼接或网页指令执行？
- [ ] 是否删除断言、跳过测试或放宽 Schema？
- [ ] 是否新增范围外功能或依赖？
- [ ] 数据更新失败是否保留旧版本？

### 7.2 产品

- [ ] AI 不自动落字。
- [ ] 锁定范围始终有效。
- [ ] 无 Key、无网络仍可写诗。
- [ ] 四种来源标签可区分。
- [ ] 每项推荐可查看理由。
- [ ] 可撤销、恢复、导出。
- [ ] 没有一键成诗主流程。
- [ ] 没有账号、社区、收藏、移动编辑。
- [ ] 没有“权威典故”“100% 原创”“诗力分”。

### 7.3 视觉与可访问性

- [ ] 1440×900、1024×768 无重叠、裁切、横向溢出。
- [ ] 390×844 只读且提示清楚。
- [ ] 状态不只依赖颜色。
- [ ] 焦点顺序可用键盘完成主流程。
- [ ] 中文输入法 composition 不中断。
- [ ] 空、加载、错误、阻塞状态都有文字和恢复动作。

---

## 8. 外部阻塞处理

### 数据库

需要 `TEST_DATABASE_URL` 指向 PostgreSQL 16 + pgvector。没有时：

- 可完成模型、迁移、mock 单元测试。
- Task 17–20 的数据库集成状态写 `BLOCKED_EXTERNAL`。
- 不得把 mock 结果写成真实检索通过。

### 腾讯云

实际部署需要：

- `TENCENTCLOUD_SECRET_ID`
- `TENCENTCLOUD_SECRET_KEY`
- 托管环境 ID
- COS/静态站点配置
- PostgreSQL URL

没有时只完成代码、CI、Dockerfile 和部署文档，线上 smoke test 状态为 `BLOCKED_EXTERNAL`。

### 模型和搜索

- 自动化只使用 mock。
- 开发期生成典故数据可使用临时 Key，不得写入仓库或日志。
- 测试者运行时自带 Key。
- 无真实 Key 不影响所有非 AI 路径自验收。

### 典故数据

- 严格合格正式记录至少 300 条。
- 没有外部搜索/模型条件时，schema、fixture、脚本可完成，正式数据任务 `BLOCKED_EXTERNAL`。
- 不得用无授权数据或虚构卡片填充。

---

## 9. 最终交付定义

必须存在：

- 可运行桌面 PWA。
- 可运行 FastAPI 服务。
- 20–50MB 版本化离线包和真实 manifest。
- 五绝、七绝、五律、七律。
- 平水韵、新韵、通韵。
- 原创、集句、化用和 AI 来源追踪。
- 三条立意路线、局部候选、三份初稿、整体鉴赏。
- 按需相似度检查。
- 文本、JSON、PNG 导出。
- 本地项目、撤销、关键快照和损坏恢复。
- 无账号、无服务器草稿、无 Key 持久化。
- K1–K5 自验收报告。
- 代码 MIT、数据来源清单和第三方通知。
- README、隐私说明、部署说明、已知限制。

最终 AI 自验收结论只能是：

```text
SELF_ACCEPTED
PASS_WITH_LIMITATIONS
BLOCKED_EXTERNAL
```

只有全部可执行测试通过、所有外部阻塞准确标记、所有正式材料可追溯时，才能写 `SELF_ACCEPTED`。
