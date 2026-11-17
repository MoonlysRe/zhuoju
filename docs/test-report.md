# 琢句 V1 测试报告

## 结论

- 日期：2026-11-17
- 分支：`feat/v1-zhuoju`
- 被测基线：`8377d65`
- 本地可执行面：通过
- 最终发布结论：`BLOCKED_EXTERNAL`

浏览器主流程、单元测试、类型检查、构建、本地离线闭环、可访问性和本地搜索性能均已通过。正式 300 条典故、离线数据包、真实 PostgreSQL 集成、线上部署和真实用户测试仍未完成，因此不能标记 `SELF_ACCEPTED`。

## 环境

- Windows 10/11 工作区
- Node.js 22
- pnpm 12.4.2
- Python 3.13
- Chrome（本机安装，Playwright 未批量下载浏览器）
- PostgreSQL 集成环境：未提供 `TEST_DATABASE_URL`
- 真实后台 DeepSeek Key：未使用

## 命令矩阵

| 命令 | 退出码 | 结果 |
| --- | ---: | --- |
| `pnpm lint` | 0 | vendor、Core、Web 和根工作区通过 |
| `pnpm typecheck` | 0 | 三个 TypeScript 工作区通过 |
| `pnpm test -- --run` | 0 | vendor 58、Core 41、Web 85，共 184 通过 |
| `pnpm build` | 0 | vendor、Core、Web 构建通过；保留 bundle 大小警告 |
| `.\.venv\Scripts\python -m ruff check apps/api scripts` | 0 | 通过 |
| `.\.venv\Scripts\python -m pytest apps/api/tests scripts/tests -q` | 0 | 84 通过，3 个 PostgreSQL 测试按明确原因跳过 |
| `pnpm test:e2e` | 0 | Playwright 15/15 通过 |
| `.\.venv\Scripts\python scripts\verify_acceptance.py` | 0 | 验收证据与 `BLOCKED_EXTERNAL` 结论一致 |
| `.\.venv\Scripts\python scripts\verify_acceptance.py --require-accepted` | 1 | 按预期拒绝未完成的正式发布 |
| `pnpm verify` | 0 | 全量顺序验收与发布证据检查通过 |

## 浏览器覆盖

| 场景 | 证据 |
| --- | --- |
| 题意 → 可编辑创作简报 → 七绝 | `home-to-poem.spec.ts` |
| Web 设置页一次配置并修改 DeepSeek Key/模型 | `deepseek-settings.spec.ts` |
| 单句起笔 → 所选诗体第一句 | `line-to-poem.spec.ts` |
| 正式材料缺失 → 不伪造卡片；DeepSeek 官方搜索返回待核实网页 | `material-to-poem.spec.ts` |
| 整稿导入 → 改体预览 → 确认应用 | `import-and-form-change.spec.ts` |
| 原创 + 明示集句 + 化用 + AI 来源并存 | `mixed-provenance.spec.ts` |
| 无浏览器 Key、无网络仍可编辑 | `no-key-offline.spec.ts` |
| 相似度只在点击后请求，可标为集句 | `similarity-and-export.spec.ts` |
| 后台 DeepSeek 三候选/三初稿显式采用，失败不改稿 | `byok-ai-flow.spec.ts` |
| 离线壳、刷新、检索、格律、TXT/JSON | `offline.spec.ts` |
| PNG 来源与 AI 声明 | `export.spec.ts` |
| 390×844 只读 | `workspace.a11y.spec.ts` |

所有浏览器请求均使用 mock DeepSeek API。没有向真实 DeepSeek、其他搜索供应商或腾讯云发送数据。

## 可访问性

使用 `@axe-core/playwright` 检查首页和工作台：

- critical：0
- serious：0
- 主导航、表单标签、按钮名称和错误状态均可由可访问角色定位。
- 390×844 跳转只读页，并显示明确原因。

## 性能

本地搜索使用 10,000 条固定 fixture，加载一次索引，执行 50 次查询：

- 查询类型：关键词、五言/七言过滤、作者、朝代、组合过滤。
- P95：`9.83–10.31ms`。
- 门槛：`<300ms`。
- 该结果只代表纯 `LocalSearchEngine`，不代表 PostgreSQL 服务端检索。

构建产物主 Web chunk 约 776kB，仍有 Vite 大于 500kB 的警告；没有阻塞本轮功能验收，已列入 K5 残余风险。

## 视觉证据

- `artifacts/visual/workspace-1440x900.png`：可编辑，无横向溢出。
- `artifacts/visual/workspace-1024x768.png`：可编辑，无横向溢出。
- `artifacts/visual/workspace-390x844.png`：只读提示清楚。

截图保持 gitignored，仅生成上述三张必要图片，未做批量素材下载。

## 未运行项

- 3 个 PostgreSQL 集成测试：缺少 `TEST_DATABASE_URL`。
- 真实 pgvector/pg_trgm 查询质量与延迟。
- 腾讯云镜像部署、公网访问和线上 smoke test。
- 真实后台 DeepSeek Key 的模型、Search API 质量、计费、限额和地区网络。
- 真实用户测试 7/10 目标。
- 正式 300 条典故和真实离线 manifest/数据包。

## 事实与许可复核

- `data/sources.lock.json` 的五个固定来源均在 `THIRD_PARTY_NOTICES.md` 中记录 repository 和 commit。
- 未许可的 `rococostudio/Allusion_detection` 未进入正式数据锁。
- 正式来源只允许 `primary` 或 `secondary`；AI 联想与 AI 摘要不得进入正式证据层。
- `primary` 记录必须有原文、来源名、HTTP(S) URL、核对时间和 64 位小写 SHA-256。
- 当前正式典故为 0 条，因此不会把空数据或 fixture 冒充发布数据。
