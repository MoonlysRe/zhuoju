# 琢句 V1 执行状态

状态值：`PENDING`、`IN_PROGRESS`、`PASS`、`BLOCKED_EXTERNAL`。

> 2026-11-17 计划 × 代码差异复核（30/30 覆盖）见 [`docs/plan-code-gap.md`](./plan-code-gap.md)。状态列由 `scripts/verify_acceptance.py` 锁定为上述四值，因此任务级差异（11 VERIFIED / 18 PARTIAL / 1 FALSE-CLAIM）只登记在该报告内，不进入本表状态列。

| Task | 名称 | 状态 | Commit | 证据 |
| --- | --- | --- | --- | --- |
| 1 | 初始化独立仓库和项目治理 | PASS | `1a21374` | `scripts/verify.ps1`; `pnpm verify` |
| 2 | 建立 Web、Core、API 三工程骨架 | PASS | `1918440` | `pnpm build`; `pnpm test`; API health test |
| 3 | 实现领域类型、Zod Schema 和形式定义 | PASS | `88b26f1` | `poetry-core` 55 tests（2026-11-22 当前）；`pnpm typecheck`; `pnpm build` |
| 4 | 实现 IndexedDB 项目仓库和本地恢复 | PASS | `2fc1b30` | `projectRepository` 6 tests; upgrade-retention test |
| 5 | 实现项目命令、撤销重做和关键快照 | PASS | `81201fd` | `projectStore` 8 tests; `snapshots` 1 test |
| 6 | 实现应用壳、路由、设计 token 和只读降级 | PASS | `1fee220` | route/error tests; 2 screenshots; console errors 0 |
| 7 | 实现熟练度选择、统一入口和可编辑创作简报 | PASS | `743deb3` | 5 parser tests; 3 flow tests; home/workspace screenshots |
| 8 | 实现结构化诗句网格和中文 IME | PASS | `7d11337` | PoemGrid 5 tests; working-tree integration; build |
| 9 | 实现四级锁定、字符区间和集句转化用 | PASS | `2f847ef` | 5 Core provenance tests; 4 lock/badge tests; workspace integration |
| 10 | 实现整稿导入、诗体映射、改体和改韵 | PASS | `d872990` | 9 focused tests; form/rhyme snapshot previews; workspace controls |
| 11 | 接入格律、韵书和逐字面板 | PASS | `0c4a8b6` | 10 Core meter tests; browser subentry; `docs/self-acceptance/K1-local-core.md` |
| 12 | 构建固定语料、首批典故库和离线核心包 | PASS | `working tree` | 562,479 unique poetry lines; 360 verified secondary allusions; 113+4 shards; strict validator and manifest pass |
| 13 | 实现离线 Web Worker 搜索和资料库 | PASS | `8f6ed2d` | 6 focused tests; worker build; empty-pack state visible |
| 14 | 实现 PWA 和数据包手动更新 | PASS | `7d27889` | 2 pack tests; offline Playwright E2E; formal pack unavailable |
| 15 | 实现文本、JSON、关键快照和损坏恢复 | PASS | `f5a8753` | 4 export tests; offline TXT/JSON download E2E |
| 16 | 建立 FastAPI 安全外壳和统一错误协议 | PASS | `47b4a2a` | 19 API tests; unified errors; URL/DNS guard; redaction |
| 17 | 建立 PostgreSQL 公共索引和迁移 | PASS | `47feaad` | 4 schema contract tests；2026-11-22 在真实 PostgreSQL 16.16 上 `CREATE EXTENSION pg_trgm/vector` + `metadata.create_all` + 表清单断言通过（`test_postgres_schema.py`）；GIN/HNSW 定义见 `models.py:144-167` 与 `0001_initial.py:149-174` |
| 18 | 导入语料、生成向量和实现混合检索 | BLOCKED_EXTERNAL | `19732ad` | 7 focused ranker/API tests；2026-11-22 真实 PostgreSQL 上混合检索 SQL 通过（`test_search_postgres.py`）。外部阻塞已解除，但**向量生成路径与 `degraded` 降级仍未实现**（`docs/plan-code-gap.md` 任务 18），因此不标 PASS |
| 19 | 实现 BYOK 联网证据搜索 | PASS | `3bbf213` | 范围变更：BYOK 三 provider 与传输测试已于 `8377d65` 随「统一 DeepSeek 官方接口」决策移除，现存 4 条证据测试（`test_evidence_service.py`、`test_evidence_auth.py`）。原「6 focused evidence/provider tests」不再成立，见 `docs/plan-code-gap.md` |
| 20 | 实现按需相似度和重复检查 | PASS | `52c655b` | 4 focused tests；8 条集成测试在真实 PostgreSQL 16.16 通过。候选选择改为 2 字片段 + `LIKE ANY`，由 Python 分类器统一做繁简归一与分级：`空山新雨后` 对繁体库命中 `exact`（山居秋暝 / 王维 / 1.0），单字差异命中 `one_char`；562k 语料实测 0.35–0.47s。不再依赖 pg_trgm |
| 21 | 实现安全 BYOK 模型客户端 | PASS | `c7ae7d8` | 10 focused security/output tests; K3 |
| 22 | 实现创作简报解析和三条立意路线 | PASS | `b0a1a6a` | 3 API schema/service tests; 2 route UI tests |
| 23 | 实现局部候选和严格前端复验 | PASS | `f44f50d` | 2 schema tests; 4 local/UI tests |
| 24 | 实现三份独立初稿、逐句采用和整体鉴赏 | PASS | `b93793e` | 5 backend tests; 1 compare UI test; lock validation |
| 25 | 整合 AI 侧栏、会话偏好和完整工作台 | PASS | `4040c59` | 6 focused tests; K4; 2 E2E |
| 26 | 实现 PNG 诗笺和完整来源声明 | PASS | `960705d` | 2 PoemCard tests; PNG download E2E |
| 27 | 匿名事件移出 0.2 | PASS | `refactor/v0.2-structure` | 前端遥测、隐私开关和 `/v1/events` 已移除；历史表和迁移保留，不再计入 0.2 发布阻塞 |
| 28 | 完成 CI、Docker 和腾讯云部署配置 | BLOCKED_EXTERNAL | `fb41a18` | 3 config tests; live Tencent deployment unavailable |
| 29 | 完成全量 E2E、可访问性和性能验收 | PASS | `58ee552` | 24 Playwright tests（2026-11-22 实测 `24 passed`）；Axe 0 critical/serious；local search P95 3.40ms |
| 30 | 最终 AI 自验收和交付 | BLOCKED_EXTERNAL | `2200857` | K5; DeepSeek Web settings; formal corpus/manifest/database/deploy/user test blocked |

