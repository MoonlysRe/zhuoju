# 差异复核报告：任务 22–30

复核员：差异复核员（只读出证，未修改任何源码）。依据：`C:\Users\24850\Desktop\人工智能社团\琢句-AI执行计划.md` 第 1261–1795 行。

## 1. 目录（覆盖任务）

| 任务 | 名称 |
| --- | --- |
| 22 | 创作简报解析与三条立意路线 |
| 23 | 局部候选与严格前端复验 |
| 24 | 三份独立初稿、逐句采用、整体鉴赏 |
| 25 | AI 侧栏、会话偏好、完整工作台 |
| 26 | PNG 诗笺与完整来源声明 |
| 27 | 匿名事件与隐私控制 |
| 28 | CI、Docker、腾讯云部署配置 |
| 29 | 全量 E2E、可访问性、性能验收 |
| 30 | 最终自验收与交付 |

**首条差异（计划副本）**：`docs/execution-plan.md` 与外部权威计划逐字节一致（`diff` 退出码 0，均 1795 行），无差异可报。

## 2. 逐任务复核表

| 任务 | 名称 | 计划要求要点 | 状态表声称证据 | 实际证据（路径:行号） | 结论 | 差异说明 |
| --- | --- | --- | --- | --- | --- | --- |
| 22 | 简报+三条路线 | 恰三条路线各一种 kind；模型不写诗句；UI 展示并由用户选择/跳过 | `b0a1a6a`；3 API schema/service tests；2 route UI tests | `apps/api/app/schemas/brief.py:55-59`（校验恰一条 safe/novel/contrarian）；`apps/api/tests/test_brief_schema.py:34-47`（重复 kind 被拒）；`apps/api/tests/test_brief_service.py:48-57`（响应无 lines/text）；`apps/web/src/features/brief/RouteChooser.tsx:23-59`+`RouteChooser.test.tsx:35-52`（不自动选择、可跳过） | **PARTIAL** | 计数与行号全部对得上，但 `RouteChooser` 在 `apps/web/src`、`apps/web/tests` 中**零调用点**（仅其自身测试引用），Web 侧也从不请求 `/v1/brief`（web 内 fetch 只有 `WorkspacePage.tsx:247` 的 /v1/similarity 与 assist 三路），故"UI 显示三条路线"未进入产品；且无"用户编辑简报不被模型结果覆盖"的断言 |
| 23 | 局部候选+前端复验 | 8 条=4/2/2 且不得重复补齐；锁定越界/禁用词/必含词/字数/韵部校验；后端+前端双重校验；invalid 隐藏、near 展开；AI 联想保留 ai_association；默认不扩展材料 | `f44f50d`；2 schema tests；4 local/UI tests | `apps/api/app/schemas/candidates.py:53-67`（严格 4/2/2、文本去重）；`apps/api/tests/test_candidate_service.py:18-36`；`apps/web/src/features/ai/candidateValidation.ts:28-49`+`candidateValidation.test.ts:33-38`（字数/禁用/必含/锁定）；`CandidatePanel.tsx:28-31`+`CandidatePanel.test.tsx:32-51`（invalid 隐藏、near 展开） | **PARTIAL** | 三处缺口：①后端二次校验 `candidate_service.py:48-64` 无任何测试（仅 schema 有 2 条）；②前端**无韵部校验、无锁定越界校验**（`candidateValidation.ts:41-47` 只切片比较）；③`allowMaterialExpansion` 在 UI 硬编码 false（`WorkspaceAiPanel.tsx:124,146`）且无"放开后逐条列材料状态"实现；④AI 联想采用后 `aiController.ts:30` 恒写 origin `ai`，`isAiAssociation` 未落库，「保留 ai_association」只停留在卡片徽标（`CandidateCard.tsx:24-26`） |
| 24 | 三份初稿+逐句采用+鉴赏 | 恰三 variants；行数字数校验；采用前快照+AiGenerationRecord；锁定不可覆盖；鉴赏六维无总分；初稿不写 store | `b93793e`；5 backend tests；1 compare UI test；lock validation | `apps/api/app/schemas/drafts.py:45-55`+`tests/test_draft_service.py:37-53`（三 kind 唯一）；`test_draft_service.py:56-61`（行数/字数拒绝）、`:77-87`（锁定内容拒绝）；`apps/api/tests/test_critique_service.py:7-34`（六维、额外 score 被拒，`schemas/critique.py:17-25`）；`packages/poetry-core/src/provenance.ts:168-177`+`apps/web/src/features/ai/aiController.test.ts:28-48`（锁定强制点）；`DraftComparePanel.test.tsx:36`（不点击不采用）；`apps/web/tests/e2e/byok-ai-flow.spec.ts:102-108`（切稿不改正文、逐句采用） | **VERIFIED** | 计划四项失败测试全部落地且有断言。小偏差：UI 只有标签页切换（`DraftComparePanel.tsx:39-51`），无"三份并排"；初稿无显式"忽略"控件（未采用即不落库，属结构性保证而非断言）；"忽略文本不进入导出"无专门测试 |
| 25 | AI 侧栏+完整工作台 | 请求含项目 ID/选区/锁/诗体/证据；拒绝只影响本项目排序；简报左/网格中/证据·AI 右/格律下；点击后才发请求；失败不改稿 | `4040c59`；6 focused tests；K4；2 E2E | `WorkspaceAiPanel.test.tsx:19-42`（点击前 0 请求、请求体无 provider/model/baseUrl）、`:44-75`（502 不改稿）；`sessionPreference.test.ts:6-21`（仅本项目排序变化）；`apps/web/src/styles/global.css:322-326`（三列栅格）+`WorkspacePage.tsx:374-505`（简报左、编辑器中、AI 右、`MeterPanel` 在布局外下方）；`byok-ai-flow.spec.ts:90-113` | **PARTIAL** | GAP 子项：**AI 请求体不含项目 ID**——`WorkspaceAiPanel.tsx:112-125,137-147` 与 `schemas/candidates.py:18-30`/`drafts.py:16-25`（extra=forbid）均无 projectId，与计划接口首项不符；"采用/改写/忽略都产生正确来源"只覆盖 adopt 与 rewrite（`aiController.test.ts:8-58`），无"忽略"来源路径；`WorkspaceLayout.test.tsx:11-24` 仅断言子节点存在，未断言三槽位顺序，属弱测试；K4 报告"浏览器控制台错误 0"在 AI 流程无自动化采集者（`collectPageErrors` 仅用于 home-to-poem/material-to-poem） |
| 26 | PNG 诗笺+来源声明 | exportPng 纯浏览器；PNG 含题/正文/匿名署名/来源/集句标识/AI 声明；用户不能关闭声明 | `960705d`；2 PoemCard tests；PNG download E2E | `apps/web/src/features/export/PoemCard.tsx:26-49`（题、正文、"佚名"、来源清单、来源身份、AI 参与声明）；`PoemCard.test.tsx:63-71`（来源+AI 声明）、`:73-85`（原创稿不虚构来源）；`exportPng.ts:3-17`（html-to-image，无服务端）；`ExportDialog.tsx:44-56`（无关闭声明的开关）；`apps/web/tests/e2e/export.spec.ts:26-32`（真实下载并以 PNG magic 校验） | **PARTIAL** | ①来源声明只输出"来源名 · 等级"（`PoemCard.tsx:38-41`），不含 URL/原文/核对日期，"完整来源声明"偏弱；②集句标识只按全卡去重聚合为一句话（`:47`），非逐句标记；③无中文字体/长来源不裁切的测试；④`artifacts/visual/` 内 15 张截图无诗笺样例 PNG，计划"生成样例 PNG 并人工检查"无产物 |
| 27 | 匿名事件+隐私 | 8 个固定事件；字段白名单；DNT/GPC；30 天保留+清理脚本；设置页开关 | `de79d4a`；3 API tests；2 telemetry tests；DB persistence unverified | `apps/api/app/schemas/events.py:20-27`（extra=forbid + 事件名 Literal）；`apps/api/tests/test_events.py:13-37`（多字段/未知事件拒绝）、`:40-42`（30 天）、`:45-66`（无库返回 accepted=false 且 202）；`apps/web/src/lib/telemetry/client.ts:82-95`（固定函数 API）、`:56`+`client.test.ts:38-53`（DNT/GPC 不发）；`apps/api/app/services/analytics_service.py:13-15,37-44`+`scripts/cleanup_analytics.py`；`PrivacySettings.tsx:13-37` 已挂到 `SettingsPage.tsx:4`；`docs/privacy.md` | **PARTIAL** | GAP 子项：`telemetryClient` **零调用点**（全仓 grep 仅定义处），八个事件在应用内从未实际发出，遥测是死代码；因此"记录保留 30 天"无真实数据可保留，状态表只写"DB persistence unverified"，未披露"未接线"。3 条 API 测试与 2 条前端测试的计数与行号属实 |
| 28 | CI/Docker/腾讯云 | CI 七类步骤+PG16/pgvector service；缓存且不传 .venv；Dockerfile 非 root；deploy.ps1 校验四变量；文档写六项边界；live deploy 标 BLOCKED_EXTERNAL | `fb41a18`；3 config tests；live 腾讯云部署不可用 | `.github/workflows/ci.yml:1-75`（lint/typecheck/test/ruff/pytest/build/playwright，`:14-27` pgvector:0.8.0-pg16 service，`:74` 追加 pnpm verify）；`apps/api/Dockerfile:6,17`（adduser+USER zhuoju）；`.github/workflows/deploy.yml:4`（仅 workflow_dispatch）、`:14-24`（四 secrets 缺失即失败）、`:39-42`（只构建产物并声明未接托管适配器）；`infra/tencent-cloud/deploy.ps1:3-14`；`scripts/tests/test_ci_config.py:8-42`（3 条）；`docs/deployment.md:5-24,39-54`；备案边界在 `infra/tencent-cloud/README.md:3` | **PARTIAL** | 交付物真实存在且 3 条配置测试与状态表一致，BLOCKED_EXTERNAL 诚实。小瑕疵：`test_ci_config.py:17` 断言写的是 `"pnpm lens" not in commands`（拼写错误，本意为 lint），是一条空断言；计划要求的"备案边界"写在 infra README 而非 `docs/deployment.md`；仓库**无 .gitlab CI**（计划亦未要求，仅 .github） |
| 29 | 全量 E2E+可访问性+性能 | 8 条 E2E；Axe 无 critical/serious；10,000 条 P95<300ms；三档视口；关键截图入 artifacts/visual；console error 全量失败 | `58ee552`；14 Playwright tests；Axe 0 critical/serious；P95 10.27ms | `apps/web/tests/e2e/` 计划 8 条全部存在（home-to-poem/line-to-poem/material-to-poem/import-and-form-change/mixed-provenance/no-key-offline/byok-ai-flow/similarity-and-export）+export/offline/deepseek-settings；`tests/a11y/workspace.a11y.spec.ts:4,9-19,21-33`（真 Axe，仅 critical/serious）；`:35-64`（1440/1024 可编辑、390 只读、三张截图落盘）；`tests/performance/local-search.perf.spec.ts:24-58`（10,000 夹具、P95<300 断言） | **PARTIAL** | ①console error 采集虽有 `tests/e2e/testProject.ts:23-34`，但只在 2/11 个 spec 使用并断言（`home-to-poem.spec.ts:21`、`material-to-poem.spec.ts:58`），计划"任何未处理错误导致失败"未全局生效；②状态表"14 Playwright tests"与仓库实际 15 个 `test()` 声明不符（K5 的 42-53 行表反而写 15 passed），两处口径互相矛盾；③"所有 E2E 使用 mock LLM/search"仅 5 个 spec 用 `page.route`，其余为非 AI 路径，可接受但无统一 mock 层 |
| 30 | 最终自验收与交付 | verify.ps1 八步；verify_acceptance.py 九项检查且非零退出；终态三选一；K1–K5 报告齐备含提交/命令/退出码/结果；README 七要素；真实用户 7/10 不得伪造 | `2200857`；K5；正式语料/数据包/数据库/部署/用户测试 blocked | `scripts/verify.ps1:135-150`（lint→typecheck→test→build→ruff→pytest→playwright→verify_acceptance.py 全序）；`scripts/verify_acceptance.py:13`（终态三值）、`:111-112`（PENDING/IN_PROGRESS 即错）、`:133-148`（K 报告必含提交/命令/退出码/结果）、`:181-191`（primary 需原文/URL/核对日期/哈希且 AI 不得入正式证据）、`:241-246`（TODO/TBD/test.skip/无理由 skip）、`:375-376`（BLOCKED 与 require-accepted 门）；`scripts/tests/test_verify_acceptance.py:25-65`（4 条）；K1–K5 五份报告均含状态/提交/命令/退出码/结果（K1:5,8、K4:5,8、K5:5,8 等）；`README.md` 章节 1-148（安装/运行/后台 DeepSeek/数据构建/测试与验收/隐私/已知限制/许可）；`docs/known-limitations.md:5,31-32` | **PARTIAL** | 交付物与门禁脚本齐备、终态 BLOCKED_EXTERNAL 与阻塞事实一致（`data_manifest` 也返回 BLOCKED_EXTERNAL，`apps/api/app/api/v1/router.py:26-33`）。但 K 报告里的**通过数无法静态复现**：今日静态统计为 Web 100 个 `it(`、Core 31 个、pytest 75 个 `def test_`，与 K5 声称的 184 / 86 passed 口径不一致（参数化与 it.each 可解释差异），必须实跑才能定论 → 标记"需闸门命令验证" |

