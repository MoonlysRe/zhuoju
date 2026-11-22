# 琢句数据、设置与作品出口完备性审计

日期：2026-11-22  
范围：`apps/web`、`apps/api`、本地数据包与既有文档  
方式：只读源码审计、当前 90,108 条数据包的 JSON 断言和 SHA-256 校验，以及在隔离浏览器临时配置中的交互复现；未触碰现有用户草稿或源码  
结论：资源“已接线”程度明显高于旧版，但用户仍不能稳定确认“资料是否查全、材料进入了哪份草稿、来源是否识别完成、草稿是否已经保存、旧项目使用了哪一版数据、导出件能否复核来源”。

严重度口径：高对应 P1（核心任务不可完成、可能造成错误来源或数据丢失），中对应 P2（显著降低可靠性或造成误导），低对应 P3（数据质量或体验尾部问题）。

## 结论矩阵

| 编号 | 范围 | 严重度 | 结论 |
| --- | --- | --- | --- |
| DS-01 | 资料库 | 高 | “90,108 条”是真实数量，但它不是完整语料承诺；界面只强调总数，常见名句仍可精确缺失 |
| DS-02 | 资料库 | 高 | 词项检索与筛选没有统一的繁简归一化，作者筛选实际用错字段 |
| DS-03 | 资料库 | 中 | 有筛选时固定只返回 20 条，没有总数、分页或“结果已截断”提示 |
| DS-04 | 资料库 | 高 | “加入材料”不总是可见，且用户看不到材料将加入哪份草稿 |
| DS-05 | 资料库 | 中 | 90,000 条来源链接指向约 0.1–0.58 MB 的整批 JSON 文件，不能定位到当前句 |
| DS-06 | 资料库 | 低 | 包内 141 行含缺字方框，仍可作为材料检索和加入 |
| SIM-01 | 相似古句 | 高 | 只有当前聚焦句检查，没有全篇检查；切换行会静默清空已有结果 |
| SIM-02 | 相似古句、JSON | 高 | 检查是否运行、命中结果和处理决定均不持久化，完整 JSON 也无法审计 |
| POR-01 | 导入、来源 | 高 | 导入已知古诗时，来源识别是异步且可静默失败；未完成时仍可创建，并可能导出“用户输入”声明 |
| SAVE-01 | 自动保存 | 中 | 旧保存完成时可能先显示“已保存”，即使更新的保存仍在队列；无离开页面刷新或显式重试 |
| HIST-01 | 快照 | 中 | 只能恢复最后一个快照，不能按时间/原因选择，也没有差异查看 |
| BACK-01 | 备份导入 | 高 | 导入 JSON 时若项目 ID 已存在，会直接覆盖原草稿，无冲突提示 |
| BACK-02 | 备份导出 | 中 | 只能逐份导出活动草稿；没有全部草稿包，也不备份回收站 |
| SET-01 | AI 设置 | 中 | “DeepSeek 已配置”只表示存在 Key，不表示网络、模型名、权限或额度可用 |
| UPD-01 | 数据更新 | 高 | 项目 `dataVersion` 只被写出，未用于选择资料包；“旧项目保留原版本指针”当前没有功能实现 |
| UPD-02 | 数据更新 | 中 | 设置页不展示数据包大小、来源、更新时间，清单本身也缺少来源和发布时间 |
| PWA-01 | Service Worker | 中 | 首访后应用壳 HTML 已缓存，但带哈希的 JS/CSS 未显式预缓存；首次断网启动依赖普通 HTTP 缓存 |
| EXP-01 | PNG/TXT | 高 | 导出只显示来源名和等级或原句，缺少作者、篇名、朝代、URL、核对时间、数据版本和逐句映射 |
| SIM-03 | 相似古句 | 高 | 后端繁简归一后判为“完全一致”，前端却按原文逐字比较，导致无法把简体输入的繁体原句标为明示集句 |
| MAT-01 | 资料库、参考材料 | 中 | “加入材料”是单向操作，项目内没有移除或拒绝已加入参考的入口 |
| DRAFT-01 | 草稿库、备份 | 高 | 单份 IndexedDB 草稿损坏会让全部活动草稿和备份列表一起不可用 |
| PWA-02 | Service Worker、内测启动 | 高 | 项目正式内测启动器运行 Vite 开发服务器，因而不会注册 Service Worker |
| UPD-03 | 数据更新 | 中 | “已安装”只读取 localStorage，不验证 CacheStorage；缓存被清理后仍显示当前离线可用 |
| SET-02 | AI 设置 | 中 | 页面写“只需设置一次”，但 Key 只存在于进程内存，重启即失效；也没有清除配置入口 |
| EXP-02 | TXT、PNG | 中 | 资料库加入的 `creationContext.references` 不进入 TXT/PNG，人工出口会丢失研究材料 |
| DS-07 | 资料库 | 低 | 90,108 行里有 415 行是重复正文的额外记录，另有 16 行只有缺字符号但仍可加入材料 |
| SIM-04 | 相似古句 | 中 | 相似结果不返回或不展示来源层级，分数徽标反而复用了“网页来源”样式；用户无法确认命中是二手材料 |
| PWA-03 | 资料库、Service Worker | 中 | 未安装离线包时，所谓“随站发布索引”仍须联网抓取 48.8MB 文件；SW 明确绕过数据包，离线返回资料库不能保证有结果 |
| EXP-03 | AI、JSON/TXT/PNG | 中 | AI 采用记录把模型写成 `backend-configured`，提示快照写成固定占位文本，无法据导出件复现模型与请求 |

## 已核实可工作的部分

