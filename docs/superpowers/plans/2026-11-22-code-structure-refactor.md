# 琢句 0.2 代码结构优化实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:executing-plans` and `superpowers:test-driven-development`. Preserve behavior and commit each phase independently.

**Goal:** 删除已确认无用的实现和依赖，拆分创建流程、工作台、AI 面板与全局 CSS 的超大模块，并建立统一请求、存储和材料数据边界，在不改变 0.2 用户行为的前提下降低维护成本和首屏体积。

**Architecture:** `poetry-core` 继续作为领域事实源；Web 按“状态 orchestration、领域操作、展示组件”拆层；API 只收敛跨应用材料路径和错误边界；CSS 只拆文件、不改视觉。旧的命令式 editor store、RouteChooser 和未接线遥测移出 0.2。

**Tech Stack:** React 19、TypeScript、Vitest、Playwright、FastAPI、Pydantic、Dexie、Service Worker、Microsoft Edge。

**Spec:** `README.md`、`docs/product-plan.md`、`docs/known-limitations.md` 以及 2026-11-22 Edge 验收报告。

## Global Constraints

- `package.json`、Web、API 和页脚保持 `0.2.0 / 版本 0.2`。
- 不提交 48MB 数据包、pytest 临时目录、Playwright 缓存或生成日志。
- 不推送、不合并；每个阶段在 `refactor/v0.2-structure` 独立提交。
- 保持 AI 永不自动写入正文、来源分层、会话恢复、正文版本和首访离线行为。
- 不重写 `PoemProject`、`CreationContext`、导出 JSON 或现有 `/v1` 请求契约。
- 删除前端遥测和 `/v1/events` 运行入口；不删除历史 `analytics_events` 表和迁移。
- CSS 只机械拆分规则，不借机调整视觉。

---

## Task 1：删除死代码和无效依赖

**Files:** editor commands/projectStore、RouteChooser、draftImport、recovery、frontend telemetry、PrivacySettings、API events、Web package manifest。

**Implementation**

- 删除仅被测试引用的命令式 editor 历史栈和 RouteChooser。
- 删除重复 parser adapter、空 re-export 和前端遥测/隐私开关。
- 删除 API events endpoint、schema 和 analytics service，保留数据库模型与迁移。
- 移除 Radix 六包、React Query、Zustand 和 react-refresh ESLint 插件；配置 react-hooks lint。
- `ProviderSettings` 更名为 `AiServiceSettings`。
- Evidence: `knip --production`, targeted tests, `pnpm verify`.

## Task 2：统一请求、存储和材料数据边界

**Files:** `apps/web/src/lib/api/`, `apps/web/src/lib/storage/`, `apps/api/app/services/material_corpus.py`, repository and API tests.

**Implementation**

- 新增统一 API envelope、结构化错误和兼容错误 payload。
- 五个 Web 调用点改用统一客户端；AI 422 降级逻辑留在 AI 层。
- 统一 localStorage key 和异常安全读写。
- 新增材料 manifest repository，供 `/v1/data/manifest` 和本地相似索引共用。
- 消除 `ProjectRepository` 重复 summary 映射。

## Task 3：拆分创建与工作台热点

**Files:** `features/brief`, `routes/WorkspacePage.tsx`, `features/ai/WorkspaceAiPanel.tsx`, `features/drafts`.

**Implementation**

- HomeComposer 拆成 creation draft hook、brief generation hook、confirmation view 和 import preview。
- WorkspacePage 拆成 project persistence hook、operations hook、context sidebar 和 editor pane。
- WorkspaceAiPanel 拆成 AI request hook 和结果视图。
- DraftLibrary 拆成数据 hook、列表卡片和回收站。
- 测试按行为拆开；所有原用户流程保持通过。

## Task 4：CSS、路由和文档收口

**Files:** `styles/`, `app/router.tsx`, `docs/architecture/`, `docs/README.md`.

**Implementation**

- 将 2310 行 CSS 按 token/base/shell/brief/workspace/ai/library-settings/export/responsive 拆分，保持原规则顺序。
- 对 Workspace、Library、Settings、Draft Library、Read-only 做路由懒加载。
- 新增架构总览和代码健康报告；历史计划保持原路径。
- 修正当前限制、验收状态、死代码和外部阻塞的文档表述。

## Final Gates

- `git diff --check`
- `pnpm verify`
- `.\.venv\Scripts\python.exe scripts\verify_acceptance.py`
- 真实 Microsoft Edge：创建会话恢复、AI 简报、工作台编辑、全局理解同步、资料库版本、首访离线、暂存包刷新恢复。
- 最大 React 热点文件小于 350 行；CSS 单文件目标小于 600 行；初始入口 JS 目标低于 750kB。
- `BLOCKED_EXTERNAL` 只保留真实数据库、300 条人工典故、生产部署和外部用户测试。