## 3. 汇总

| 结论 | 数量 | 任务号 |
| --- | ---: | --- |
| VERIFIED | 1 | 24 |
| PARTIAL | 8 | 22, 23, 25, 26, 27, 28, 29, 30 |
| GAP | 0 | 无（任务级）；任务内部 GAP 子项：25 的"请求不含项目 ID"、23 的"材料放开后逐条状态"、27 的"事件从未发出" |
| FALSE-CLAIM | 0 | 无。状态表 22–28 的证据计数与仓库逐一吻合；29 的数量为低报（14 vs 15）而非虚报 |

**共同结论**：「AI 永不自动落字/不改锁定内容」在代码中**有强制点**——唯一落字路径是 `WorkspacePage.tsx:207-227` → `aiController.ts:26` 的 `validateNoLockedMutation`（`provenance.ts:168-177`，被 `provenance.test.ts:56-57` 与 `aiController.test.ts:28-48` 双向断言）；AI 响应只进 `setCandidates/setDrafts/setCritique`（`WorkspaceAiPanel.tsx:126,148,158`），该文件无 `useEffect`，不存在自动触发。此不变量成立。

**需闸门命令验证的点**：①各 K 报告声称的通过数与退出码（`pnpm test -- --run`、`pytest -q`、`playwright test`、`verify_acceptance.py`）；②Axe 实测是否 0 critical/serious；③本地搜索 P95 实测值；④`k4-*.png` 截图的真实内容是否与"无重叠/无溢出/控制台 0 错误"一致。

