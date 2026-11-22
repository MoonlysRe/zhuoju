# 琢句 V1：计划 × 代码 差异复核报告

> 基线：`HEAD 6063bc8`（2026-11-17）｜执行根：`zhuoju/`
> 方式：4 个只读子代理按任务分片出证（`docs/audit/tasks-*.md`）+ 1 个闸门执行员实跑命令（`docs/audit/gates.md`），再由调度方独立复核关键结论。
> 本报告只登记差异，不改动任何源码。分片证据见 `docs/audit/`。

## 0. 结论速览

| 结论 | 数量 | 任务号 |
| --- | ---: | --- |
| `VERIFIED` 计划要求可定位且有断言 | 11 | 2, 3, 4, 5, 6, 8, 9, 10, 13, 16, 24 |
| `PARTIAL` 有实现但测试偏弱或缺一部分 | 18 | 1, 7, 11, 12, 14, 15, 17, 18, 20, 21, 22, 23, 25, 26, 27, 28, 29, 30 |
| `GAP` 计划要求物完全找不到 | 0 | — |
| `FALSE-CLAIM` 状态表声称与事实不符 | 1 | 19 |

一句话判定：**代码主流程真实可运行、闸门本地全绿**；真正的问题不是「代码没写」，而是两类——(a) 有组件/服务写了但**从未接进产品**（22、27），(b) **证据已失效而文档仍在声称**（19）。

## 1. 四档口径

| 档位 | 判定条件 |
| --- | --- |
| `VERIFIED` | 计划要求的行为在代码里可定位，且存在断言该行为的测试（实现与测试都给路径） |
| `PARTIAL` | 实现了但测试缺失/偏弱，或只实现了一部分 |
| `GAP` | 计划要求的东西在仓库里完全找不到 |
| `FALSE-CLAIM` | 状态表声称已完成/已通过，但证据实际不存在或与声称不符 |

状态列**未做任何更改**：`scripts/verify_acceptance.py:52,57` 的正则只接受 `PASS|BLOCKED_EXTERNAL|PENDING|IN_PROGRESS`，`:361-366` 还强制任务 30 与 K5 一致。引入 `PARTIAL` 会直接把闸门弄红，因此本报告的结论档位只活在这份报告里。

## 2. 闸门命令现状（实跑，2026-11-17）

| 命令 | 退出码 | 观测证据 |
| --- | ---: | --- |
| `pnpm verify`（内部 12 步） | 0 | 末行 `Full verification passed.` |
| `pnpm lint` / `pnpm typecheck` | 0 / 0 | eslint / tsc 无报错 |
| `pnpm test -- --run` | 0 | 30 files / 85 tests passed |
| `pnpm build` | 0 | `built in 249ms`；仍有 `>500 kB chunk` 警告 |
| `ruff check apps/api scripts` | 0 | `All checks passed!` |
| `pytest -q -rs` | 0 | `86 passed, 3 skipped` |
| `playwright test` | 0 | `15 passed` |
| `scripts/verify_acceptance.py` | 0 | verdict `BLOCKED_EXTERNAL`（外部阻塞，非红灯） |

唯一缺证：3 个 PostgreSQL 集成测试被 `skipif` 跳过（`test_postgres_schema.py:14`、`test_search_postgres.py:13`、`test_similarity_postgres.py:14`），因无 `TEST_DATABASE_URL`。

## 3. 逐任务结论（30/30）