- 当前 `apps/web/public/data-packs/2026.11.21.2/materials.json` 实测为 90,108 行，ID 全部唯一；其中 90,000 行来自 `palemoky/chinese-poetry` 固定 commit，108 行来自 24 首核心名篇。
- 数据包为 48,767,320 字节，实测 SHA-256 为 `CAA7D344B4ABD45ABA342AAA40D764C180499D7902D7F26B1F6E6E3016415EC2`，与 `apps/web/public/data-packs/latest.json:1` 的 `caa7d344...15ec2` 一致。
- 包内 90,108 条均为 `sourceTier="secondary"`，均记录 `dataVersion="2026.11.21.2"`，没有冒充 `primary` 或 AI 证据。
- 简体精确名句“空山新雨后”“春风又绿江南岸”可在包内精确命中；当前 Worker 支持关键词、朝代、作者、五/七言筛选，引用见 `apps/web/src/workers/searchEngine.ts:67-152`。
- 资料库有可工作的“加入材料”保存路径，前提是已经从工作台打开过一份草稿；实现见 `apps/web/src/routes/LibraryPage.tsx:61-91`。
- 草稿库具备标题/摘要搜索、诗体/正文筛选、排序、重命名、回收站恢复和永久删除，见 `apps/web/src/features/drafts/DraftLibrary.tsx:72-235`。
- 当前项目 JSON 导出会保留项目元数据、正文、来源对象、字符区间、快照和 AI 采用记录；结构见 `packages/poetry-core/src/types.ts:138-154`。
- AI Key 输入为密码框，响应配置不含 Key；更新包下载会校验文件大小和 SHA-256，见 `apps/web/src/features/settings/ProviderSettings.tsx:98-106`、`apps/web/src/lib/data/dataPackService.ts:81-112`。

## 详细证据

### DS-01 “90,108 条”数量真实，但覆盖承诺不清，名句仍会漏检

**严重度：高**

**证据**

- 构建脚本默认从唐代语料抽 12 个文件、宋代语料抽 18 个文件，并将基础材料限制为 90,000 条：`scripts/build_local_poetry_library.py:115-140`、`scripts/build_local_poetry_library.py:282-328`、`scripts/build_local_poetry_library.py:344-347`。
- 之后只合并 24 首核心名篇；当前实际得到 90,000 + 108 = 90,108 条：`scripts/build_local_poetry_library.py:377-385`。
- 资料库主界面只显示“已加载 90,108 条诗词材料”，没有说明这是 30 个确定性文件抽样加 24 首核心诗，也没有覆盖报告或缺口提示：`apps/web/src/routes/LibraryPage.tsx:27-38`。
- 对当前包逐条扫描，“山重水复疑无路”和“孤帆远影碧空尽”均为 0 条；“空山新雨后”“春风又绿江南岸”可命中，是因为它们在 24 首核心名篇中。
- 同一包也会被后端本地相似度回退读取：`apps/api/app/services/similarity_service.py:187-205`，因此这里的覆盖缺口会同时影响资料库和相似句检查。

**用户影响**

用户看到“9 万条”后会合理认为常见名篇已被覆盖。实际输入教材级或常见名句仍可能“没有结果”，从而把漏检误判为原创、错过集句提示，或无法在资料库找到目标作品。

**最小验收**

- 资料库首屏明确显示“基础抽样 + 核心名篇 + 未覆盖范围”，不得只以总数暗示完整。
- 提供至少一组教材级常见名句的精确命中验收，并把“山重水复疑无路”“孤帆远影碧空尽”纳入核心包或明确标为已知缺口。
- 资料库和相似检查返回同一 `dataVersion`，测试两者使用相同包。

### DS-02 正文/作者查询没有统一的繁简归一化，作者筛选使用错误字段

**严重度：高**

**证据**

- 数据同时保存显示字段 `author` 和简体检索字段 `searchAuthor`：`scripts/build_local_poetry_library.py:181-190`。
- 关键词只在 `searchText/searchTitle/searchAuthor` 中做简体匹配，但用户查询本身没有先执行繁转简：`apps/web/src/workers/searchEngine.ts:67-91`。
- 作者筛选却比较原始 `material.author`，而不是 `material.searchAuthor`：`apps/web/src/workers/searchEngine.ts:95-97`。
- 当前包断言：作者筛选输入“王维”只匹配原始 `author` 24 条，而 `searchAuthor` 含“王维”的有 768 条；输入“苏轼”只匹配 8 条，而简体作者字段有 3,917 条。
- 当前包中“春风又绿江南岸”存在，但输入繁体“春風又綠江南岸”直接命中 0 条。

**用户影响**

使用繁体输入、繁体作者名或简体作者名时，结果会随数据原始字符集而时好时坏。作者筛选还会把绝大多数同作者材料静默排除，用户无法判断是“没有收录”还是“检索错了”。

**最小验收**

- Worker 对查询和所有筛选值执行与数据构建一致的繁转简，或同时索引简体和繁体规范形。
- 作者筛选必须比较 `searchAuthor`。
- 增加“简体查询命中繁体记录”和“繁体查询命中简体记录”的测试；作者筛选验收题至少覆盖王维、苏轼。

### DS-03 有筛选时只返回 20 条，没有总数和继续浏览

**严重度：中**

**证据**

- 前端固定发送 `limit: 20`：`apps/web/src/features/evidence/LocalSearchPanel.tsx:101-114`。
- 搜索引擎在完成过滤和排序后直接 `.slice(0, limit)`：`apps/web/src/workers/searchEngine.ts:107-152`。
- 状态文案把返回数组长度直接描述为“找到 N 条材料”，没有说明这是截断结果：`apps/web/src/features/evidence/LocalSearchPanel.tsx:63-69`。

**用户影响**

按作者、朝代或字长筛选时，用户永远看不到第 21 条以后的材料，也无法知道还有多少结果。按“最近/贴合度”排序会进一步隐藏长尾材料。

**最小验收**

- 返回 `total`、`returned` 和 `hasMore`，页面显示“显示 20 / 共 N 条”或“结果已截断”。
- 提供分页或“继续加载”，并验证切换筛选后分页重置。

### DS-04 “加入材料”不总是出现，且没有可见的目标草稿

**严重度：高**

**证据**

- `MaterialCard` 只有在 `currentProjectId && onAdd` 时才渲染“加入材料”，否则只渲染“复制原文”：`apps/web/src/features/evidence/MaterialCard.tsx:55-71`。
- `currentProjectId` 来自上次打开草稿写入的 `localStorage`：`apps/web/src/routes/LibraryPage.tsx:51-58`；资料库没有项目选择器，也没有显示当前目标项目。
- `addMaterial()` 内虽有“请先打开一份草稿”的分支，但 UI 在该条件下根本不渲染“加入材料”，所以用户通常看不到这条提示：`apps/web/src/routes/LibraryPage.tsx:61-65`。
- 有项目时 UI 又把“复制原文”替换掉，两个常用动作不能并存。

**用户影响**

- 首次进入资料库或从未打开过草稿的用户，只能复制，无法完成“从资料库加入材料”。
- 即使按钮存在，用户也不知道材料会进入哪份草稿，可能加入上次打开但并非当前意图的项目。
- 用户需要先记住去工作台打开草稿，再返回资料库，流程与“资料库是创作参考侧栏”的目标断开。