## K1–K5

| 节点 | 状态 | 报告 |
| --- | --- | --- |
| K1 本地创作核心 | PASS | `docs/self-acceptance/K1-local-core.md` |
| K2 离线闭环 | BLOCKED_EXTERNAL | `docs/self-acceptance/K2-offline.md` |
| K3 检索与证据 | BLOCKED_EXTERNAL | `docs/self-acceptance/K3-retrieval.md` |
| K4 AI 协作 | PASS | `docs/self-acceptance/K4-ai.md` |
| K5 发布 | BLOCKED_EXTERNAL | `docs/self-acceptance/K5-release.md` |

## Gate A 本地正确性闭环（2026-11-21）

- 状态：`PASS`。
- 范围：相似句目标绑定、无诗体恢复、全部草稿库、统一整稿解析、窄屏只读正文、浏览器数据包更新、AI 配置状态和全量本地闸门。
- 自动化：`pnpm verify` 退出码 0；Web 244、Core 55、API/脚本 109 通过，Playwright 23/23 通过，PostgreSQL 3 项按原因跳过。
- 真实 Edge：完整主路径已执行，见 `docs/audit/2026-11-21-edge-manual-acceptance.md`。
- 生长式上下文：种子、关键问题、三条方向、起承转合骨架和分层参考资料已持久化到项目；工作台可折叠显示，旧项目显示简报兼容回退。
- 真实 DeepSeek：已配置 API 下完成局部候选、三稿、单句采用、整体鉴赏和上下文失效复测。
- 即时修复：短种子误报、删除弹窗焦点、Service Worker 拦截 `/v1/`、正文变化后旧 AI 结果未失效。
- 体验优化：草稿检索/筛选/排序、工作台标题编辑、空稿中性提示、资料库显式样例、AI 等待秒数、SPA 设置返回和相似句完整来源。
- 锁定短句 AI：模型空输出自动重试、锁定约束拦截说明、候选/初稿/鉴赏单结果切换。
- 后续体验项：`docs/audit/2026-11-21-edge-optimization-backlog.md`；AI 候选/三稿/鉴赏请求继续携带完整创作上下文仍待下一批接入。
- 外部发布状态不变：正式典故 0/300、真实 PostgreSQL、生产部署和 10 人外部用户测试仍未完成。

