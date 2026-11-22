# 任务 1–8 差异复核（计划 vs 实际代码）

复核性质：静态读 + 只读命令。未运行任何构建/测试/迁移，未改动工作树（`git status --porcelain` 仅见未跟踪目录 `pytest-of-24850/`，非本次产生）。

## 1. 目录（覆盖范围）

- 覆盖任务：计划正文第 405–762 行 = Task 1–8，全部出证，无跳过。
- 计划副本一致性：外部 `琢句-AI执行计划.md` 与仓库 `docs/execution-plan.md` sha256 同为 `5c09d1b1…692cd`（1796 行、任务标题行号完全一致）→ **无第一顺位差异**。
- 跨任务前置核查（任务 9 四级锁定的前置能力）：`packages/poetry-core/src/types.ts:8,15-17` 定义 `LockLevel = character|word|line|couplet`；`apps/web/src/features/editor/commands.ts:120` `setLocks`；`provenance.ts` `normalizeLocks/mergeAdjacentLocks/validateNoLockedMutation`；`LockToolbar.tsx:24,37,45` 四个动作 → 前置能力**存在**。

## 2. 逐任务表格

| 任务 | 名称 | 计划要求要点 | 状态表声称证据 | 实际证据（路径:行号） | 结论 | 差异说明 |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 仓库治理 | 12 个治理文件；`packageManager: pnpm@10.9.8`；workspace 三入口；.gitignore 条目；status 列 1–30 PENDING；verify.ps1 只增不删 | commit `1a21374`；`scripts/verify.ps1`；`pnpm verify` | 12 文件齐备（`package.json:1-21`、`pnpm-workspace.yaml:1-4`、`.nvmrc:1`=`22`、`.gitignore:1-24`、`scripts/verify.ps1:1-156`、`docs/product-plan.md`、`AGENTS.md`）；`git show 1a21374 --stat` 含全部计划文件；首个 status 文件 `grep -c '^| [0-9]'`=30 | PARTIAL | `package.json:6` 为 `pnpm@12.4.2`（≠计划 `10.9.8`），该偏离仅见于 `README.md:30`，`docs/decisions.md` 无记录；`pnpm verify` 本身未执行（见第 5 节） |
| 2 | 三工程骨架 | Vite/React Web、poetry-core、FastAPI 三工程；Web 可导入 `@zhuoju/poetry-core`；`GET /health` 返回 `{"status":"ok"}`；根 test 跑全 JS 工作区、API 走 .venv | commit `1918440`；`pnpm build`；`pnpm test`；API health test | `packages/poetry-core/src/version.ts:1`；`packages/poetry-core/tests/smoke.test.ts:7` 断言 `POETRY_CORE_VERSION==="1.0.0"`；`apps/api/app/main.py:178-180` 健康路由；`apps/api/tests/test_health.py:8-14` 断言 `response.json()=={"status":"ok"}`；`apps/web/package.json:21` `"@zhuoju/poetry-core": "workspace:*"`；根 `package.json:13` `test: pnpm -r --if-present test` | VERIFIED | 无行为缺口；`pnpm build/test` 执行结果需闸门复跑（第 5 节） |
| 3 | 领域类型/Zod | `PoemProject/Line/Evidence` Schema；`FORM_LAYOUTS` 4×5/4×7/8×5/8×7；`createBlankProject`；全 `.strict()`；拒绝未知 schemaVersion、缺字段、越界区间、重叠 span | commit `88b26f1`；`poetry-core` 26 tests；typecheck；build | `forms.ts:16-21` 四体布局、`:78` `createBlankProject`、`:73` 中性 `tonePattern "free"`；`schema.ts:44,149,178,238(`literal(1)`),254` strict/版本锁；`tests/schema.test.ts:48,54,61,67,78`（未知版本/缺字段/未声明字段/越界 span/重叠 span）、`tests/forms.test.ts:6-13,17-37` | VERIFIED | 「26 tests」无法复算：该提交点 = schema 14 + forms(it.each 4×2=8) + smoke 1 = 23；计数偏差不影响行为证据 |
| 4 | IndexedDB 仓库 | `createProject/getProject/listProjects/saveProject/deleteProject`；fake-indexeddb 五操作；损坏记录返回带原因错误；`projects`/`snapshots` 两表；保存前 Zod；升级失败保留旧库 | commit `2fc1b30`；`projectRepository` 6 tests；upgrade-retention test | `database.ts:14-23` 两表；`projectRepository.ts:68` getProject、`:32-46` `CORRUPT_PROJECT`、`:99-110` 保存前 safeParse；`migrations.ts:17-40` 升级失败抛 `DATABASE_UPGRADE_FAILED`、`:42-58`；`projectRepository.test.ts:33,43,75,92` 与 `:113`（断言见 `:142` 旧记录 `old-project` 原样保留）、`:148` | VERIFIED | 6 tests 与声称一致；「损坏记录」与「升级保留」均为真断言，非仅抛错 |
| 5 | 命令/撤销/快照 | 7 条命令含 apply/invert；undo/redo；100 步上限；四种 reason 动作前存快照；哈希稳定；不在每次按键存快照 | commit `81201fd`；`projectStore` 8 tests；`snapshots` 1 test | `commands.ts:38-39` apply/invert、`:97,120,148,210,299,343,377` 七命令；`projectStore.ts:67` maxHistory 100、`:146-181` undo/redo、`:114/118/125/129` 四 reason 落点；`snapshots.ts:25-38` FNV 哈希、`:40-56` 快照；`types.ts:6` 四 reason 联合；`projectStore.test.ts:17,36,50,66,81,90,116,147`（8）、`snapshots.test.ts:8`（1） | VERIFIED | 计数吻合；`projectStore.test.ts:36-47` 真断言 `past` 长度 100，`:17-19` 真断言编辑不产快照 |
| 6 | 应用壳/只读降级 | 五路由；<960px 编辑路由跳只读；9 组 token（纸/墨/警告/古籍可核实/二手/网页/AI 联想/焦点/错误）；错误边界+404；壳布局；1440×900 与 1024×768 截图 | commit `1fee220`；route/error tests；2 screenshots；console errors 0 | `useViewport.ts:3,11` `EDITABLE_MIN_WIDTH=960`/`<960`；`router.tsx:12-21` 重定向、`:26-33` 五路由+404；`router.test.tsx:23,29,37,43,49,56`(innerWidth=800→只读),64；`tokens.css:5-23` 九组 token；`provenance.ts:10-15` 来源文案；`SourceBadge.tsx:18-31` 永久文字标签；`AppErrorBoundary.test.tsx:15`、`AppShell.tsx:12-46`；`artifacts/visual/task6-home-1440x900.png` 实测 1440×900、`task6-home-1024x768.png` 实测 1024×768（PNG IHDR） | VERIFIED | 阈值与重定向均有真断言；「console errors 0」无法静态判定（第 5 节） |
| 7 | 熟练度/简报 | 首次只问一次技能档位、可跳过、默认 beginner；`parseBriefLocally` 无网可用；`suggestFormFromDraft` 只建议不确认；空输入拒绝；保留原始输入建 scratch 项目 | commit `743deb3`；5 parser tests；3 flow tests；home/workspace screenshots | `HomeComposer.tsx:33` 读本地档位、`:58-59` 默认 beginner、`:61-63` 仅在未设置时弹选择器、`:147,217` 跳过=beginner；`SkillSelector.tsx:37-39` 跳过按钮；`localBriefParser.ts:45,67`、`:10` 分行；`localBriefParser.test.ts:6,10,25,38,46`（5）；`briefFlow.test.tsx:41,50,72,92`（现 4 条）；`artifacts/visual/task7-home-1440x900.png`/`task7-workspace-1440x900.png` 均实测 1440×900 | PARTIAL | 「只询问一次」与「默认 beginner」无断言（两条流程测试都先点「跳过，按入门开始」`briefFlow.test.tsx:77,102` 走跳过路径）；「3 flow tests」现为 4（后续任务加，属陈旧计数） |
| 8 | 诗句网格/IME | 五七言 4/8 句显字符位；paste、Enter 下一句、行首 Backspace 上一句、上下键；composition 期不计已完成字符；超限阻断；Task 11 前中性 tone | commit `7d11337`；PoemGrid 5 tests；working-tree integration；build | `PoemGrid.tsx:70-90` Enter/上下/行首 Backspace、`:101-113` 粘贴与多余行提示、`:190-191` 接线；`LineEditor.tsx:44` `compositionDraft` 独立、`:75-84` composition 起止不提交、`:119-120` 绑事件；`editorState.ts:5-8` 截断、`:10-15` 分行；`PoemGrid.test.tsx:21,29,55,88,104`（5） | VERIFIED | 计数吻合；IME 用例（`:29`）断言 composition 期间文本不落库，实现与断言对应 |