**最小验收**

- “加入材料”始终可见；无目标时禁用并提供“选择/打开草稿”。
- 显示目标草稿标题和项目 ID 的可读摘要；加入成功后保留“复制原文”动作。
- 覆盖首次打开资料库、从未打开草稿、存在多份草稿三条验收路径。

### DS-05 90,000 条材料的“查看来源”是整批 JSON 文件

**严重度：中**

**证据**

- 来源 URL 按源文件统一生成，而不是按作品或诗句生成：`scripts/build_local_poetry_library.py:193-196`、`scripts/build_local_poetry_library.py:300-305`。
- 当前 30 个来源文件大小为 91,729–578,595 字节；其中一个文件承载了最多 5,319 条诗句。
- 卡片仅提供原文和“查看来源”链接：`apps/web/src/features/evidence/MaterialCard.tsx:43-53`。

**用户影响**

用户点击“查看来源”后得到整个上游 JSON 批次，仍需人工搜索作者、篇名和诗句，不能直接验证当前材料的上下文、异文或版次。

**最小验收**

- 至少提供源文件中该作品的稳定锚点、标题和作者摘要；无法深链时显示可检索的定位键。
- 链接旁明确写出“批次文件，不是单篇原文页”，避免把文件级来源当成逐条核验。

### DS-06 141 行含缺字方框，仍可检索和加入

**严重度：低**

**证据**

- 构建仅校验长度是否为 5 或 7，没有过滤或标记 `□` 等缺字：`scripts/build_local_poetry_library.py:170-181`。
- 当前包实测 141 行含 `□`，例如 `□□□□□`、`□軾□黃土`、`□□香可□`。
- Worker 没有缺字质量过滤，结果可进入统一的材料卡片和“加入材料”流程。

**用户影响**

用户可能把残缺字符当作可引用原文，或在相似句结果中看到不可用的材料。

**最小验收**

- 含缺字行显示“残缺转录/待核”，默认不进入“加入材料”或提供明确确认。
- 统计并公布缺字行数量，测试缺字行不会获得“完整原文”含义。

### SIM-01 只有当前句检查；切换行会静默清空结果

**严重度：高**

**证据**

- 检查目标由单个 `activeLineIndex` 决定，回退也只是“第一句非空”：`apps/web/src/features/editor/useSimilarityCheck.ts:39-44`。
- 请求体只发送一个 `target.text`：`apps/web/src/features/editor/useSimilarityCheck.ts:79-101`。
- 工作台按钮旁文案明确写“只在点击后检查当前聚焦句”：`apps/web/src/routes/WorkspacePage.tsx:679-689`。
- 当前句 ID 或正文变化时直接调用 `invalidate()` 清空状态：`apps/web/src/features/editor/useSimilarityCheck.ts:46-55`；测试还明确断言行一结果在聚焦行二后不保留：`apps/web/src/routes/WorkspacePage.test.tsx:402-443`。
- 仓库内没有“全篇相似检查”请求或结果聚合模型；现有项目级 `creationContext` 只显示状态，不承担查重。

**用户影响**

用户不能在一次操作中检查整首草稿，只能逐句点按钮；采用或切换焦点后旧结果消失，容易误以为“尚未检查”或漏掉已命中的句子。导入一首多句作品时，无法完成全篇重复审计。

**最小验收**

- 提供“当前句 / 全篇”模式；全篇模式逐句请求或批量请求，并聚合显示句号、命中级别、来源和处理状态。
- 切换焦点不清空已产生的全篇结果；单句结果过期时显示“当前句已变化”，不静默消失。
- 验收覆盖四句、八句以及含空句草稿。

### SIM-02 相似检查结果不持久化，JSON 无法证明检查是否运行

**严重度：高**

**证据**

- `PoemProject` 只包含项目正文、来源、快照和 AI 记录，没有相似检查结果或检查历史字段：`packages/poetry-core/src/types.ts:138-154`。
- 相似结果保存在组件状态；点击“保留原创”或“继续修改”只从当前数组删除结果，不提交项目：`apps/web/src/features/editor/useSimilarityCheck.ts:145-153`、`apps/web/src/routes/WorkspacePage.tsx:714-727`。
- 只有“标为明示集句/化用”会写 `sourcesUsed`，检查本身及“检查过但未命中”的状态不会进入项目：`apps/web/src/routes/WorkspacePage.tsx:444-511`。
- `toProjectJson()` 只序列化当前 `PoemProject`：`apps/web/src/features/export/toProjectJson.ts:3-5`；产品要求完整 JSON 保留相似度检查结果：`docs/product-plan.md:762-784`。

**用户影响**

用户关闭页面后无法知道何时、对哪一版正文、使用哪一版语料跑过检查；“没有命中”也无法复现。导出的完整 JSON 不能作为原创性和来源审计档案。

**最小验收**

- 项目记录每次检查的时间、模式、正文哈希、数据版本、结果以及逐条处理决定。
- 正文或数据版本变化后把旧检查标为“已过期”，不删除历史。
- JSON 导出包含这些字段，并有“未运行/已运行/数据已变化”的往返测试。

### POR-01 导入已知古诗时来源识别可被绕过，并会输出错误的“用户输入”声明

**严重度：高**

**证据**

- 本地预读后立即异步逐句请求 `/v1/similarity`，不等待结果：`apps/web/src/features/brief/HomeComposer.tsx:153-186`、`apps/web/src/features/brief/HomeComposer.tsx:275-339`。
- 任一请求失败、离线或用户很快离开页面时，错误被转成空 matches，界面没有来源识别失败提示：`apps/web/src/features/brief/HomeComposer.tsx:280-309`。
- 创建按钮未等待来源识别完成，只受 `creating` 和诗体条件控制：`apps/web/src/features/brief/HomeComposer.tsx:663-679`。
- 创建时仅用已返回的 `exactImportSources` 标来源；未完成部分保持普通用户文本：`apps/web/src/features/brief/HomeComposer.tsx:423-455`。
- 当 `sourcesUsed` 为空时，PNG 直接输出“正文由用户输入或组织；未引用已登记来源”：`apps/web/src/features/export/PoemCard.tsx:34-46`。

**用户影响**

