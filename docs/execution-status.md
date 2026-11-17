# 琢句 V1 执行状态

状态值：`PENDING`、`IN_PROGRESS`、`PASS`、`BLOCKED_EXTERNAL`。

| Task | 名称 | 状态 | Commit | 证据 |
| --- | --- | --- | --- | --- |
| 1 | 初始化独立仓库和项目治理 | PASS | `1a21374` | `scripts/verify.ps1`; `pnpm verify` |
| 2 | 建立 Web、Core、API 三工程骨架 | PASS | `1918440` | `pnpm build`; `pnpm test`; API health test |
| 3 | 实现领域类型、Zod Schema 和形式定义 | PASS | `88b26f1` | `poetry-core` 26 tests; `pnpm typecheck`; `pnpm build` |
| 4 | 实现 IndexedDB 项目仓库和本地恢复 | PASS | `2fc1b30` | `projectRepository` 6 tests; upgrade-retention test |
| 5 | 实现项目命令、撤销重做和关键快照 | PASS | `81201fd` | `projectStore` 8 tests; `snapshots` 1 test |
| 6 | 实现应用壳、路由、设计 token 和只读降级 | PASS | `1fee220` | route/error tests; 2 screenshots; console errors 0 |
| 7 | 实现熟练度选择、统一入口和可编辑创作简报 | PASS | `743deb3` | 5 parser tests; 3 flow tests; home/workspace screenshots |
| 8 | 实现结构化诗句网格和中文 IME | PASS | `7d11337` | PoemGrid 5 tests; working-tree integration; build |
| 9 | 实现四级锁定、字符区间和集句转化用 | PASS | `2f847ef` | 5 Core provenance tests; 4 lock/badge tests; workspace integration |
| 10 | 实现整稿导入、诗体映射、改体和改韵 | PASS | `d872990` | 9 focused tests; form/rhyme snapshot previews; workspace controls |
| 11 | 接入格律、韵书和逐字面板 | PASS | `0c4a8b6` | 10 Core meter tests; browser subentry; `docs/self-acceptance/K1-local-core.md` |
| 12 | 构建固定语料、首批典故库和离线核心包 | BLOCKED_EXTERNAL | `fbc3753` | 0 formal allusions; strict verifier exits 1; no manifest |
| 13 | 实现离线 Web Worker 搜索和资料库 | PASS | `8f6ed2d` | 6 focused tests; worker build; empty-pack state visible |
| 14 | 实现 PWA 和数据包手动更新 | PASS | `7d27889` | 2 pack tests; offline Playwright E2E; formal pack unavailable |
| 15 | 实现文本、JSON、关键快照和损坏恢复 | PASS | `f5a8753` | 4 export tests; offline TXT/JSON download E2E |
| 16 | 建立 FastAPI 安全外壳和统一错误协议 | PASS | `47b4a2a` | 19 API tests; unified errors; URL/DNS guard; redaction |
| 17 | 建立 PostgreSQL 公共索引和迁移 | BLOCKED_EXTERNAL | `47feaad` | 4 schema tests; offline SQL compiles; live PostgreSQL skipped |
| 18 | 导入语料、生成向量和实现混合检索 | BLOCKED_EXTERNAL | `19732ad` | 7 focused ranker/API tests; live pgvector unavailable |
| 19 | 实现 BYOK 联网证据搜索 | PASS | `3bbf213` | 6 focused evidence/provider tests; fake search only |
| 20 | 实现按需相似度和重复检查 | BLOCKED_EXTERNAL | `52c655b` | 4 focused tests; live pg_trgm unavailable |
| 21 | 实现安全 BYOK 模型客户端 | PASS | `c7ae7d8` | 10 focused security/output tests; K3 |
| 22 | 实现创作简报解析和三条立意路线 | PASS | `b0a1a6a` | 3 API schema/service tests; 2 route UI tests |
| 23 | 实现局部候选和严格前端复验 | PASS | `f44f50d` | 2 schema tests; 4 local/UI tests |
| 24 | 实现三份独立初稿、逐句采用和整体鉴赏 | PASS | `b93793e` | 5 backend tests; 1 compare UI test; lock validation |
| 25 | 整合 AI 侧栏、会话偏好和完整工作台 | PASS | `4040c59` | 6 focused tests; K4; 2 E2E |
| 26 | 实现 PNG 诗笺和完整来源声明 | PASS | `960705d` | 2 PoemCard tests; PNG download E2E |
| 27 | 实现匿名事件和隐私控制 | BLOCKED_EXTERNAL | `de79d4a` | 3 API tests; 2 telemetry tests; DB persistence unverified |
| 28 | 完成 CI、Docker 和腾讯云部署配置 | BLOCKED_EXTERNAL | `fb41a18` | 3 config tests; live Tencent deployment unavailable |
| 29 | 完成全量 E2E、可访问性和性能验收 | PASS | `58ee552` | 14 Playwright tests; Axe 0 critical/serious; local search P95 10.27ms |
| 30 | 最终 AI 自验收和交付 | BLOCKED_EXTERNAL | `792f430` | K5; DeepSeek Web settings; formal corpus/manifest/database/deploy/user test blocked |

## K1–K5

| 节点 | 状态 | 报告 |
| --- | --- | --- |
| K1 本地创作核心 | PASS | `docs/self-acceptance/K1-local-core.md` |
| K2 离线闭环 | BLOCKED_EXTERNAL | `docs/self-acceptance/K2-offline.md` |
| K3 检索与证据 | BLOCKED_EXTERNAL | `docs/self-acceptance/K3-retrieval.md` |
| K4 AI 协作 | PASS | `docs/self-acceptance/K4-ai.md` |
| K5 发布 | BLOCKED_EXTERNAL | `docs/self-acceptance/K5-release.md` |