## 0.2 收尾：会话、同步与离线可靠性（2026-11-22）

- 状态：`PASS`（本地产品范围）；发布结论仍为 `BLOCKED_EXTERNAL`。
- 创建前会话：原始输入、简报、问题答案、方向、骨架、导入选择及 AI 中断状态通过版本化本地快照恢复；成功创建后清除。
- 正文版本：新增可选 `bodyRevision/bodyFingerprint/globalAnalysis`，旧项目按需迁移；正文写入、改体、改韵、撤销和快照恢复会推进版本。
- 全局理解：三份初稿和整体鉴赏成功后才更新理解基准；请求期间正文变化会丢弃旧响应，不把旧结果写回新正文。
- 首访离线：Vite 生产构建生成 `sw-precache.json`，Service Worker 预缓存 HTML、JS、CSS 和 search worker；真实 Microsoft Edge 已通过“首次安装 → 直接断网刷新”。
- 数据包：SHA-256 之后增加材料结构校验和完成标记；真实 Edge 已下载 `2026.11.21.2`，刷新设置页后仍显示并允许启用暂存版本。
- 项目数据版本：无项目版本优先使用当前草稿建档版本；历史版本不可用时显式回退。真实 Edge 资料库显示“数据版本 2026.11.21.2 / 当前草稿建档版本 2026.11.21.2”。
- 自动化闸门：`pnpm verify` 退出码 `0`；Web 48 文件 254 通过，Core 55，vendor 58，API/脚本 109，Playwright 24/24。
- Edge 证据：`docs/audit/2026-11-22-edge-final-acceptance.md` 与 `docs/audit/2026-11-22-round/15-18` 截图。

## 代码结构优化（2026-11-22）

- 状态：`PASS`（本地结构健康目标）。
- 创建流程、工作台、AI 请求编排、草稿库拆为 hook/视图/领域操作；原用户行为测试保持通过。
- 删除 8 个生产零引用文件和约 2280 行死代码/测试，移除 8 个未使用运行时依赖。
- 遥测移出 0.2；前端遥测、隐私开关和 `/v1/events` 移除，历史数据库模型和迁移保留。
- API、localStorage 和材料 manifest 收口到统一边界；React Hooks 规则作为 ESLint 错误执行。
- 初始入口 JS 878.25kB → 491.68kB；工作台成为独立 333.72kB chunk。
- CSS 2721 行 → 9 个基础/页面域文件，最大 489 行。
- 残余热点：`useWorkspaceAi` 600 行、`useCreationComposer` 589 行、`WorkspacePage` 572 行；因职责一致，本轮停止机械拆分。

## 扩充资料库与典故应用（2026-11-22）

- 状态：`PASS`（本地数据与应用链路）；最终发布仍为 `BLOCKED_EXTERNAL`。
- 诗词语料扩展到 562,479 条唯一诗句；五言 306,579、七言 255,900。
- `Werneror/Poetry` 的 33 个固定 CSV 逐文件通过 Git blob SHA-1 与
  SHA-256 校验；原始 ZIP 流截断，因此不伪造归档级哈希。
- 从 MIT 许可的固定 `mapull/chinese-dictionary` 数据提取 360 条
  `verified` 二级典故，覆盖 314 个原典题名；严格校验通过。
- 生成版本 `2026.11.22` 分片包：113 个诗词分片、4 个典故分片，
  558,077,342 字节，manifest 全部文件哈希通过。