用户在线路慢、后台不可用、离线或操作较快时导入一首已知作品，来源可能漏识别；导出件随后正面声称“用户输入或组织”。这是错误来源声明，不只是缺少提示。

**最小验收**

- 导入页显示逐句来源识别中、成功、失败、待人工确认；未完成前阻止导出，或要求用户明确确认“继续且保留未核验状态”。
- 识别失败时导出写“来源未核验/未能检索”，不得写“未引用已登记来源”。
- 覆盖后台离线、单句请求失败、用户在请求完成前点击创建三条测试。

### SAVE-01 自动保存状态可先显示成功；离开页面和失败重试不完整

**严重度：中**

**证据**

- 每次保存都被串入 `saveQueue`，队列容器见 `apps/web/src/routes/WorkspacePage.tsx:111-144`。
- 每个排队操作独立执行 `.then(() => setSaveState({ kind: "saved", ... }))`：`apps/web/src/routes/WorkspacePage.tsx:123-140`。
- 连续修改时，旧操作完成会把状态设为“已保存”，即使新修改仍在队列里；没有“当前最新版本是否已落盘”的序号判定。
- 工作区没有 `pagehide`、`visibilitychange` 或离开前刷新队列；保存失败后状态栏只显示错误文字，没有重试按钮：`apps/web/src/features/editor/WorkspaceStatusBar.tsx:34-64`。

**用户影响**

用户看到“已保存”后关闭页面，最新几次输入仍可能停留在队列中；IndexedDB 配额或写入失败后，用户没有可见的一键重试或导出当前内存状态入口。

**最小验收**

- 每次修改分配修订号，只有最新修订对应当前内存项目时才显示“已保存到本地”。
- 页面隐藏/离开时尽力刷新队列；失败状态提供“重试保存”和“立即导出 JSON”。
- 测试连续两次保存乱序完成、最新保存失败和页面隐藏时待保存三条路径。

### HIST-01 只能恢复最后一个快照，不能选择快照或查看差异

**严重度：中**

**证据**

- UI 只有一个“恢复最近快照”按钮：`apps/web/src/features/editor/WorkspaceStatusBar.tsx:57-63`。
- 恢复逻辑固定读取 `current.snapshots.at(-1)`，没有时间/原因列表或选择参数：`apps/web/src/features/editor/useProjectHistory.ts:85-98`。
- 快照本身保存了 `reason`、`createdAt` 和 `projectHash`，但界面没有读取展示：`packages/poetry-core/src/types.ts:130-136`。
- 产品要求“快照列表可以恢复和查看差异”：`docs/product-plan.md:736-744`。

**用户影响**

改诗体、改韵书、采用 AI 和定稿可能产生多个关键快照，但用户只能恢复最后一个；无法判断每个快照对应什么操作，也无法比较正文和来源变化。

**最小验收**

- 展示快照时间、原因、正文摘要和当前差异。
- 允许恢复指定快照，并在恢复前确认；核心测试覆盖多快照选择。

### BACK-01 导入同 ID 项目会静默覆盖已有草稿

**严重度：高**

**证据**

- 导入逻辑直接 `importProjectJson()` 后调用 `repository.saveProject()`：`apps/web/src/features/settings/BackupPanel.tsx:45-50`。
- 导入没有重新生成 ID；JSON 中的项目 ID 原样返回：`apps/web/src/features/export/importProjectJson.ts:18-44`。
- 仓库写入使用 `projects.put(result.data)`，按 ID 覆盖：`apps/web/src/lib/db/projectRepository.ts:135-165`。
- 设置页没有“已存在，覆盖/另存副本”选择，只提示“导入项目 JSON”：`apps/web/src/features/settings/BackupPanel.tsx:75-87`。

**用户影响**

用户导入旧备份、在两个浏览器间同步同一项目，或重复选择同一文件时，现有同 ID 草稿会被直接替换。即使按钮文案是“导入”，实际可能执行覆盖，且没有恢复入口。

**最小验收**

- 导入前检查 ID 冲突：提供“另存为新草稿”“替换并先创建当前版备份”“取消”。
- 任何替换都必须显式确认并记录被替换版本；冲突测试必须断言原草稿在取消时不变化。

### BACK-02 “备份与恢复”只支持逐份活动草稿，不含整体包和回收站

**严重度：中**

**证据**

- 备份页只读取活动草稿列表：`apps/web/src/features/settings/BackupPanel.tsx:28-35`。
- 每个项目分别提供“导出文本”和“导出 JSON”：`apps/web/src/features/settings/BackupPanel.tsx:89-123`；没有“一键导出全部”。
- 数据层已有回收站读取能力 `listDeletedProjects()`，但备份页未使用：`apps/web/src/lib/db/projectRepository.ts:114-133`。
- 设置页提示“清理浏览器数据前请先导出”，但没有告诉用户回收站也必须处理或批量导出：`apps/web/src/features/settings/BackupPanel.tsx:67-73`。

**用户影响**

用户点击多份草稿的导出后，可能误以为已完成整体备份；回收站内容和后来遗漏的单份草稿仍会随浏览器数据一起丢失，也无法快速验证整库完整性。

**最小验收**

- 提供一次导出全部活动草稿和回收站的归档包，包内含项目数量、生成时间、应用版本和数据版本。
- 导入归档包支持合并/冲突处理，并显示尚未导出的草稿或回收站数量。

### SET-01 “DeepSeek 已配置”只证明保存了 Key，不证明服务可用

**严重度：中**

**证据**

- 后端 `configured` 的依据只是 `effective_deepseek_config()` 返回非空：`apps/api/app/api/v1/config.py:15-23`、`apps/api/app/services/llm/backend_config.py:33-45`。
- 运行时配置只在 Key 非空时创建；没有连接、鉴权、模型或额度探测：`apps/api/app/services/llm/backend_config.py:48-69`。
- 前端收到 `configured=true` 后直接显示“DeepSeek 已配置”：`apps/web/src/features/settings/ProviderSettings.tsx:23-38`。

**用户影响**

错误 Key、无模型权限、欠费或地区/网络不可达时，设置页仍会显示已配置；用户要到实际 AI 生成失败后才知道问题。

**最小验收**

- 将当前状态改为“Key 已保存，尚未验证”，并增加“测试连接/测试模型”动作。
- 只有一次最小请求成功后才显示“服务可用”，错误必须区分鉴权、模型、额度、网络。

### UPD-01 项目 `dataVersion` 没有绑定资料或相似结果，旧版本提示失真

