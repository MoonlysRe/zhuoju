# 琢句架构总览

日期：2026-11-22  
版本：0.2

## 模块责任

| 模块 | 责任 | 不允许承担 |
| --- | --- | --- |
| `packages/poetry-core` | 领域类型、Zod 契约、格律、韵书、锁定与来源区间 | React、IndexedDB、网络请求 |
| `apps/web` | 本地创作体验、IndexedDB、Worker 搜索、PWA、API 调用编排 | 持久化模型 Key、把 AI 结果直接写入正文 |
| `apps/api` | 无状态模型调用、DeepSeek 搜索、材料 manifest 与本地相似回退 | 保存草稿、提示、Key 或未采用模型输出 |
| `data` / `scripts` | 固定语料、manifest、许可和可重建数据包 | 伪造未核验来源 |
| `docs` | 当前事实、历史计划、验收和限制 | 用历史计划覆盖当前代码事实 |

## Web 分层

### 应用与路由

- `src/app` 管应用壳、错误边界、路由和 Service Worker 注册。
- 首页静态加载；工作台、资料库、设置、草稿库和只读页按路由懒加载。
- 离线预缓存清单由 Vite 构建生成，包含全部 route chunk 和 search worker。

### 创建流程

`HomeComposer` 只选择首页或确认页：

- `useCreationComposer` 管会话恢复、简报状态、草稿导入、参考材料和本地项目创建。
- `HomeLandingView`、`BriefConfirmationView`、`DraftImportPreview` 只负责展示和触发动作。
- 本地解析先保证可用，AI 后到只补充问题和方向。

### 工作台

`WorkspacePage` 组合工作台区域：

- `useWorkspaceProject` 管仓库加载、自动保存队列、撤销/重做和最后项目指针。
- `useWorkspaceOperations` 管正文、锁定、简报、上下文问题、方向、改体改韵、AI 采用和正文版本同步。
- `WorkspaceContextSidebar` 只展示正式上下文或旧项目兼容简报。
- `WorkspaceAiPanel` 只展示 AI 状态；`useWorkspaceAi` 管请求、取消、旧响应丢弃和兼容降级。
- `useAiConfiguration` 是 `/v1/assistant/config` 探测的单一来源，AI 面板与意象复核共用。
- `useSimilarityCheck` 管按需逐句/全篇相似检查和逐句过期。
- `useImageryCheck` 管按需意象相近检查，`ImageryDialog` 是只读面板（无集句/化用动作）。
- `CheckModule` 把当前句查重、全篇查重和意象相近合并在一个「查重与意象」区：方式按钮选择并触发对应 hook，结果区只显示当前方式的状态和面板。

## API 分层

- `api/v1/*` 只定义 HTTP 边界。
- `schemas/*` 定义请求和响应契约。
- `services/*` 管供应商、检索、相似和材料读取。
- `MaterialCorpusRepository` 是 manifest 与材料路径的唯一解析入口，把 `legacy-single-file` 与 `sharded-v1` 统一归一化为 `MaterialPack`；路由、相似回退和未来的索引构建共用同一视图，调用方不得自行判断包格式。

## 数据流

### 创建

`输入 → 本地 brief/import parser → seed context → 可选 AI 补充 → repository.createProject → workspace`

### 写作

`用户编辑 → useWorkspaceOperations → advanceCreationStage → commit → save queue → IndexedDB`

### AI

`用户点击 → useWorkspaceAi → /v1/assist/* → 本地校验/展示 → 用户采用 → repository 保存成功 → 正文更新`

### 离线

`在线构建/安装 → sw-precache manifest → CacheStorage → 断网导航 → route chunk 与 worker 可用`

## 当前架构债（2026-11-22）

| 债 | 影响 | 处置 |
| --- | --- | --- |
| 诗词目录已列式化（47.5 MiB） | 首屏体积问题解决；本地相似索引已从列式目录恢复，但索引常驻内存与首次构建成本仍在 | 目录编码与服务端本地相似索引均已落地（P1-B）；562k 行合成基准见 `docs/test-report.md` |
| 意象检索靠人工词表（217 条） | 词表外的意象识别不到，长尾意象缺召回；「同诗聚合/意象家族」尚未实现 | 已落地 P1-C（`/v1/imagery` + 意象面板）；扩词表与聚合策略列入后续 |
| 服务端检索是影子实现 | `/v1/search` 无向量路径、`sourceTier` 硬编码、无生产调用者 | 内测期标记移除；接 PostgreSQL 时重写 |
| AI 契约缺项目级字段 | `/v1/assist/*` 无 `projectId`，无法做项目级约束或来源忽略 | 与检索一起在服务端重做 |
| 闸门依赖人的自觉 | 允许“按要求不跑全量测试”，文档与工作树会漂移 | 状态变更必须以 `pnpm verify` 全绿为前置 |

## 修改规则

- 新的跨页面业务事实先进入 `poetry-core`，不要复制类型。
- 新的 HTTP 调用使用 `lib/api/client`，不要重新解析 `{ data, error }`。
- 新的 localStorage 使用 `lib/storage/browserStorage` 的键和异常处理。
- AI、相似和材料请求必须只由用户动作触发。
- 页面组件负责组合；网络、持久化和命令式操作进入 hook 或 service。
- CSS 继续按页面域添加，保持 `global.css` 只作为顺序明确的导入入口。
