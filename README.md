# 琢句

面向中国古典诗词创作者与学习者的本地优先创作工作台。人负责判断和取舍，系统负责结构化编辑、确定性检查、材料整理与可追溯记录。

当前版本为 `0.1.0` 发布候选。浏览器和自动化验收已通过，但正式典故语料、离线数据包、PostgreSQL 集成、线上部署和真实用户测试仍未完成，因此发布结论为 `BLOCKED_EXTERNAL`。完整证据见 `docs/self-acceptance/K5-release.md`。

## 能力

- 五绝、七绝、五律、七律的结构化按句编辑。
- 平水韵、中华新韵、中华通韵的确定性格律检查。
- 字、词、句、联四级锁定，以及最近编辑、关键快照和本地恢复。
- 原创、明示集句、化用、AI 草稿和 AI 后改写的来源追踪。
- 整稿导入、改体和改韵预览；确认后才应用变更。
- 本地 Web Worker 材料搜索，以及后台统一 DeepSeek Key 的官方联网搜索。
- 用户按钮触发的局部候选、三份独立初稿、六维鉴赏和按需相似古句检查。
- TXT、JSON 与带固定来源声明的 PNG 诗笺导出。
- PWA 离线壳、版本化数据包的哈希校验和手动启用。

## 产品边界

- 小于 960px 为只读，移动端不提供编辑。
- AI 不自动落字，不修改锁定内容，不提供一键完成整首诗的主动作。
- 不提供“100% 原创认证”“权威典故”或综合“诗力分”。
- 首版无账号、云草稿、社区、收藏和公开作品页。
- 格律与出处提示不阻止保存或导出。

## 环境

- Node.js 22
- pnpm `12.4.2`
- Python 3.13
- 桌面版 Chrome（本地 Playwright 可使用本机 Chrome）
- 后台环境变量 `DEEPSEEK_API_KEY`；默认 Base URL 为 `https://api.deepseek.com`，默认模型为 `deepseek-flash`

## 安装

在仓库根目录执行：

```powershell
pnpm install
python -m venv .venv
.\.venv\Scripts\python -m pip install -e ".\apps\api[dev]"
```

macOS/Linux 将最后一行的 Python 路径换为 `.venv/bin/python`。

## 运行

启动 Web 开发服务器：

```powershell
pnpm dev:web
```

另开终端启动 API：

```powershell
powershell -ExecutionPolicy Bypass -File scripts\start-api.ps1 -Reload
```

脚本在进程环境没有 Key 时会安全提示一次；Key 不写入浏览器、文件或数据库。生产环境应由密钥管理服务注入 `DEEPSEEK_API_KEY`。

开发服务器会把 `/v1` 和 `/health` 代理到 `http://127.0.0.1:8000`。如 API 使用其他端口，设置 `ZHUOJU_API_TARGET`。

前端生产预览与全量 Playwright：

```powershell
pnpm build
pnpm test:e2e
```

## 后台 DeepSeek

AI 与搜索共享一套后台 DeepSeek 配置：

- 前端不显示、不接收、不提交 API Key。
- `DEEPSEEK_API_KEY` 由环境变量或部署平台密钥管理服务注入，只存在服务进程内存。
- `DEEPSEEK_BASE_URL` 默认 `https://api.deepseek.com`，`DEEPSEEK_MODEL` 默认 `deepseek-flash`。
- AI 使用 OpenAI 兼容 Chat Completions。
- 联网搜索使用 DeepSeek 官方 `POST /v1/tools/search`，返回真实网页标题、URL、摘要、站点、权威度和相关性分数。
- 搜索结果仍属于“待核实网页线索”，不能直接升级为古籍可核实材料。
- DeepSeek 搜索按成功请求计费，不按 Token 或返回条数计费；启用前应确认账户额度。
- 请求只在用户点击具体动作后发送。失败不会修改诗稿。
- 三份初稿和局部候选都在独立区域展示，用户逐句采用。

## 数据构建

正式数据遵循 `data/sources.lock.json` 中的固定 commit 和许可。多数归档的 SHA-256 仍为 `null`，下载脚本会拒绝在没有明确哈希时下载。

数据恢复顺序：

```powershell
.\.venv\Scripts\python scripts\fetch_sources.py --download
.\.venv\Scripts\python scripts\build_corpus.py
.\.venv\Scripts\python scripts\verify_allusions.py --strict
.\.venv\Scripts\python scripts\build_offline_pack.py --version <version>
.\.venv\Scripts\python scripts\build_offline_pack.py --check
```

不得用 AI 联想、无许可仓库、占位卡片或伪造哈希填充正式库。当前状态和恢复门槛见 `docs/data-provenance.md`。

## 测试与验收

常用命令：

```powershell
pnpm lint
pnpm typecheck
pnpm test -- --run
pnpm build
.\.venv\Scripts\python -m ruff check apps/api scripts
.\.venv\Scripts\python -m pytest apps/api/tests scripts/tests -q
pnpm test:e2e
.\.venv\Scripts\python scripts\verify_acceptance.py
```

`pnpm verify` 会按顺序运行上述静态检查、单元测试、构建、Python 测试、浏览器验收和发布证据检查。

`verify_acceptance.py` 默认验证“声明的结论是否与证据一致”。当前允许并期望的结论是 `BLOCKED_EXTERNAL`；如需强制要求完全可发布，使用：

```powershell
.\.venv\Scripts\python scripts\verify_acceptance.py --require-accepted
```

## 隐私与安全

诗稿默认只保存在浏览器 IndexedDB。服务端不持久化草稿、提示、搜索查询、模型输出或 Key。DeepSeek Key 只从后台配置读取。匿名事件仅允许固定字段，并受 Do Not Track 和 Global Privacy Control 控制。详见 `docs/privacy.md`。

## 已知限制

- 正式典故为 0/300，离线 manifest 和数据包未生成。
- `TEST_DATABASE_URL` 缺失，3 个 PostgreSQL/pgvector/pg_trgm 集成测试跳过。
- 腾讯云凭据和托管环境缺失，线上 smoke test 未执行。
- 真实用户测试 7/10 目标未执行，AI 不代填。
- 主 Web bundle 仍有大于 500kB 的构建警告，未作为本轮发布阻塞。

完整说明见 `docs/known-limitations.md`。

## 文档

- 产品规格：`docs/product-plan.md`
- 执行计划：`docs/execution-plan.md`
- 执行台账：`docs/execution-status.md`
- 测试报告：`docs/test-report.md`
- 发布说明：`docs/release-notes.md`
- 部署说明：`docs/deployment.md`
- 来源与许可：`docs/data-provenance.md`、`THIRD_PARTY_NOTICES.md`

## 许可

项目代码使用 MIT 许可证。诗词、韵表、模型与第三方工具的固定 commit、用途和许可记录在 `THIRD_PARTY_NOTICES.md` 与 `data/sources.lock.json`；已复制到仓库的许可证位于 `data/licenses/`。