**严重度：高**

**证据**

- 设置页启用后明确提示“旧项目仍保留原版本指针”：`apps/web/src/features/settings/DataUpdatePanel.tsx:71-79`。
- 项目结构保存 `dataVersion`：`packages/poetry-core/src/types.ts:138-154`。
- 但在 `apps/web/src` 全量搜索 `dataVersion`，生产逻辑只有 TXT 写出使用；没有按项目版本选择数据包、查询缓存或相似索引的代码：`apps/web/src/features/export/toText.ts:16-20`。
- 资料库总是加载当前激活包或 `latest.json`：`apps/web/src/lib/data/materialPack.ts:53-120`。
- 加入资料时只保存来源名、URL、层级和正文，不保存数据版本：`apps/web/src/features/evidence/libraryReference.ts:52-60`。
- 后端相似回退固定读取服务端 `latest.json`，并按进程缓存，不接收项目 ID 或 `dataVersion`：`apps/api/app/services/similarity_service.py:72-115`、`apps/api/app/services/similarity_service.py:186-205`。

**用户影响**

用户启用新数据包后，旧项目在资料库加入材料时会混入新版本；相似句可能来自服务端另一版本。导出的项目却写着旧 `dataVersion`，来源档案无法说明实际查询了哪一版。设置页的“保留原版本指针”会制造错误安全感。

**最小验收**

- 要么所有查询按项目 `dataVersion` 解析并固定版本，要么在项目结构变化时明确迁移并更新指针。
- 每条资料引用和每次相似结果保存查询所用版本；服务端请求必须携带或解析该版本。
- 端到端验收：项目 A 使用旧版本，启用新版本后，A 的检索/相似/导出仍可复现旧版本；新项目使用新版本。

### UPD-02 设置页不显示数据包大小、来源和更新时间

**严重度：中**

**证据**

- `DataUpdatePanel` 只显示当前版本、可用版本和可选的 `releasedAt`：`apps/web/src/features/settings/DataUpdatePanel.tsx:90-125`。
- 当前 `latest.json` 只有 `files`、`totalSize` 和 `version`，没有 `source`、`releasedAt`：`apps/web/public/data-packs/latest.json:1-12`。
- `DataPackManifest` 虽有可选的 `source/releasedAt`，但页面没有渲染来源；`totalSize` 甚至不在接口中：`apps/web/src/lib/data/dataPackService.ts:1-12`。
- 执行计划要求显示版本、大小、来源和更新时间：`docs/execution-plan.md:956-978`。

**用户影响**

用户无法在更新前判断将下载什么、占用多少空间、来自哪个语料版本、何时发布；只能看到版本字符串。

**最小验收**

- Manifest 必填并展示来源、文件数、总大小、发布时间和 SHA-256 摘要。
- 下载前显示预计增量/占用；已有旧包时显示可清理空间。

### PWA-01 首次访问后的离线启动没有被确定性地预缓存

**严重度：中**

**证据**

- Service Worker 安装时只预缓存 `/`、`/manifest.webmanifest`、`/icon.svg`：`apps/web/public/sw.js:1-7`。
- JS/CSS 只在 Service Worker 已经控制页面后，通过运行时请求写入缓存：`apps/web/public/sw.js:50-61`。
- Service Worker 在 `window.load` 后才注册：`apps/web/src/app/registerServiceWorker.ts:1-11`；首访时页面 JS/CSS 已在注册前完成请求。
- 离线 E2E 在断网前先执行了一次在线 `page.reload()`，借此让 Service Worker 接管并填充静态资源缓存：`apps/web/tests/e2e/offline.spec.ts:25-38`；没有验收“首访完成即断网刷新”。

**用户影响**

用户第一次打开应用并看到 Service Worker 就绪后立即断网，重新打开时可能只拿到缓存的 HTML，无法取得其带哈希的 JS/CSS；是否可用取决于浏览器普通 HTTP 缓存，产品没有提供确定性的离线保证。

**最小验收**

- 构建产物显式预缓存入口 HTML、JS、CSS、字体和必要图标，或使用带构建清单的 Workbox/PWA 方案。
- E2E 覆盖“首访完成 → `serviceWorker.ready` → 不再在线刷新 → 断网 → 重载可用”。

### EXP-01 PNG/TXT 来源档案缺少可复核字段和逐句映射

**严重度：高**

**证据**

- 相似出处写入项目时保存了原句、URL、核对时间、层级和 `explanation`（朝代作者篇名）：`apps/web/src/routes/WorkspacePage.tsx:464-476`。
- PNG 只输出 `sourceName · 来源等级`，无原句、作者、篇名、朝代、URL、核对时间或数据版本：`apps/web/src/features/export/PoemCard.tsx:34-49`。
- PNG 的“来源身份”是把全诗所有 origin 聚合去重，无法说明哪一句来自哪里：`apps/web/src/features/export/PoemCard.tsx:16-18`、`apps/web/src/features/export/PoemCard.tsx:47`。
- TXT 只输出 `sourceName：originalText`，同样丢弃 URL、作者、篇名、朝代和核对时间：`apps/web/src/features/export/toText.ts:23-35`。
- JSON 仍保存完整 `sourcesUsed` 和字符区间，这一点是可用的 audit baseline；缺口主要在 PNG/TXT 被当作独立作品出口时没有相应说明。

**用户影响**

用户拿 PNG 或 TXT 去分享、投稿或保存时，读者无法确认引文来自哪部作品、哪个页面、何时核验，也无法把来源对应到具体诗句。即使 JSON 完整，普通用户分享的通常是 PNG/TXT，来源治理在两份面向人的出口中断开。

**最小验收**

- PNG 按命中句输出作者、朝代、篇名、原句、来源、等级、URL/核对键和数据版本；空间不足时可缩短 URL 展示，但不得删除逐句绑定。
- TXT 增加逐句来源块，明确区分原文、化用原句、AI 参与和未核验状态。
- 用一条明示集句、一条化用和一处 AI 采用同时导出 PNG/TXT/JSON，三份结果必须语义一致。

### SIM-03 后端“完全一致”被前端原字比较推翻，明示集句被错误阻断

**严重度：高**

**证据**

