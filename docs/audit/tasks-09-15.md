# 任务 9–15 差异复核（计划 vs 实际代码）

复核日期：2026-11-17（仓库 HEAD `6063bc8`）
权威计划：`C:\Users\24850\Desktop\人工智能社团\琢句-AI执行计划.md` 第 763–1026 行
首次核对：`docs/execution-plan.md` 与外部计划行数同为 1795、`diff` 前 200 行无输出 → **计划副本一致，无第一条差异可上报**。

## 1 目录（覆盖任务）

| 任务 | 名称 |
| --- | --- |
| 9 | 四级锁定、字符区间和集句转化用 |
| 10 | 整稿导入、诗体映射、改体和改韵 |
| 11 | 格律、韵书和逐字面板 |
| 12 | 固定语料、首批典故库和离线核心包（BLOCKED_EXTERNAL） |
| 13 | 离线 Web Worker 搜索和资料库 |
| 14 | PWA 和数据包手动更新 |
| 15 | 文本、JSON、关键快照和损坏恢复 |

## 2 逐任务表格

| 任务 | 计划要求要点 | 状态表声称证据 | 实际证据（路径:行号） | 结论 | 差异说明 |
| --- | --- | --- | --- | --- | --- |
| 9 | normalizeLocks/mergeAdjacentLocks/markExactQuote/markAdaptation/validateNoLockedMutation + 8 条固定文案；重叠合并、越界拒绝、锁定字符拒改、集句改字转化用并保存原句、UI 文字+颜色 | PASS `2f847ef`「5 Core provenance tests; 4 lock/badge tests」 | `packages/poetry-core/src/provenance.ts:65-117`(合并) `:49-59`(越界) `:134-148` `:150-166` `:168-177` `:199-243`(转化用在 `:226-232`)；`tests/provenance.test.ts:27,40,51,62-76`（恰 5 例）+ 常量 `:78-83`；`apps/web/src/features/editor/LockToolbar.test.tsx:23,43,58,73-85`（4 例）；`SourceBadge.tsx` | VERIFIED | **硬不变量成立**：`updateLineText` 中被改动且 origin=exact_quote 的 span 变为 `adaptation` 并保留 `originalText`（provenance.ts:226-232，测试 :62-76 断言）。偏弱点：无「AI 联想被采用后」端到端断言，只有常量断言(:78-83)与 search.test.ts:83 的「不晋升」断言；`originalText` 存整行旧文本(:230)而非 span 子串 |
| 10 | splitDraft/inferForm/changeForm；换行与。！；？拆分、混合长度保持 scratch、七绝→五绝 dropped 不静默删、改体与改韵均产快照、预览对话框 | PASS `d872990`「9 focused tests」 | `features/editor/draftImport.ts`；`draftImport.test.ts:6,21,32`（3 例）；`formChange.ts:1-238`；`formChange.test.tsx:41,51,74,92,107`（5 例）；`FormChangeDialog.tsx:71`；e2e `tests/e2e/import-and-form-change.spec.ts` | VERIFIED | 单元用例实为 8 个（3+5）；状态表「9」只有在把 e2e 计入时才成立，计数口径未写明。快照断言为 `toMatchObject({reason:"form_change"|"rhyme_change"})`(:64-71、:89)，只验证快照被压入数组，未验证持久化往返 |
| 11 | checkPoem/IssueState 三态/六类问题/逐字三级折叠；固定 commit vendor + MIT LICENSE；adapter 隔离；默认 pingshui；切换 xinyun/tongyun 显示解释 | PASS `0c4a8b6`「10 Core meter tests; browser subentry; K1-local-core.md」 | `packages/poetry-core/src/meter.ts:1-8`(vendor adapter) `:13-19`(六类) `:50-70`(韵表按需)；`forms.ts:41`(默认 pingshui)；`tests/meter.test.ts:54`(it.each 4 体)+`:72,81,94,110,121,129` = 10 ✓；`MeterPanel.test.tsx:33,44`；`CharacterInspector.tsx:29,36,48`(三级折叠)；`vendor/cn-poetry-meter-check/`、`data/licenses/{cn-poetry-meter-check,chinese_word_rhyme}.LICENSE`、`docs/self-acceptance/K1-local-core.md` | PARTIAL | 子项 GAP：「切换 xinyun/tongyun 时显示解释」无实现——`WorkspacePage.tsx:423-427` 只有 `<option>` 三个标签，`FormChangeDialog.tsx:71` 仅显示目标韵书名，全仓无解释文案。另「格律错误时保存和导出按钮仍可用」以面板文案断言(`MeterPanel.test.tsx:33`)代替按钮可用性断言。与 vendor 有关的缺陷：`vendor/cn-poetry-meter-check/node_modules` 被留在工作树内 |
| 12 | 语料只接受先秦至清；正式典故六字段齐全；`--strict` 非零退出；离线包 ≤50MB 带 SHA-256；AI 联想不进正式库；≥300 条 | BLOCKED_EXTERNAL `fbc3753`「0 formal allusions; strict verifier exits 1; no manifest」 | `data/curated/allusions.jsonl` 1 字节（空）；`data/sources.lock.json:11,21,31,41,51` `"sha256": null` ×5（status: not_fetched/vendored）；`data/generated/manifest.json` 不存在；`scripts/verify_allusions.py:76-88`（strict 且 0 条 → `return 1`）；`scripts/build_corpus.py:26-30`(现代/当代/民国/近现代过滤)；`scripts/tests/test_build_corpus.py:4,35`、`test_verify_allusions.py:23,34,43,64`；`docs/known-limitations.md:9,11` | PARTIAL | 阻塞声明与仓库完全一致（空库、全 null 哈希、无 manifest），**不构成 FALSE-CLAIM**；脚本与 pipeline 测试齐备（6 例）。缺：计划 step1 的「许可缺失被拒绝」无对应用例（`build_corpus.py` 只做朝代过滤，无 license 分支）；300 条、可发布 manifest、50MB 实测全部缺失，故只能算部分实现 |
| 13 | LOAD_PACK/SEARCH/CLEAR；LocalSearchQuery/Result；搜索在 Worker 且不阻塞输入；正文/标题/作者/朝代/五七言过滤；不每次输入重建索引；按贴合度排序；正式材料与 AI 联想有区分；复制原文/加入材料 | PASS `8f6ed2d`「6 focused tests; worker build; empty-pack state visible」 | `workers/search.worker.ts:18,24,34`；`search.types.ts:32-60`(三消息)；`searchEngine.ts:24-44`(LOAD_PACK 建一次索引) `:61-136` `:135`(score 降序) ；`LocalSearchPanel.tsx:64-66`(仅 materials 变化发 LOAD_PACK) `:68-80`(每次输入只发 SEARCH)；`search.test.ts:42,51,77`(3)+`MaterialCard.test.tsx:25,34,42`(3)=6 ✓；`MaterialCard.tsx:23`(复制原文) `:55-61`(有项目→加入材料)；`apps/web/package.json:23` flexsearch 0.8.212 | VERIFIED | 唯一偏差：「正式材料与 AI 联想在数据和 UI 上都有独立类型」实为同一 `SearchMaterial` interface + `sourceTier` 判别（`search.types.ts:3-13`），不是两个独立类型；区分能力由 search.test.ts:77 断言保证 |
| 14 | vite.config PWA、manifest.webmanifest、checkForUpdate/downloadUpdate/activateUpdate、下载后不自动启用、项目保存 dataVersion 且旧项目用旧版本指针、离线 E2E、SW 只缓存外壳+已确认包、设置页显示版本/大小/来源/更新时间、≤50MB | PASS `7d27889`「2 pack tests; offline Playwright E2E; formal pack unavailable」 | `lib/data/dataPackService.ts:104`(sha256 不符即抛) `:114`(activateUpdate 手动)；`dataPackService.test.ts:48,62`(2 ✓)；`public/sw.js:1-62`+`app/registerServiceWorker.ts:7`(注册 /sw.js)；`tests/e2e/offline.spec.ts:36`(setOffline(true)) `:38-40`(离线编辑) `:42-44`(资料库) `:48-67`(离线 TXT/JSON 导出) `:70`(格律面板)；`public/manifest.webmanifest`；`DataUpdatePanel.tsx:21,26,57,74,88,120` | PARTIAL | (a) `apps/web/vite.config.ts` 内无 VitePWA/workbox/manifest 配置（仅 `worker.format`），PWA 由手写 `public/sw.js` 承担，计划指定的 vite 侧 PWA 改造未体现；(b) 子项 GAP：「旧项目继续使用旧版本指针」只有字段存储(`schema.ts:249`、`forms.ts:100` 默认 "none")与 UI 文案(`DataUpdatePanel.tsx:74`)，无任何代码按项目 dataVersion 解析/绑定数据包；(c) E2E 只断言检索页标题与格律面板可见，未断言检索结果或格律问题；(d) 「测量包体积 ≤50MB」在 docs 中无实测记录 |
| 15 | toText/toProjectJson/importProjectJson、JSON 含量版本/核心版本/快照/来源/AI 记录、文本不含内部 ID 与撤销栈、坏 JSON 字段级错误、未采用候选不导出、清理前提示备份 | PASS `f5a8753`「4 export tests; offline TXT/JSON download E2E」 | `features/export/toText.ts:10`、`toProjectJson.ts:3`、`importProjectJson.ts:18,32`；`export.test.ts:34,46,56,71`(4 ✓)；`lib/db/recovery.ts:1-4`(仅 re-export)；`features/settings/BackupPanel.tsx:66`(清理前提示) `:91-112`(下载)；`packages/poetry-core/src/schema.ts:248`(adoptedAiRecords 仅已采用) | PARTIAL | (a) 计划 step4「未采用候选不导出」无任何测试，仅由模型结构隐含（只有 adoptedAiRecords 入 project）；(b) `:46` 的 round-trip 用空白项目，未覆盖计划要求的「来源」「快照」「AI 采纳记录」，只断言 locks 与 dataVersion；(c) `recovery.ts` 无独立恢复逻辑，纯转发 `importProjectJson`，损坏恢复能力落在导入路径；(d) 「当前项目不变」在 :56 未真正断言（纯函数，无状态可观测） |