- 设置页支持目录安装与可选完整离线安装、已用/可清理空间，以及被草稿引用
  版本的保护。
- 定向 E2E：典故检索/加入/刷新恢复、失败详情降级和缓存离线检索全部通过。
- 全量测试按用户要求未运行；本轮定向证据见 `docs/test-report.md`。
- 已知优化项：诗词目录仍包含完整检索字段（约 266.0 MiB），与正文分片重复，
  尚未达到轻量目录目标。

## 内测可用性收口（2026-11-22 架构治理轮）

- 状态：`PASS`（本地闸门真实全绿）；发布结论仍为 `BLOCKED_EXTERNAL`。
- 目标：不扩功能，先把"文档说通过、工作树其实红"的状态修正为可验证。
- 材料清单：`MaterialCorpusRepository` 统一归一化 `legacy-single-file` 与 `sharded-v1`，
  `/v1/data/manifest` 现在如实报告版本、格式、诗词条数与典故条数；
  `POST /v1/similarity` 在分片包下明确返回不可用，不再冒充"没有相似句"。
- 内测启动器：改为 `pnpm build` + `vite preview`，构建失败显式报错；`preview` 补齐
  `/v1` 与 `/health` 代理，离线壳与 Service Worker 与发布形态一致。
- 证据链：E2E 建稿文案改为引用 `formSuggestionPrimaryAction()` 单一来源；
  资料库版本与条数由随站点发布的 `latest.json` 推导；上下文侧栏 `summary` 增加
  独立测试锚点；重型语料改由确定性分片夹具覆盖。
- 能力处置：按"明确标记移除"处理空壳能力，见 `docs/known-limitations.md`
  「内测期明确移除的能力」。
- 自动化：`pnpm verify` 退出码 `0`；Web 60 文件/325、Core 58、vendor 58、
  Python 146 通过 + 3 跳过、Playwright 27/27、本地搜索 P95 3.09ms；
  入口 JS 461.69kB，工作台 chunk 338.66kB。
- 残余关键项：轻量诗词目录（约 266 MiB 重复）与服务端本地相似回退的恢复，
  是下一阶段第一优先；其次才是 PostgreSQL、云部署与外部用户测试。

## 轻量诗词目录（P1-A，2026-11-22）

- 状态：`PASS`（本地范围）。
- 目录编码 `materials-columns-v1` 落地：来源、诗级元数据、句键唯一化，列式存储。
- 体积：诗词目录 278,604,551 → 49,756,197 字节；分片包 558,077,342 → 329,228,988；
  站点 `dist` 627 MB → 316 MB（另删除两个 legacy 单文件包目录各约 47 MB）。
- 单一编码器 `scripts/poetry_catalog.py`，构建 `build_sharded_pack.py` 与迁移
  `slim_poetry_catalog.py` 共用；Web 展开在 `lib/data/materialColumns.ts`。
- 证据：`pnpm verify` 退出码 `0`；Playwright 27/27；Web 61 文件/336；Python 160 + 3 跳过；
  解码与分片逐字段比对 2,002 条一致。
- 未完成：服务端本地相似回退（P1-B，需紧凑索引或 PostgreSQL）。

## 0.3.0 内测版（2026-11-22）

- 状态：`PASS`（本地范围）；发布结论仍为 `BLOCKED_EXTERNAL`。
- 版本：根 `package.json` 与 `apps/web/package.json` 为 `0.3.0`；页脚版本由构建注入，
  不再硬编码。0.2 以 `v0.2.0` 标签 + `backup/v0.2.0` 分支保留，已用独立工作树验证可还原。
- UI 优化：相似结果分档改为「逐字一致 / 差 N 字 / 百分比 / 题材相关」；相似结果可整体关闭；
  未配置 Key 时不再请求 `/v1/brief` 并明示原因；资料库可直接安装离线数据包；
  通知块内操作按钮与标题层级统一。
- 闸门：`pnpm verify` 退出码 `0`；Playwright 27/27；Web 61 文件/345；Core 58；vendor 58；
  Python 160 通过 + 8 跳过；真实浏览器复核页脚显示 `版本 0.3.0`、控制台 0 错误。