- 后端先将查询繁转简，并基于数据包的 `searchText` 做规范化比较；两边去空格和标点相同即返回 `exact, 1.0`：`apps/api/app/services/similarity_service.py:29-35`、`apps/api/app/services/similarity_service.py:38-59`、`apps/api/app/services/similarity_service.py:139-164`。
- 结果卡片却直接用未归一化的 `target.text === match.source.lineText` 判断能否标为集句：`apps/web/src/features/editor/SimilarityDialog.tsx:79-110`。
- 真正写来源时又用同一套原字比较，并强制把 `quote` 降为 `adaptation`：`apps/web/src/routes/WorkspacePage.tsx:464-487`。
- 在运行中的 `http://127.0.0.1:5173` 实测：输入简体“云涩回车泪脸新”，结果展示繁体来源“雲澀回車淚臉新”，等级和分数为“完全一致 / 100%”，同一张卡片却提示“原文不完全一致，只能标为化用”，“标为明示集句”按钮为禁用状态。

**用户影响**

同一句诗只因繁简字形不同，就不能被记为原句集句，只能被误标为化用或不标；导出的来源档案因此会低估集句、夸大改写，破坏产品最核心的出处可信度。

**最小验收**

- 后端在 `SimilarityMatch` 中返回统一的规范化相等结果或 `isExact`，前端不要再次按原始 Unicode 字符推断。
- UI 禁用规则和实际写来源路径共用同一判定；简体查询命中繁体原文时，允许“标为明示集句”。
- 增加简体查询 / 繁体来源的 UI 与导出往返测试，并断言 `exact_quote` 与 100% 等级同时成立。

### MAT-01 已加入项目的参考材料无法移除

**严重度：中**

**证据**

- 资料库把材料直接追加为 `creationContext.references`，并写入 `status: "pinned"`：`apps/web/src/features/evidence/libraryReference.ts:42-69`。
- 创作上下文组件只遍历并展示这些参考，没有删除、拒绝或编辑回调：`apps/web/src/features/brief/CreationContextPanel.tsx:166-194`。
- 数据协议虽然支持 `status: "rejected"`，但资料库加入路径和上下文组件都没有产生该状态的 UI：`packages/poetry-core/src/schema.ts:111-126`。
- 隔离浏览器实测中，“加入材料”成功保存，随后 JSON 的 `creationContext.references` 数量为 1；页面只显示原文和来源，没有移除按钮。

**用户影响**

误点、误选作者或误加入不相关材料后，用户无法把项目恢复到加入前；这些材料还会持续进入创作上下文，干扰后续 AI 参考。

**最小验收**

- 每个“参考资料”提供“移除/拒绝”，更新 `status/revision/updatedAt` 并持久化。
- 操作成功后立即从侧栏消失，但可在撤销或历史中恢复。
- 测试加入、重复加入、移除、刷新恢复及 JSON 往返。

### DRAFT-01 一份损坏草稿会遮住所有可用草稿和备份

**严重度：高**

**证据**

- `listProjects()` 对整张表逐条 `parseStoredProject()`；任意一条失败就抛出，整个列表没有逐条隔离：`apps/web/src/lib/db/projectRepository.ts:42-55`、`apps/web/src/lib/db/projectRepository.ts:87-111`。
- 草稿页把活动列表和回收站列表放进同一个 `Promise.all`；任一列表失败后只显示通用错误：`apps/web/src/features/drafts/DraftLibrary.tsx:53-65`、`apps/web/src/features/drafts/DraftLibrary.tsx:307-316`。
- 备份页同样先调用 `listProjects()`，失败后只能显示“无法读取本地草稿列表”：`apps/web/src/features/settings/BackupPanel.tsx:28-39`。
- `lib/db/recovery.ts` 只是转出 JSON 导入函数，没有 IndexedDB 单记录恢复或绕过损坏项的能力：`apps/web/src/lib/db/recovery.ts:1-4`。
- 隔离浏览器中先创建一份有效草稿，再写入一条字段损坏的记录；刷新 `/drafts` 后有效草稿链接数为 0，只显示“草稿列表读取失败，现有数据没有被删除”；`/settings` 的备份区则停在“正在读取本地草稿…”。

**用户影响**

一个版本不兼容或半写入记录就能让用户看不到、也无法导出其余所有有效作品；错误文案虽然声称数据未删除，却没有提供定位、隔离、导出或修复损坏项的用户路径。

**最小验收**

- 列表按记录隔离解析：有效项照常显示，损坏项以可识别卡片列出。
- 损坏项提供“导出原始记录”“删除单条记录”“重新导入 JSON”操作；备份页也必须能继续导出所有有效项目。
- 测试一条损坏 + 一条有效、损坏项在回收站、损坏项在活动列表三种情况。

### PWA-02 正式内测启动器不会注册 Service Worker

**严重度：高**

**证据**

- 文档把根目录启动脚本作为本机内测主路径：`README.md:47-63`，脚本实际调用 `scripts/beta-launcher.mjs`：`启动琢句内测版.cmd:15`。
- 启动器以 Vite 开发服务器启动 Web：`scripts/beta-launcher.mjs:17-60`、`scripts/beta-launcher.mjs:200-213`；没有构建后执行 `vite preview`。
- 应用只在 `import.meta.env.PROD` 时注册 Service Worker：`apps/web/src/app/registerServiceWorker.ts:1-11`。
- 对当前运行中的内测地址 `http://127.0.0.1:5173` 实测，`navigator.serviceWorker.getRegistrations()` 返回 0。

**用户影响**

用户按正式文档启动内测版后，界面仍提供安装、离线查询和离线数据更新语义，但 PWA 壳根本不会安装；关闭本地 Web 服务或脱离开发服务器后，无法用 Service Worker 打开应用。

**最小验收**

- 正式内测启动器改为启动已构建产物（如 `vite preview`），或在开发服务器显式注册可验证的开发 SW。
- 用启动脚本本身执行“首次启动 → SW ready → 关闭服务/断网 → 重开项目、资料库与导出”的验收。
- 在 Service Worker 未注册时，设置页明确显示“当前离线能力不可用”，不得只显示数据包已安装。

### UPD-03 “已安装”只信 localStorage，缓存缺失仍显示当前离线可用

**严重度：中**

**证据**