## 3. 汇总

- VERIFIED 6（任务 2、3、4、5、6、8）
- PARTIAL 2（任务 1、7）
- GAP 0
- FALSE-CLAIM 0
- GAP 任务号：无。
- FALSE-CLAIM 任务号：无。
- PARTIAL 任务号：1（packageManager 与计划字面不符且未进决策记录）、7（技能档位一次性/默认值无断言；flow 计数陈旧）。

## 4. 实际读过的文件

- 计划：`C:\Users\24850\Desktop\人工智能社团\琢句-AI执行计划.md`（405-584、585-764）、`docs/execution-plan.md`（sha256 比对）
- 状态/治理：`docs/execution-status.md`（全文 46 行）、`docs/known-limitations.md`、`docs/decisions.md`（前 25 行+grep）、`README.md`(grep)、`package.json`、`pnpm-workspace.yaml`、`.nvmrc`、`.gitignore`、`scripts/verify.ps1`
- Core：`src/{version,index,types,forms}.ts`、`src/schema.ts`(grep)、`src/provenance.ts`(grep)、`tests/{smoke,forms,schema}.test.ts`
- Web：`app/{router.tsx,useViewport.ts,AppShell.tsx,router.test.tsx,AppErrorBoundary.test.tsx}`、`styles/tokens.css`、`routes/*`(ls+ReadOnlyPage grep)、`lib/db/{database,migrations,projectRepository}.ts`、`lib/db/projectRepository.test.ts`(90-157)、`features/editor/{projectStore,commands,snapshots,editorState,PoemGrid,LineEditor,SourceBadge,LockToolbar}.ts(x)`+对应测试(grep/片段)、`features/brief/{HomeComposer,SkillSelector,localBriefParser}.tsx/ts`+两测试(grep/片段)、`apps/web/package.json`
- API：`apps/api/app/main.py`、`apps/api/tests/test_health.py`
- 产物：`artifacts/visual/` 清单 + 4 张 PNG 的 IHDR 尺寸

## 5. 需闸门命令验证（无法静态定论）

1. `pnpm verify` / `pnpm build` / `pnpm test` 的真实结果（任务 1、2、3、8 的「build/test 通过」部分）——本次只读复核未运行。
2. 各 vitest 用例是否实际通过（任务 3–8 的断言存在性已证，执行结果未证）。
3. 任务 6「console errors 0」、任务 8「working-tree integration」——依赖浏览器运行时。
4. 任务 3「poetry-core 26 tests」这一数字——需 `vitest run --reporter=verbose` 才可复算（静态算得 23，见上表）。