| # | 计划要点 | 结论 | 关键差异与证据 |
| ---: | --- | --- | --- |
| 1 | 仓库与治理文件 | PARTIAL | 12 个治理文件齐备；但 `package.json:6` 是 `pnpm@12.4.2`，计划第 11 行要求 `10.9.8`，该偏离只在 `README.md:30` 出现，`docs/decisions.md` 未登记 |
| 2 | 三工程骨架 | VERIFIED | `test_health.py:8-14` ↔ `app/main.py:178-180`；`smoke.test.ts:7` |
| 3 | 领域类型与 Zod | VERIFIED | `schema.ts` 全 `.strict()`（:44,149,178,238,254）；拒绝用例 `schema.test.ts:48,54,61,67,78`。注：状态表「26 tests」为当时历史值，今日 poetry-core 实为 41 tests |
| 4 | IndexedDB 仓库 | VERIFIED | 损坏记录 `projectRepository.ts:32-46`；升级保留旧库真断言 `projectRepository.test.ts:113`（:142） |
| 5 | 命令与撤销 | VERIFIED | 7 命令 apply/invert `commands.ts:38-377`；100 步上限 `projectStore.ts:67` + 断言 |
| 6 | 应用壳与只读降级 | VERIFIED | `useViewport.ts:3,11` + `router.tsx:12-21`；真断言 `router.test.tsx:56`（800px→只读）；截图实测 1440×900 / 1024×768 |
| 7 | 熟练度与简报 | PARTIAL | 「首次只问一次 / 默认 beginner」有实现（`HomeComposer.tsx:33,58-63`）无断言——两条流程测试都先点「跳过，按入门开始」（`briefFlow.test.tsx:77,102`）；状态表「3 flow tests」实际计数已变 |
| 8 | 诗句网格与 IME | VERIFIED | 独立 `compositionDraft` `LineEditor.tsx:44,75-84`；`PoemGrid.test.tsx` 5 条 |
| 9 | 四级锁定与集句转化用 | VERIFIED | 硬不变量成立：`provenance.ts:226-232` 把被改动的 `exact_quote` 改写为 `adaptation` 并留 `originalText`；断言 `provenance.test.ts:62-76`。保留：`:210-215` 变长直接抛 `UNSUPPORTED_EDIT`，即仅等长替换走此路径；`:230` 的 `originalText` 存整行旧文本而非 span 子串 |
| 10 | 整稿导入与改体改韵 | VERIFIED | 9 个用例需把 `tests/e2e/import-and-form-change.spec.ts` 计入（单测实为 8），计数口径未写明 |
| 11 | 格律韵书逐字面板 | PARTIAL | 六类问题、adapter 隔离、平水默认、vendor+双 LICENSE 均在；但**切换新韵/通韵时的解释完全没有实现**（`WorkspacePage.tsx:423-427` 仅三个 option，`FormChangeDialog.tsx:71` 只显示目标韵书名）；「格律错误仍可保存/导出」用面板文案断言代替按钮断言（`MeterPanel.test.tsx:33`） |
| 12 | 固定语料与典故库 | PARTIAL | 阻塞声明与事实一致：`data/curated/allusions.jsonl` 仅 1 字节、`sources.lock.json` 5 处 `sha256: null`、`data/generated/` 不存在、`verify_allusions.py:76-88` strict+0 条时 return 1；缺「许可缺失被拒绝」用例与 300 条实测 |
| 13 | 离线 Worker 搜索 | VERIFIED | 6 focused tests；空数据包时资料库显示阻塞态而非占位典故 |
| 14 | PWA 与数据包更新 | PARTIAL | 哈希不符不替换 `dataPackService.ts:104`、手动激活 `:114` 属实；但 (a) `vite.config.ts` 无 VitePWA/workbox，PWA 靠手写 `public/sw.js`；(b) 「旧项目沿用旧版本指针」只有 `schema.ts:249` 字段 + `DataUpdatePanel.tsx:74` 文案，**无任何按 `dataVersion` 解析数据包的代码**；(c) 包体积 ≤50MB 无实测 |
| 15 | 文本/JSON/快照/恢复 | PARTIAL | 三件套 + `export.test.ts:34,46,56,71` 属实；但「未采用候选不导出」无测试，:46 的 round-trip 用空白项目，未覆盖来源/快照/AI 采纳记录；`recovery.ts:1-4` 只是 re-export |
| 16 | FastAPI 安全外壳 | VERIFIED | 19 条测试计数吻合；SSRF 覆盖 http/localhost/127.0.0.1/10.0.0.1/169.254.169.254/100.100.100.200/[::1]/metadata.google.internal/DNS→私网（`test_url_guard.py:18-49`）；脱敏 `test_redaction.py:4-28` |
| 17 | PG 公共索引与迁移 | PARTIAL | 契约 4 条真断言（`test_schema_contract.py:21-52`）；GIN/HNSW 在 `models.py:144-167` 与 `0001_initial.py:149-174` 可定位；但集成测试 skipif 跳过，且状态表「offline SQL compiles」**仓库内无任何测试或脚本支撑** |
| 18 | 混合检索 | PARTIAL | 排序/过滤/RRF 单测在位（`test_search_ranker.py:54-140`）；但服务端**只有 ILIKE + pg_trgm，无向量查询**；`fuse_and_rank`（`services/search.py:51`）**除测试外无生产调用者**；`degraded` 全仓只在 `schemas/search.py:42` 作默认值出现、无赋值点 → 恒 `False`；`services/search.py:141` 硬编码 `'primary' AS "sourceTier"` |
| 19 | BYOK 联网证据搜索 | **FALSE-CLAIM** | 状态表称「6 focused evidence/provider tests」。但 `test_search_provider_transport.py` 与 `services/search_providers/{base,tavily,serper,searxng}.py` 已在 `8377d65` 删除（`git show --stat 8377d65` 可复核，共删 216 行），目录仅剩 `__pycache__`；现存断言只有 4 条（`test_evidence_service.py:12,66`、`test_evidence_auth.py:31,54`）。计划的 BYOK 三 provider、Key 一次性传入、私网/重定向/超时/鉴权失败测试、域名白名单分级全部未交付 |
| 20 | 相似度检查 | PARTIAL | 四级分类有单测（`test_similarity.py:4-13`）；`integration/test_similarity_postgres.py:8-11` 跳过且仅断言 `isinstance list`（弱） |
| 21 | BYOK 模型客户端 | PARTIAL | 2MB、openai 兼容、`follow_redirects=False`、危险 JSON、Key 不入日志均有实现/断言（`openai_compatible.py:20,93-97,121,138`；`test_llm_client.py:120-209`）；但计划指定的 `apps/api/tests/test_llm_no_log.py` **历史上从未存在**，2MB 与 10s/90s 超时无断言，前端多 provider 入口已收敛为后端单一 DeepSeek |
| 22 | 简报解析与三条立意路线 | PARTIAL | `brief` 服务与 schema 有测试，但 **`RouteChooser` 全仓零生产调用点**（仅 `RouteChooser.test.tsx` 引用），**Web 从不请求 `/v1/brief`**（grep 无命中）→ 三条立意路线未进产品；无「简报编辑不被模型覆盖」断言 |
| 23 | 局部候选与前端复验 | PARTIAL | 后端二次校验 `candidate_service.py:48-64` 无测试；前端无韵部/锁定越界校验；`allowMaterialExpansion` 硬编码 `false`，无「放开后逐条材料状态」；AI 联想采用后 `isAiAssociation` 不落库 |
| 24 | 三份初稿与逐句采用 | VERIFIED | 四项失败测试全部落地并断言；隔离区 `DraftComparePanel.tsx:28-77`；E2E `byok-ai-flow.spec.ts:102-108` |
| 25 | AI 侧栏与完整工作台 | PARTIAL | 「AI 永不自动落字/不改锁定」成立：唯一落字路径 `WorkspacePage.tsx:207-227` → `aiController.ts:26` → `provenance.ts:168-177`，双向断言（`provenance.test.ts:56-57`、`aiController.test.ts:28-48`）；但 **AI 请求体不含 project ID**（`WorkspaceAiPanel.tsx:112-147`）、无「忽略」来源路径、K4「控制台错误 0」在 AI 流程无自动化采集者 |
| 26 | PNG 诗笺与来源声明 | PARTIAL | 来源声明确实进入导出元素且不可关闭，但只有「来源名 · 等级」（`PoemCard.tsx:38-41`），**无 URL / 原文 / 核对日期**；集句标识是全卡聚合而非逐句；`artifacts/visual` 无诗笺样例 |
| 27 | 匿名事件与隐私 | PARTIAL | **`telemetryClient` 零调用点**（`lib/telemetry/client.ts:98` 只有定义）→ 八个事件从未真正发出，属死代码；状态表只写「DB persistence unverified」，未披露未接线 |
| 28 | CI / Docker / 腾讯云 | PARTIAL | `.github/workflows/{ci,deploy}.yml`、`apps/api/Dockerfile`（`USER zhuoju`）、`docs/deployment.md`、`infra/tencent-cloud/*` 均真实存在；但 `scripts/tests/test_ci_config.py:17` 是 `assert "pnpm lens" not in commands` 这类负向守卫（价值近乎为零，非缺陷）；备案边界只在 `infra/tencent-cloud/README.md` |
| 29 | 全量 E2E 与可访问性 | PARTIAL | 状态表「14 Playwright tests」与实测 **15** 不符（K5 自己写 15 passed，两处口径矛盾）；console error 采集只在 2/11 个 spec 使用；mock 层不统一 |
| 30 | 最终自验收与交付 | PARTIAL | `verify.ps1` 八步与 `verify_acceptance.py` 九项齐备，终态 `BLOCKED_EXTERNAL` 诚实；但 K 报告的通过数静态不可复现（今日 Web 100 个 `it(`、pytest 75 个 `def test_` vs K5 声称 184/86） |