## 3 汇总

- VERIFIED 3：任务 9、10、13
- PARTIAL 4：任务 11、12、14、15
- GAP 0（无整任务级缺口）
- FALSE-CLAIM 0

整任务级无 GAP/FALSE-CLAIM；**子项级**未落实/未验证清单：

1. 任务 11：切换 xinyun/tongyun 的解释文案不存在（WorkspacePage.tsx:423-427）。
2. 任务 11：「格律错误时保存/导出仍可用」未做按钮断言（MeterPanel.test.tsx:33 仅文本）。
3. 任务 12：许可缺失拒绝无用例；0/300 条典故、无 manifest、5 个 sha256 全 null（阻塞声明属实）。
4. 任务 14：项目 dataVersion→旧版本指针的解析逻辑不存在（DataUpdatePanel.tsx:74 仅为文案）。
5. 任务 14：包体积 ≤50MB 无实测记录；vite PWA 改造未落位。
6. 任务 15：未采用候选不导出无测试；round-trip 未覆盖来源/快照/AI 记录。
7. 任务 10：状态表「9 focused tests」= 单元 8 + e2e 1 的口径未说明。

## 4 实际读过的文件 / 执行过的命令

读过（全量或指定行段）：`琢句-AI执行计划.md:763-1026`、`docs/execution-status.md:15-21`、`docs/known-limitations.md`(grep)、`docs/execution-plan.md`(diff 前 200 行)、`packages/poetry-core/src/{provenance.ts,meter.ts:1-70}`、`packages/poetry-core/tests/{provenance.test.ts,meter.test.ts:100-140}`、`apps/web/src/features/editor/{LockToolbar.test.tsx,draftImport.test.ts,formChange.test.tsx}`、`apps/web/src/features/export/{export.test.ts,toProjectJson.ts}`、`apps/web/src/features/meter/MeterPanel.tsx`、`apps/web/src/features/settings/{DataUpdatePanel.tsx,BackupPanel.tsx}`、`apps/web/src/lib/db/recovery.ts`、`apps/web/public/{sw.js:1-40,manifest.webmanifest}`、`apps/web/tests/e2e/offline.spec.ts:1-80`、`apps/web/vite.config.ts`、`data/sources.lock.json`、`data/curated/allusions.jsonl`、`data/curated/allusions.schema.json`(grep)、`scripts/verify_allusions.py:40-91`。

执行过的只读命令：`wc -l`/`diff`（两份计划）；`grep -n`（execution-status、provenance/meter/export/formChange/search/schema/vite/scripts）；`find *.test.ts*/*.spec.ts`；`grep -cE '^\s*it\('` 统计用例数；`sed -n` 读指定行段；`ls`/`wc -c`（vendor、data、docs/self-acceptance、public）；`git log --oneline`、`git log -1 --format`、`git show --stat`（只读）；`cat`（vite.config.ts、sw.js 片段、manifest.webmanifest、allusions.jsonl、sources.lock.json）。

未执行（需闸门命令验证，见回报）：任何 `pnpm test`/`pnpm build`/`pytest`/`playwright test`——本复核只做静态读与只读命令，状态表所有「通过」均由代码存在性与断言内容推断，**运行时绿/红必须由闸门命令验证**。
