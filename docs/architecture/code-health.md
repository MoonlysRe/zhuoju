# 琢句 0.2 重构基线

日期：2026-11-22  
检查点：`9bf8a82`（`chore: checkpoint zhuoju 0.2 before structure refactor`）  
重构分支：`refactor/v0.2-structure`

## 基线闸门

- `pnpm verify`：退出码 `0`。
- Vendor：58 通过。
- Core：55 通过。
- Web：50 个文件、262 通过。
- API/脚本：109 通过、3 个 PostgreSQL 测试跳过。
- Playwright：24/24 通过。
- 本地搜索 P95：3.44ms。
- 主入口 JS：878.25kB，gzip 302.42kB。
- `madge`：无循环依赖。
- `jscpd`：生产代码重复率约 0.07%。

## 生产热点

| 文件 | 行数 | 主要问题 |
| --- | ---: | --- |
| `apps/web/src/styles/global.css` | 2310 | 页面、组件、响应式规则混杂 |
| `apps/web/src/routes/WorkspacePage.tsx` | 992 | 加载、保存、编辑、AI、相似、导出和布局同层 |
| `apps/web/src/features/brief/HomeComposer.tsx` | 868 | 20 个局部状态，覆盖简报、导入、会话和项目创建 |
| `apps/web/src/features/ai/WorkspaceAiPanel.tsx` | 774 | 配置、请求、兼容、采用和结果展示同层 |
| `apps/web/src/features/drafts/DraftLibrary.tsx` | 525 | 数据查询、筛选、回收站和 UI 同层 |

## 确认死代码

- `features/editor/commands.ts`
- `features/editor/projectStore.ts`
- `features/brief/RouteChooser.tsx`
- `features/editor/draftImport.ts`
- `lib/db/recovery.ts`
- `lib/telemetry/client.ts`
- `lib/telemetry/events.ts`
- `features/settings/PrivacySettings.tsx`

## 未使用运行时依赖

- `@radix-ui/react-dialog`
- `@radix-ui/react-popover`
- `@radix-ui/react-select`
- `@radix-ui/react-switch`
- `@radix-ui/react-tabs`
- `@radix-ui/react-tooltip`
- `@tanstack/react-query`
- `zustand`

## 保持不动的边界

- `packages/poetry-core` 的领域类型、格律、韵书和 provenance。
- `PoemProject`、`CreationContext` 和导出 JSON。
- IndexedDB schema 与迁移历史。
- 现有 `/v1` API envelope（遥测端点除外）。

## 重构后结果

- 初始入口 JS 从 878.25kB 降至 491.68kB；工作台成为独立 333.72kB chunk。
- 主 CSS 从单文件 2721 行拆为 8 个页面域文件，最大 489 行，导入顺序保持不变。
- `WorkspacePage` 从 992 行降至 572 行，持久化、文档操作和上下文侧栏已拆出。
- `HomeComposer` 从 868 行降至 8 行；创建状态和视图分离。
- `WorkspaceAiPanel` 从 774 行降至 272 行；请求编排进入 `useWorkspaceAi`。
- `DraftLibrary` 从 525 行降至 284 行；数据 hook、筛选、列表和回收站分离。
- 删除约 2280 行死代码和测试，移除 8 个未使用运行时依赖。
- React Hooks 的 rules-of-hooks 与 exhaustive-deps 已作为 ESLint 错误执行。

## 当前残余热点

| 文件 | 行数 | 保留原因 |
| --- | ---: | --- |
| `useWorkspaceAi.ts` | 600 | 请求、取消、兼容、候选和采用状态属于同一并发契约 |
| `useCreationComposer.ts` | 589 | 创建状态与会话快照必须一致，暂不再机械拆分 |
| `WorkspacePage.tsx` | 572 | 主要是页面区域组合与相似检查交互，业务操作已下沉 |
| `poetry-core/schema.ts` | 475 | 领域契约集中且测试充分，拆分收益低于漂移风险 |

这些文件未达到初始 350 行目标，但已达到“职责可命名、测试可定位”的主要目的。后续只有在新增功能实际需要时才继续拆分，避免为行数把原子状态切成跨文件耦合。