## 4. 跨切面发现（比单任务更重要）

1. **证据失效但文档仍在声称（1 处）**：任务 19。这是唯一一处 `PASS` 缺少支撑的地方，根因是 `8377d65` 的**产品决策**（AI 与搜索统一为 DeepSeek 官方接口，已写入 `AGENTS.md`）取代了任务的 BYOK 多供应商范围，但状态表未同步。
2. **写了但从未接线（2 处）**：`RouteChooser`（任务 22 三条立意路线）与 `telemetryClient`（任务 27 八个事件）。二者都有组件/服务与测试，但生产路径零调用——**这是本次最值得优先处理的一类**，因为它同时骗过了单元测试和 E2E。
3. **治理风险（1 处）**：`services/search.py:141` 把 `sourceTier` 硬编码为 `'primary'`。产品的核心承诺是「用户能区分四种来源」，服务端却把分级抹平成最高等级。
4. **声明不足（1 处）**：PNG 诗笺与来源声明的产品承诺是「导出完整来源档案」，实际只有来源名与等级。
5. **计数与口径陈旧（3 处）**：任务 3（26→41）、任务 7（3→4）、任务 29（14→15）。属文档卫生问题，不影响功能。
6. **计划漂移（1 处）**：`package.json:6` 的 `pnpm@12.4.2` vs 计划 `10.9.8`，且未进 `docs/decisions.md`。
7. **弱断言（若干）**：任务 11 的保存/导出用面板文案代替按钮、任务 20 的集成测试只查类型、任务 28 的负向守卫。