- 当前版本直接读取 `localStorage`：`apps/web/src/lib/data/dataPackService.ts:125-139`。
- 设置页只依据该返回值显示“当前数据版本”，没有检查对应文件是否仍在 CacheStorage：`apps/web/src/features/settings/DataUpdatePanel.tsx:16-23`。
- 检查更新只比较版本字符串，即便结果为“已经是最新”，仍保留 `pending` 并渲染“下载并校验”：`apps/web/src/lib/data/dataPackService.ts:63-79`、`apps/web/src/features/settings/DataUpdatePanel.tsx:26-36`、`apps/web/src/features/settings/DataUpdatePanel.tsx:91-113`。
- 隔离浏览器实测：把 `zhuoju.dataPack.activeVersion` 设为 `2026.11.21.2` 但不创建对应缓存，页面显示“当前数据版本：2026.11.21.2”；`caches.has(...)` 为 false；点击检查后又同时显示“当前已经是最新数据版本”“可用版本：2026.11.21.2”和“下载并校验”。

**用户影响**

浏览器清理缓存、隐私清理或配额回收后，用户仍会被告知离线包存在且是最新；真正断网使用时本地资料才失败，用户无法区分“未安装”“缓存损坏”和“版本最新”。

**最小验收**

- 当前版本状态必须由 CacheStorage 中完整文件、manifest 和哈希校验共同决定。
- 缓存缺失显示“需要重新下载”，不得显示“已安装”或“最新”；最新版本时隐藏下载动作。
- 测试 localStorage 有值但缓存为空、缓存只有部分文件、哈希不符三种状态。

### SET-02 “只需设置一次”与进程内存语义冲突，且无法清除配置

**严重度：中**

**证据**

- 设置页写明“只需在 Web 设置一次”：`apps/web/src/features/settings/ProviderSettings.tsx:91-95`。
- 后端配置只保存在模块级 `_runtime_config`：`apps/api/app/services/llm/backend_config.py:8-30`、`apps/api/app/services/llm/backend_config.py:48-69`。
- 项目自己的 README 明确写“服务重启后需要重新填写”：`README.md:88-95`，与设置页承诺相反。
- 设置表单只能替换 Key/模型，没有清除配置或切回“不启用 AI”的按钮：`apps/web/src/features/settings/ProviderSettings.tsx:96-134`。

**用户影响**

用户会误以为关闭内测启动窗口后配置仍在；下次启动遇到未配置状态时，会把它当成故障。用户也无法主动撤销 Key，只能替换成另一个值或等待进程重启。

**最小验收**

- 文案明确写“仅对当前后台进程有效，重启后需重新配置”，或把配置接到明确的持久化密钥方案。
- 提供“清除 AI 配置”并回到 `configured=false` 的动作。
- 增加服务重启前后状态和清除配置测试。

### EXP-02 TXT/PNG 不导出资料库加入的参考材料

**严重度：中**

**证据**

- 资料库“加入材料”写入的是 `project.creationContext.references`：`apps/web/src/features/evidence/libraryReference.ts:52-69`。
- TXT 只读取 `project.sourcesUsed`，不读取 `creationContext.references`：`apps/web/src/features/export/toText.ts:30-35`。
- PNG 同样只读取 `project.sourcesUsed`：`apps/web/src/features/export/PoemCard.tsx:34-48`。
- 隔离浏览器实测：从资料库加入“空山新雨后”后，JSON 有 1 条 `creationContext.references`，其中包含来源 URL；同一项目的 TXT 不含该原句或 URL。

**用户影响**

用户在资料库辛苦固定、作为创作依据的材料，不会出现在面向人的 TXT/PNG 出口；只保存或分享这两种格式时，研究链会完全消失。

**最小验收**

- TXT/PNG 区分“已固定参考”和“正文实际采用来源”，并分别导出。
- 若产品有意不把参考材料放进作品出口，设置/导出对话框必须明确写“TXT/PNG 不含加入材料，完整档案仅 JSON”。
- 用一条固定参考、一条明示集句、一条化用做三格式一致性验收。

### DS-07 数据包有 415 行重复正文额外记录和 16 行纯缺字记录

**严重度：低**

**证据**

- 构建去重集合在每个源文件调用内重新创建，且核心材料与基础材料另走一次合并；没有对最终 90,108 行执行全局正文规范化去重：`scripts/build_local_poetry_library.py:147-199`、`scripts/build_local_poetry_library.py:282-328`、`scripts/build_local_poetry_library.py:377-385`。
- 对当前包按 `lineText` 实测：89,693 个不同正文值，390 个重复值对应 415 行额外记录；例如“□□□□□”出现 16 次。
- 当前包另有 141 行含 `□`；Worker 没有把这类行排除出检索或“加入材料”：`apps/web/src/workers/searchEngine.ts:83-105`。

**用户影响**

总数和筛选结果会被重复或缺字片段抬高，用户可能在同一结果里看到一字不差的重复项，或把残缺转录当作可引用材料。

**最小验收**

- 发布前按规范化正文（含繁简、空白和标点策略）全局去重并重新公布真实可用数量。
- 纯缺字符号行不进入默认检索和加入材料；部分缺字行显式标“残缺转录”。
- 构建测试断言最终包没有纯占位行、重复行数量为 0 或按明确版本策略计数。

### SIM-04 相似结果没有显示“二手材料”层级，分数还复用了网页来源样式

**严重度：中**

**证据**

- 前端相似来源类型没有 `sourceTier`、`dataVersion` 或查询时间：`apps/web/src/features/editor/SimilarityDialog.tsx:5-13`。
- 后端 `SimilaritySource` 同样只返回正文、标题、作者、朝代、来源名和 URL：`apps/api/app/schemas/similarity.py:17-25`。
- 相似卡片把一个百分比分数放在 `source-tier-web` 样式中，且没有文本“二手材料”：`apps/web/src/features/editor/SimilarityDialog.tsx:82-95`。
- 当前 90,108 条相似来源全部是 `secondary`；层级信息在 API 响应中已经丢失，见 `docs/data-provenance.md:5-8` 与本报告的数据包断言。

**用户影响**

用户只能看到“100%”或“高度相似”，却不知道这是公版二手材料，也没有 WEB 待核实提示或数据版本。颜色可能进一步暗示错误层级，破坏“四类来源始终可区分”的治理承诺。

**最小验收**

- `SimilaritySource` 返回 `sourceTier` 与 `dataVersion`，卡片以文字显示“二手材料 · 2026.11.21.2”。
- 分数使用独立的相似度样式，不复用任何 `source-tier-*` 语义。
- 端到端测试断言相似卡片同时显示层级文本、版本和分数。

### PWA-03 默认资料库并不离线可用，离线测试没有验证检索结果

