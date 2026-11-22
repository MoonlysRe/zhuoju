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