## 5. 需人工决策的事项（本轮无凭据，未执行）

| # | 事项 | 为什么不能自动决定 |
| ---: | --- | --- |
| 1 | 是否提供 `TEST_DATABASE_URL`（PG16 + pgvector + pg_trgm） | 3 个集成测试从未真实运行过，任务 17/18/20 的通过与否目前无证据 |
| 2 | 任务 22 / 27 是否接线 | 属写代码，超出本轮「只改 docs」口径 |
| 3 | 任务 19 的范围变更如何登记 | 状态词汇被 `verify_acceptance.py` 锁死为四值，无法表达「被产品决策取代」，需决定是扩词汇（要改脚本）还是永久标注在证据列 |
| 4 | 正式语料与离线 manifest（0/300） | 需数据下载预算与许可确认 |

## 6. 对调度方先前判断的更正

复核开始时我曾判断「`docs/execution-status.md` 落后于代码」。**该判断是错的**：`6063bc8` 只改了 4 行，把 K5、`test-report` 与状态表第 30 行的引用提交由 `792f430` 更正为 `2200857`，属正常维护。同理，`known-limitations.md:39`「尚未配置真实 DeepSeek Key」与事实一致（`test-report.md:21,55` 明写真实 Key 未使用、浏览器请求全部走 mock）。这两处都不需要修改。

## 7. 复核证据留存

| 证据 | 路径 |
| --- | --- |
| 任务 1–8 分片 | `docs/audit/tasks-01-08.md` |
| 任务 9–15 分片 | `docs/audit/tasks-09-15.md` |
| 任务 16–21 分片 | `docs/audit/tasks-16-21.md` |
| 任务 22–30 分片 | `docs/audit/tasks-22-30.md` |
| 闸门命令实测 | `docs/audit/gates.md` |

调度方独立复跑/复读（不采信子代理自报）：`pnpm test -- --run`(0)、`pnpm build`(0)、`pytest -q -rs`(0, 86/3)、`ruff check`(0)、`verify_acceptance.py`(0, `BLOCKED_EXTERNAL`)、`HEAD`=6063bc8、`provenance.ts:226-232`、`FormChangeDialog.tsx:71`、`search_providers/` 目录内容、`git show --stat 8377d65`、`services/search.py:141`、`degraded` 全仓引用、`fuse_and_rank` 调用点、`data/curated/allusions.jsonl` 字节数、`sources.lock.json` 的 5 处 null、`data/generated/` 缺失、`package.json:6`、`RouteChooser` 调用点、`telemetryClient` 调用点、`PoemCard.tsx:38-41`、`test_ci_config.py:10-22`、`verify_acceptance.py:13,52,57,361-366`。