**严重度：中**

**证据**

- Service Worker 明确不处理 `/data-packs/`：`apps/web/public/sw.js:24-34`。
- 未启用离线包时，资料库依次网络请求 `latest.json` 和 48,767,320 字节的 `materials.json`：`apps/web/src/lib/data/materialPack.ts:79-110`。
- 设置页却写“未安装离线包时仍可使用随站点发布的本地语料索引”：`apps/web/src/features/settings/DataUpdatePanel.tsx:85-90`；没有限定“仅在线”。
- 离线 E2E 进入资料库后只断言标题“资料库”和“检索本地材料”可见，没有断言加载条数、检索结果或“加入材料”：`apps/web/tests/e2e/offline.spec.ts:37-45`。

**用户影响**

用户若尚未安装离线包，会被告知仍可使用随站索引；但断网、普通 HTTP 缓存被清理或文件被驱逐后，页面可能只剩空资料库和错误文案。现有测试即使资料加载失败也能通过。

**最小验收**

- 文案改为“联网时可使用随站索引；离线使用须先安装数据包”，或把基础包确定性预缓存。
- 离线 E2E 必须输入一个已知关键词并断言具体正文结果，再执行“加入材料”与刷新恢复。
- 测试“未安装包 + 断网 + 空 HTTP cache”得到明确安装引导，而不是仅显示空标题。

### EXP-03 AI 采用记录无法复现实际模型和请求

**严重度：中**

**证据**

- 候选采用和初稿逐句采用都把模型名固定写成 `backend-configured`：`apps/web/src/features/ai/WorkspaceAiPanel.tsx:405-413`、`apps/web/src/features/ai/WorkspaceAiPanel.tsx:570-577`。
- 写入项目时进一步把 `promptSnapshot` 固定为 `user-invoked-workspace-ai`：`apps/web/src/features/ai/aiController.ts:37-49`。
- JSON 导出原样保留 `adoptedAiRecords`，因此用户看到的“模型记录”是占位词，不是设置页实际使用的 `deepseek-flash` 或 `deepseek-v4-pro`：`packages/poetry-core/src/types.ts:119-128`。
- 产品要求完整 JSON 包含采用过的 AI 内容及模型记录：`docs/product-plan.md:768-784`。

**用户影响**

AI 参与声明存在，但审计者无法知道是哪一个模型生成、当时使用什么上下文或约束，也无法在模型或设置变化后复核来源；这会让“完整 JSON”看起来比实际更可信。

**最小验收**

- 配置接口把当前模型名传给 AI 面板；采用时记录实际模型，而不是占位词。
- 保存足以复现的提示、模板版本、约束和上下文摘要；若隐私上不保存全文，至少记录可验证的摘要与模板版本。
- 切换模型后各采用一次，JSON 中的模型字段必须分别对应实际配置值。

## 补充实测通过项

- 当前包在运行中的资料库实测加载完成耗时约 820ms；简体“空山新雨后”返回 1 条精确材料；朝代“唐”、作者“王维”、五言筛选均可返回结果。
- 隔离浏览器完成“创建草稿 → 输入正文 → 等待自动保存 → 刷新”后，正文仍为“秋色满江天欲暮”；草稿重命名、删除到回收站、恢复均成功。
- 从资料库加入“空山新雨后”后，工作台与 JSON 均保留该固定参考；导出的严格 JSON 可在新浏览器配置中导回，正文、标题、`creationContext.references` 和 `dataVersion` 均保留。
- 当前运行中的 `/v1/assistant/config` 响应不含 Key 字段；数据更新实际文件大小为 48,767,320 字节且与 manifest 的 SHA-256 一致。

## 用户任务完成性判断

| 用户目标 | 当前结果 |
| --- | --- |
| 在 90,108 条资料中搜索常见简体名句 | 部分可用；核心 24 首优先命中 |
| 用繁体正文或繁体作者搜索 | 不完整；查询和作者筛选存在繁简错位 |
| 按作者/朝代/五七言筛选 | 朝代和字长可用；作者筛选对繁简数据不可靠 |
| 浏览全部筛选结果 | 不可完成；只返回前 20 条且不显示总数 |
| 从资料库加入材料 | 条件可用；首次用户和未指定目标项目时不可完成 |
| 查看材料出处 | 核心篇可看作品页；基础 90,000 条只能看批次 JSON |
| 检查当前句重复 | 可完成；结果临时保留 |
| 检查全篇重复 | 不可完成 |
| 导出相似检查记录 | 不可完成 |
| 导入已知古诗并保留来源 | 网络和时序理想时可用；失败/抢先创建时可能错误声明为用户输入 |
| 草稿搜索、筛选、回收站 | 可完成 |
| 恢复指定历史快照 | 不可完成；只能恢复最后一个 |
| 导入旧 JSON 而不覆盖现有作品 | 默认不保证；同 ID 静默覆盖 |
| 整体备份全部草稿 | 不可完成；只能逐份导出活动草稿 |
| 启用新数据包后继续复现旧项目 | 不可完成；项目版本指针未参与查询 |
| 查看更新包大小、来源、发布时间 | 当前不可完成 |
| 断网继续创作 | 二次在线加载后已验证；首访后立即断网未获确定性保证 |
| 分享带完整来源的 PNG/TXT | 不完整；缺字段且丢失逐句映射 |
| 在相似结果中确认来源是二手材料 | 不可完成；API 丢层级，UI 不显示 |
| 用默认资料库断网检索 | 不保证；须先安装离线包，当前离线 E2E 未断言结果 |
| 从 JSON 复现 AI 采用的模型与提示 | 不可完成；模型与提示为占位文本 |

## 审计边界

- 本轮没有修改任何源码、测试、数据包或设置。
- 没有读取或输出任何 API Key；只检查了配置接口返回给浏览器的字段和 UI 文案。
- 交互实测全部使用 Playwright 的一次性浏览器上下文：草稿、损坏记录和缓存状态只存在于该临时上下文；没有触碰现有用户 IndexedDB 或仓库文件。导出下载只读取到该次会话的临时目录。
- 运行中 API 补充断言：当前句“明月松间照”返回 8 条且首条为 `exact`；把整首《山居秋暝》正文作为一次请求返回 0 条，佐证当前句可用而全篇模式不存在。
- 当前工作树本身包含其他未提交改动；本报告只描述审计时的实际文件状态。
