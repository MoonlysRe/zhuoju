# 琢句

面向中国古典诗词创作者与学习者的本地优先创作工作台。人负责判断和取舍，系统负责结构化编辑、确定性检查、材料整理与可追溯记录。

已发布内测基线为 `0.3.0`，当前开发分支为 `dev/v0.5`，版本号为 `0.5.0-dev.0`。V0.5 延续 V0.4 的创作上下文与简报，首轮改进起笔原文留存、草稿全文检索和试句格律预检。0.3 的功能与验收范围见[内测版说明](docs/release-notes.md)。正式典故语料、生产 PostgreSQL 接入、线上部署和大规模外部用户测试仍未完成，正式发布结论为 `BLOCKED_EXTERNAL`。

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

- AI 不自动落字，不修改锁定内容，不提供一键完成整首诗的主动作。
- 不提供“100% 原创认证”“权威典故”或综合“诗力分”。
- 首版无账号、云草稿、社区、收藏和公开作品页。
- 格律与出处提示不阻止保存或导出。

## 环境

- Node.js 22
- pnpm `12.4.2`
- Python 3.13
- 桌面版 Chrome（本地 Playwright 可使用本机 Chrome）
- DeepSeek API Key 在应用设置页填写一次；默认 Base URL 为 `https://api.deepseek.com`

## 安装

在仓库根目录执行：

```powershell
pnpm install
python -m venv .venv
.\.venv\Scripts\python -m pip install -e ".\apps\api[dev]"
```

macOS/Linux 将最后一行的 Python 路径换为 `.venv/bin/python`。

## 本机内测版

完成一次安装后，直接双击项目根目录的：

```text
启动琢句内测版.cmd
```

启动器会先用 `pnpm build` 构建生产包，再以本地预览方式同时启动 Web 和 API，等待服务就绪后自动打开浏览器。构建步骤保证 Service Worker、离线预缓存清单和分片数据包行为与真实发布形态一致；首次启动或改过代码后会多花一点构建时间。使用期间保持启动窗口开启；关闭窗口会停止两个服务。在控制台按 `Ctrl+C` 时，如出现终止批处理确认，输入 `Y`。

也可以在终端运行：

```powershell
pnpm beta
```

该入口只在本机 `127.0.0.1` 运行，不向局域网或公网开放。启动前若缺少 `.venv` 或 Web 依赖，窗口会显示对应的初始化提示。

## 运行

启动 Web 开发服务器：

```powershell
pnpm dev:web
```

另开终端启动 API：

```powershell
.\.venv\Scripts\python -m uvicorn app.main:app --app-dir apps\api --reload
```

开发服务器会把 `/v1` 和 `/health` 代理到 `http://127.0.0.1:8000`。如 API 使用其他端口，设置 `ZHUOJU_API_TARGET`。

前端生产预览与全量 Playwright：

```powershell
pnpm build
pnpm test:e2e
```

## 后台 DeepSeek

AI 与搜索共享一套后台 DeepSeek 配置：

- 在“设置 → AI 服务”填写 DeepSeek API Key，选择 `deepseek-flash` 或 `deepseek-v4-pro`，保存后立即生效。
- 设置页可随时更换 Key 和模型；编辑模型时 Key 留空即可保留当前 Key。
- Key 只存在后台服务进程内存，页面不会回显，服务重启后需要重新填写。
- `DEEPSEEK_BASE_URL` 固定为 `https://api.deepseek.com`。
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

诗稿默认只保存在浏览器 IndexedDB。服务端不持久化草稿、提示、搜索查询、模型输出或 Key。DeepSeek Key 只存在后台进程内存。0.2 不发送匿名事件，设置页也不再展示未接线的统计开关。详见 `docs/privacy.md`。

## 已知限制

- 已生成 90,000 条公版诗词内测语料和 48.5MB 离线包，统一标记为二手材料；人工核验典故仍为 0/300。
- 本地相似句检查已用固定语料回退；`TEST_DATABASE_URL` 仍缺失，3 个 PostgreSQL/pgvector/pg_trgm 集成测试跳过。
- 腾讯云凭据和托管环境缺失，线上 smoke test 未执行。
- 真实用户测试 7/10 目标未执行，AI 不代填。
- 主 Web bundle 仍有大于 500kB 的构建警告，未作为本轮发布阻塞。

完整说明见 `docs/known-limitations.md`。

## 文档

- 产品规格：`docs/product-plan.md`
- 文档索引：`docs/README.md`
- 架构总览：`docs/architecture/overview.md`
- 代码健康：`docs/architecture/code-health.md`
- 历史执行计划：`docs/execution-plan.md`
- 执行台账：`docs/execution-status.md`
- 测试报告：`docs/test-report.md`
- 发布说明：`docs/release-notes.md`
- 部署说明：`docs/deployment.md`
- 来源与许可：`docs/data-provenance.md`、`THIRD_PARTY_NOTICES.md`

## 许可

项目代码使用 MIT 许可证。诗词、韵表、模型与第三方工具的固定 commit、用途和许可记录在 `THIRD_PARTY_NOTICES.md` 与 `data/sources.lock.json`；已复制到仓库的许可证位于 `data/licenses/`。