## 4. 实际读过的文件与执行过的命令

读过（路径均已带行号引用）：`docs/execution-plan.md`（1261-1795 与副本 diff）、`docs/execution-status.md`、`docs/self-acceptance/K1-local-core.md`、`K2-offline.md`、`K3-retrieval.md`、`K4-ai.md`、`K5-release.md`、`docs/privacy.md`、`docs/deployment.md`、`docs/known-limitations.md`、`README.md`、`AGENTS.md`；
API：`app/schemas/{brief,candidates,drafts,critique,events}.py`、`app/services/{brief,candidate,draft,analytics}_service.py`、`app/api/v1/{brief,events,router}.py`、`tests/{test_brief_schema,test_brief_service,test_candidate_service,test_draft_service,test_critique_service,test_events}.py`；
Web：`features/brief/{RouteChooser.tsx,RouteChooser.test.tsx,briefFlow.test.tsx,localBriefParser.test.ts}`、`features/ai/{WorkspaceAiPanel.tsx,WorkspaceAiPanel.test.tsx,CandidatePanel.tsx,CandidatePanel.test.tsx,CandidateCard.tsx,candidateValidation.ts,candidateValidation.test.ts,DraftComparePanel.tsx,DraftComparePanel.test.tsx,CritiquePanel.tsx,aiController.ts,aiController.test.ts,sessionPreference.ts,sessionPreference.test.ts}`、`features/editor/{WorkspaceLayout.tsx,WorkspaceLayout.test.tsx}`、`features/export/{PoemCard.tsx,PoemCard.test.tsx,exportPng.ts,ExportDialog.tsx}`、`lib/telemetry/{events.ts,client.ts,client.test.ts}`、`features/settings/PrivacySettings.tsx`、`routes/WorkspacePage.tsx`、`src/styles/global.css`；
测试：`apps/web/tests/e2e/{byok-ai-flow,export,home-to-poem,material-to-poem,similarity-and-export,no-key-offline,offline,deepseek-settings,line-to-poem,import-and-form-change,mixed-provenance}.spec.ts`、`tests/e2e/testProject.ts`、`tests/a11y/workspace.a11y.spec.ts`、`tests/performance/local-search.perf.spec.ts`、`playwright.config.ts`；
基建与脚本：`.github/workflows/{ci,deploy}.yml`、`apps/api/Dockerfile`、`infra/tencent-cloud/{README.md,deploy.ps1}`、`scripts/{verify.ps1,verify_acceptance.py,cleanup_analytics.py}`、`scripts/tests/test_ci_config.py`、`scripts/tests/test_verify_acceptance.py`、`packages/poetry-core/src/provenance.ts`、`packages/poetry-core/tests/provenance.test.ts`、`package.json`。

执行过的命令（全部只读）：`wc -l`、`diff`（计划副本比对）、`ls -R`、`grep -rn/-rc/-rho/-l`、`sed -n`、`cat -n`、`find -name "*.png" | wc -l`、`git status --porcelain`、`node -e "require('./package.json').scripts"`。未运行任何测试、构建、迁移或安装命令；未创建 `.env`；未改动工作树（`git status` 仅显示复核前已存在的 `?? pytest-of-24850/`）。
