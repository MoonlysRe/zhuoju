# 琢句功能空壳审计（2026-11-22）

> 范围：当前工作树；React Web、FastAPI API、Web Worker 与 IndexedDB/CacheStorage 接线。
>
> 方法：从生产入口追踪路由、组件事件、请求、状态写入、持久化与后续消费者；测试文件仅作为“是否存在生产调用”的反证，不计作产品接线。未修改源码，未提交。
>
> 基线：`HEAD=6063bc84e4b57eb06938a3748eb7464b99b40ee4`，审计对象是当日包含未提交修改的工作树。

## 严重度口径

- **P1 高**：核心承诺失真、会误导用户或可能造成不可逆数据损失。
- **P2 中**：入口存在但能力不可完成，或状态/反馈与真实行为不一致。
- **P3 低**：测试或类型中存在、生产不可达的死代码，易造成“已验证”的错觉。

## 结论摘要

共 28 项：P1 10 项、P2 17 项、P3 1 项。

| ID | 严重度 | 结论 | 主要用户后果 |
|---|---|---|---|
| GAP-01 | P1 | PWA 安装时未预缓存构建后的 JS/CSS | 新用户首次断网重载可能得到空白或残缺应用 |
| GAP-02 | P1 | 导入古句的出处查询失败时会静默降级为用户原文 | 离线或后台故障时，已知古诗被错误当成用户原创 |
| GAP-03 | P1 | AI 初稿逐句“已采用”先于真实写入，且结果新鲜度遗漏锁定状态 | 锁定冲突或保存失败时，界面仍显示已采用 |
| GAP-04 | P1 | JSON 导入遇到同 ID 草稿时静默覆盖并删除旧快照 | 恢复旧备份可能无条件覆盖较新的草稿 |
| GAP-05 | P1 | “旧项目保留原数据版本指针”只有文案，没有实现 | 所有新项目实际写入 `dataVersion: "none"`，更新后无法复现旧语料 |
| GAP-13 | P1 | “直接开始写”不创建创作上下文，工作台又把上下文锁成只读 | 快速开始的新稿被当成旧项目，方向和骨架无法继续生长 |
| GAP-16 | P1 | 工作台保存的创作简报没有进入 AI 请求，也没有使旧 AI 结果过期 | 用户改了主题、情绪或备注，AI 仍按旧种子/上下文生成 |
| GAP-22 | P1 | 跨域部署的 CORS 允许方法缺少 `PUT`，但设置页用 `PUT` 保存 Key | 同一部署中 AI 请求可用、Key/模型保存却被浏览器预检拦截 |
| GAP-23 | P1 | 候选请求会过滤描述式约束，前端复验却使用未过滤原文 | 一条描述性“必含”要求即可让全部候选被判无效并从界面消失 |
| GAP-24 | P1 | 本地检索未统一繁简归一化，作者筛选用展示字段而非简体检索字段 | 繁体查询或无繁简一致的作者筛选会静默漏掉大量真实材料 |
| GAP-06 | P2 | 网页证据可搜索、可展示，但不能加入当前草稿 | “网页线索”类型存在，但用户无法把结果放进创作上下文或交给 AI |
| GAP-07 | P2 | 匿名统计开关和事件 API 存在，但业务代码从不发送事件 | 用户可切换一个没有实际数据链路的隐私控制 |
| GAP-08 | P2 | 服务端 `/v1/search` 未被 Web 调用；模式、筛选与来源层级未真实执行 | 若作为 API 使用，语义/混合模式仍是同一关键词查询，筛选被忽略，来源被硬标为主源 |
| GAP-09 | P2 | 设置页把 localStorage 指针当作“已安装”，资料库则检查真实缓存 | 缓存被浏览器清理后，两页会分别显示“已安装”和“随站点发布” |
| GAP-10 | P2 | “减少此类方向”只影响当前页面显示，不进入后续生成请求且刷新即丢 | 模型仍反复生成该方向，控制感类似真实个性化但没有持久效果 |
| GAP-11 | P2 | 删除当前草稿后没有清除“最后打开的草稿”指针 | 资料库仍对已删除草稿显示“加入材料”，首次点击才报错 |
| GAP-14 | P2 | AI 候选、初稿和鉴赏结果只存在组件内存 | 刷新或重新打开后，上一次完成的分析全部消失 |
| GAP-15 | P2 | AI 候选的 `evidenceIds` 被接收后既不完全展示，也不随采用写入项目 | 用户无法核验 AI 声称引用的材料，采用记录只留下文本 |
| GAP-17 | P2 | 已下载未启用的数据包只存在组件内存中 | 刷新或离开设置页后无法直接启用，只能重新检查/下载 |
| GAP-18 | P2 | 离线包只校验字节大小和 SHA-256，不校验材料内容 | 哈希正确的坏包也能“启用成功”，之后整库失败或静默缺条 |
| GAP-19 | P2 | AI 鉴赏的“格律”维度和已选证据没有真实输入依据 | 鉴赏无法知道韵书/格律配置，候选请求只带证据 ID 而不带证据正文 |
| GAP-20 | P2 | AI 采用记录把真实模型和提示写成通用占位符 | JSON 审计只能看到 `backend-configured` 和固定字符串 |
| GAP-21 | P2 | 整稿导入解析了标题，但创建项目没有使用 | 粘贴带题诗稿后，标题可能被 AI 主题或“未命名诗稿”替代 |
| GAP-25 | P2 | 资料库没有目标草稿选择或标题；无“最后草稿”时“加入材料”直接不渲染 | 用户只能先离开资料库打开草稿，而且仍无法确认材料会加入哪一份 |
| GAP-26 | P2 | 自动保存队列中的旧写入完成时会把状态改成“已保存”，即使更新修改仍在队列 | 用户看到“已保存”后离开页面，最后几次输入仍可能尚未落盘 |
| GAP-27 | P2 | PNG/TXT 导出缺少完整来源档案和逐句映射 | 导出件不足以核对作者、篇名、朝代、URL、检索时间和数据版本 |
| GAP-28 | P2 | AI 结果切换标签页会卸载子面板并清空其中的采用/隐藏状态 | 返回初稿或候选页时，“已采用”和“已减少方向”看起来没有发生过 |
| GAP-12 | P3 | 若干路由组件、编辑命令栈和检索排序函数仅被测试引用 | 测试通过不能证明这些流程在产品入口可用，部分能力没有用户入口 |

## P1 高严重度

### GAP-01：首次安装后不能保证离线启动

**证据**

- `apps/web/public/sw.js:1-5`：安装阶段只缓存 `"/"`、`"/manifest.webmanifest"`、`"/icon.svg"`，没有清单化缓存构建后的 `/assets/*.js` 与 `/assets/*.css`。
- `apps/web/public/sw.js:50-58`：普通静态资源只有在 Service Worker 已控制页面、发生请求且缓存未命中时，才由在线响应动态写入缓存。
- `apps/web/src/features/evidence/LocalSearchPanel.tsx:41-49`：本地搜索 Worker 是进入资料库时才通过 `new Worker(new URL("../../workers/search.worker.ts", import.meta.url))` 请求的独立构建分片，应用壳安装阶段没有把它加入预缓存。
- `apps/web/src/features/evidence/LocalSearchPanel.tsx:50-81`：组件只设置 `worker.onmessage`，没有 `worker.onerror`；Worker 分片加载失败时不会进入可见错误分支，初始“正在准备本地索引…”状态可能一直保留。
- `apps/web/tests/e2e/offline.spec.ts:25-30`：离线验收在断网前先等待 `navigator.serviceWorker.ready`，随后额外在线 `reload()`，并等待 `navigator.serviceWorker.controller`；这一步给了资源被在线动态缓存的机会。
- `apps/web/tests/e2e/offline.spec.ts:31-37`：测试还在断网前先打开一次资料库，因此 Worker 分片已有机会被动态缓存，未覆盖“在设置页安装数据包、从未打开资料库就断网”的首次启动路径。
- `apps/web/src/app/registerServiceWorker.ts:1-10`：注册逻辑只注册 `/sw.js`，没有传递构建资产清单或主动预热资源。

**用户可见后果**

全新浏览器第一次打开应用时，页面资源是在 Service Worker 接管前加载的；此时记录里可能已有应用壳和离线数据包，但主 JS/CSS 未被 Service Worker 预缓存。即使主应用能靠普通 HTTP 缓存启动，若用户只在设置页下载了数据包、从未打开资料库，独立 Worker 分片也尚未被 CacheStorage 保存；断网后打开资料库会停在“正在准备本地索引”。浏览器 HTTP 缓存可能偶然掩盖问题，因此当前行为是“无法保证”，而不是稳定离线。

**最小验收步骤**

1. 使用全新浏览器配置或全新 origin，加载一次应用，只等待 Service Worker 变为 active/ready。
2. 不执行额外在线重载，直接断网并硬重载 `/workspace/:id` 或 `/library`。
3. 期望应用壳、主 JS/CSS、IndexedDB 草稿与本地 Worker 搜索均可启动；验收时同时禁用 HTTP cache。

### GAP-02：古句出处查询失败时，导入内容被静默称为用户输入

**证据**

- `apps/web/src/features/brief/HomeComposer.tsx:180-186`：识别出正文后，逐句请求 `/v1/similarity` 以建立出处。
- `apps/web/src/features/brief/HomeComposer.tsx:361-457,663-680`：创建项目只读取当时已经到达的 `exactImportSources`；按钮禁用条件没有等待或指示出处查询仍在进行，因此接口稍慢时用户可先创建，随后到达的来源也不会回填正文。
- `apps/web/src/features/brief/HomeComposer.tsx:283-309`：网络失败、非 2xx、JSON 异常均直接返回空匹配，既不保留“未核实”状态，也不向页面提示出处核验失败。
- `apps/web/src/features/brief/HomeComposer.tsx:324-335`：只有匹配结果中明确存在 `exact` 时才写入 `exactImportSources`。
- `apps/web/src/features/brief/HomeComposer.tsx:426-447`：只有 `exactImportSources[lineText]` 存在时才调用 `markExactQuote`；否则诗句没有任何来源 span。
- `apps/web/src/features/export/PoemCard.tsx:34-46`：没有 `sourcesUsed` 时固定输出“正文由用户输入或组织；未引用已登记来源”。
- `apps/web/src/app/AppShell.tsx:39-42` 与 `apps/web/src/routes/SettingsPage.tsx:27-30` 对外宣称格律、本地资料和导出可独立于后台使用；该离线路径没有等价的前端出处查询。

**用户可见后果**

后台未启动、断网或相似接口失败时，用户粘贴《静夜思》等已知古诗仍能顺利创建草稿，但系统没有显示“出处尚未核验”。即使接口可用，用户点得稍快也可能在来源响应前完成创建，之后的匹配结果不会写回已建项目。工作台、JSON 与 PNG 诗笺随后会把内容表现为普通用户正文，PNG 甚至明确写出“正文由用户输入”。这会把“无法核验/尚未完成”误表示为“无来源/用户原创”。

**最小验收步骤**

1. 关闭 API 或断网，在首页粘贴一首四句五言名篇并创建草稿。
2. 检查工作台来源标记、JSON `lines[].spans` 与 PNG 诗笺声明。
3. 期望状态为“出处未核验/离线未查得”，不得退化为无来源的用户正文。
4. API 可用时再次导入同一诗，期望精确匹配升级为带来源的明示集句。
5. 将 `/v1/similarity` 延迟 2 秒，在结果返回前点击创建；期望按钮显示“正在核对出处”并阻止提交，或允许提交但同时写入“待核实”来源状态。

### GAP-03：AI 初稿显示“已采用”早于真实写入，并遗漏锁定变化

**证据**

- `apps/web/src/features/ai/WorkspaceAiPanel.tsx:90-97`：AI 结果签名只包含正文和创作上下文 revision，不包含 `locks`。
- `apps/web/src/features/ai/DraftComparePanel.tsx:71-86`：点击“采用此句”后先更新本地 `adoptedLines`，再调用同步返回的 `onAdoptLine`。
- `apps/web/src/features/ai/WorkspaceAiPanel.tsx:405-414`：`adoptDraft` 调用 `onAdopt` 后立即把目标句切到下一句；没有等待写入结果，也没有成功/失败回调。
- `apps/web/src/routes/WorkspacePage.tsx:413-438`：`adoptAi` 捕获错误后只更新保存状态，函数最终正常返回。
- `apps/web/src/features/ai/aiController.ts:28-33`：真正的采用操作会调用 `validateNoLockedMutation`，锁定冲突时不会写入项目。

**用户可见后果**

生成初稿后再锁定某一句，系统不会把旧初稿标记为过期。用户采用一条与锁定内容冲突的初稿时，项目不会改变，但对比区仍显示“已采用”，目标句还会跳到下一句；只有上方保存状态可能短暂出现错误。用户很容易误以为稿件已经写入。

**最小验收步骤**

1. 生成三份初稿，随后锁定当前句的一个不同字位。
2. 点击与该锁定冲突的“采用此句”。
3. 期望按钮进入等待状态；失败时不显示“已采用”、不切换目标句，并在该条候选旁说明锁定冲突。
4. 保存成功后才把该行标记为“已采用”，并保留项目更新时间。

### GAP-04：同 ID JSON 导入会静默覆盖现有草稿并重建快照

**证据**

- `apps/web/src/features/settings/BackupPanel.tsx:45-50`：文件通过严格校验后直接调用 `repository.saveProject(project)`，没有列出同 ID 冲突，也没有覆盖确认。
- `apps/web/src/lib/db/projectRepository.ts:135-164`：`saveProject` 对项目执行 Dexie `put`，随后删除该 `projectId` 的全部快照，再写入导入项目自带的快照。
- `apps/web/src/features/export/importProjectJson.ts:18-44`：导入保留 JSON 中的完整项目 ID 与快照，不会自动生成新 ID。
- `apps/web/src/features/settings/BackupPanel.tsx:28-35,49-50`：成功提示刚写入就被 `refresh()` 的“共 N 份本地草稿”覆盖，用户甚至可能看不到一次稳定的成功/覆盖反馈。

**用户可见后果**

用户从备份恢复一个旧 JSON 时，如果当前浏览器里已有同 ID、更新版本的草稿，当前正文会被直接覆盖，且没有覆盖确认或覆盖前快照；完成后的“已导入”提示又会被列表刷新静默替换。之后即使发现导入了旧备份，也可能无法回到覆盖前状态。

**最小验收步骤**

1. 创建草稿并保存若干修改，确保已有本地快照。
2. 导入该草稿较早导出的同 ID JSON。
3. 期望先显示比较/冲突确认；若选择恢复，应保留覆盖前草稿的可恢复副本。
4. 选择取消时，当前正文、更新时间和快照必须完全不变。

### GAP-05：数据包历史版本指针是文案，不是实现

**证据**

- `apps/web/src/features/settings/DataUpdatePanel.tsx:71-79`：启用后向用户显示“旧项目仍保留原版本指针”。
- `packages/poetry-core/src/forms.ts:100-126`：新建项目只有传入 `dataVersion` 才使用它，否则固定写 `"none"`。
- `apps/web/src/features/brief/HomeComposer.tsx:415-421` 与 `apps/web/src/features/brief/HomeComposer.tsx:473-477`：两个生产创建入口均没有传入当前已启用的数据包版本。
- `apps/web/src/lib/data/materialPack.ts:53-72`：资料库只读取全局 `zhuoju.dataPack.activeVersion` 并加载当前缓存；没有任何“按项目 dataVersion 选择资料包”的分支。
- `apps/web/src/features/export/toText.ts:17-20`：导出会写出 `project.dataVersion`，因此用户可直接看到新项目为 `none`。
- `apps/web/tests/e2e/offline.spec.ts:63-68`：现有验收明确期望新建项目导出为 `dataVersion: "none"`。

**用户可见后果**

数据包更新后，旧项目不会继续使用它创建时的语料版本；“旧项目仍保留原版本指针”的提示与真实行为不符。用户之后重新检查出处、资料或导出时，看到的是全局当前版本，且文本导出仍写 `none`，无法说明作品依据的是哪一版语料。

**最小验收步骤**

1. 启用数据包 A，创建项目并保存项目数据版本。
2. 启用数据包 B，重新打开项目并检查资料/相似句来源。
3. 期望项目继续按 A 解析并明确显示 A；如主动切换，必须由用户确认并产生新版本记录/快照。

### GAP-13：“直接开始写”不创建创作上下文，进入工作台后上下文又不可编辑

**证据**

- `apps/web/src/features/brief/HomeComposer.tsx:468-478`：生产入口“直接开始写”只把 `title`、`skillLevel`、`form` 交给 `repository.createProject`，没有传入种子、问题、方向或 `creationContext`。
- `packages/poetry-core/src/forms.ts:100-129`：`createBlankProject` 仅在调用方传入 `creationContext` 时才挂载上下文；本路径未传入，因此新项目天然没有上下文。
- `packages/poetry-core/src/creationStage.ts:8-11`：后续 `advanceCreationStage` 发现没有上下文时直接返回原项目，不会补建种子、意图或部分稿状态。
- `apps/web/src/routes/WorkspacePage.tsx:517-545`：只有存在 `project.creationContext` 才展示正式上下文；直接从首页快速开始的新项目会进入“旧项目没有正式创作上下文”的旧项目兼容文案。
- `apps/web/src/routes/WorkspacePage.tsx:537`：工作台把 `CreationContextPanel` 固定为 `interactive={false}`，且没有传入 `onAnswerQuestion` 或 `onSelectDirection`。
- `apps/web/src/features/brief/CreationContextPanel.tsx:101-110,126-143`：问题选项和方向卡片的点击入口依赖上述回调，工作台中按钮因此被禁用。
- `apps/web/src/features/brief/CreationContextPanel.tsx:148-164`：骨架只有只读列表，没有编辑、跳过、重选或重建动作。
- `docs/superpowers/specs/2026-11-21-growing-creation-context-design.md:359-366,450-473`：目标行为要求快速进入工作台也从种子或半稿开始、持续更新同一上下文，并允许编辑/跳过/重建骨架、刷新后恢复。

**用户可见后果**

首页显眼的“直接开始写”会创建一份完全没有创作上下文的新稿；进入工作台后，它被描述成“旧项目”，而不是当前种子或半稿。随后用户也不能在工作台重新回答问题、调整方向或编辑骨架，只能看到一组禁用按钮或只读预览。“从第一个词开始生长”的能力实际只在先经过“整理为创作简报”的主路径上成立。

**最小验收步骤**

1. 在全新浏览器中点击“直接开始写”，进入七绝工作台。
2. 检查 IndexedDB：`PoemProject.creationContext` 必须存在，阶段从种子/空半稿开始，而不是缺失。
3. 写下一句，确认阶段进入半稿且 `revision` 增加；刷新后状态仍在。
4. 在工作台改变一次方向，并编辑、跳过或重建一个骨架槽位；刷新后修改仍保留。
5. 页面不得把当日新建项目显示为“旧项目”。

### GAP-16：保存后的创作简报与 AI 侧栏不是同一条上下文链

**证据**

- `apps/web/src/routes/WorkspacePage.tsx:243-253`：工作台中的 `BriefEditor` 编辑只更新并持久化 `project.brief`。
- `apps/web/src/features/ai/WorkspaceAiPanel.tsx:90-97`：AI 结果新鲜度签名只包含正文和 `creationContext.revision`，不包含 `project.brief`。
- `apps/web/src/features/ai/WorkspaceAiPanel.tsx:99-117`：从简报中提取给 AI 的只有“必含词”和“禁用词”。
- `apps/web/src/features/ai/WorkspaceAiPanel.tsx:336-379`：局部候选和初稿请求没有发送 `theme`、`scene`、`emotion`、`audience`、`season` 或 `notes`；鉴赏请求同样不发送简报。
- `apps/api/app/schemas/candidates.py:20-33`、`apps/api/app/schemas/drafts.py:18-28`、`apps/api/app/schemas/critique.py:8-13`：三份后台请求契约都没有 `CreationBrief` 字段。
- `apps/web/src/routes/WorkspacePage.tsx:517-537`：进入工作台后 `CreationContextPanel` 被设为 `interactive={false}`，问题答案和方向选择按钮全部禁用；用户无法在工作台内修正旧上下文。

**用户可见后果**

用户在“创作简报”里把主题、场景或情绪从“秋夜思乡”改成“春江送别”，状态栏也显示简报已保存，但 AI 仍通过旧 `creationContext.seed`、旧方向以及原来两个硬约束生成内容。已经显示的初稿或鉴赏也不会因为简报改动变成“可能过期”。用户会感觉 AI 看到了保存后的简报，实际模型没有收到这些字段。

**最小验收步骤**

1. 创建一首诗，打开 AI 侧栏生成一份初稿。
2. 只修改工作台简报的主题、场景、情绪和备注并确认保存，不改正文或创作上下文。
3. 再请求局部候选和鉴赏，检查请求体是否包含修改后的完整简报，旧结果是否被标为过期。
4. 期望 AI 请求与保存的简报一致；若旧背景上下文仍参与生成，应显示其层级并与最新简报冲突项一并发送。

### GAP-22：跨域部署时设置页无法保存 DeepSeek 配置

**证据**

- `apps/api/app/main.py:33-38`：CORS 的 `allow_methods` 只有 `GET`、`POST`、`OPTIONS`，没有 `PUT`。
- `apps/web/src/features/settings/ProviderSettings.tsx:25-64`：读取配置使用 `GET /v1/assistant/config`，保存配置使用 `PUT /v1/assistant/config`。
- `docs/deployment.md:6-8`：部署说明明确前端和 FastAPI 分开部署，并由 CORS 放行配置的前端域名。
- `apps/api/tests/test_cors.py:1-14`：现有 CORS 测试只验证 `POST` 预检，没有覆盖设置页实际使用的 `PUT`。

**用户可见后果**

当前端和 API 不同源时，配置读取可以成功，但保存 Key 或切换模型会触发浏览器的 `PUT` 预检。服务端未允许该 HTTP 方法，浏览器会直接阻断请求；用户会在设置页看到“配置保存失败”，而口述候选、初稿等 `POST` 请求仍可能因后台已有 Key 而工作。这会让“配置页是否真的保存”非常难以判断。

**最小验收步骤**

1. 让 Web 与 API 分别处于两个配置允许的来源。配置必填项必须由用户提供，不得提交到报告或日志。
2. 在设置页提交 Key 和模型，记录浏览器预检 `OPTIONS /v1/assistant/config` 与 `Access-Control-Request-Method: PUT`。
3. 期望预检通过，响应允许 `PUT`，随后实际保存返回 200；刷新页面后模型名仍一致。
4. 增加 CORS 测试，断言设置接口的 `PUT` 预检可用，同时确认响应仍不包含 Key。

### GAP-23：描述式必含词会让全部局部候选被判无效

**证据**

- `apps/web/src/features/ai/poemConstraints.ts:1-17`：`literalPoemConstraints` 会把含“保留、围绕、展开、情绪、避免”等描述式内容筛掉，不作为逐字词约束。
- `apps/web/src/features/ai/WorkspaceAiPanel.tsx:118-120,433-436`：界面检测到这种差异后明确声称“创作方向会用于构思，但不会作为逐字必含或禁用词校验”。
- `apps/web/src/features/ai/WorkspaceAiPanel.tsx:99-117,335-353`：候选请求发送的确实是经过上述过滤的 `candidateMustInclude`。
- `apps/web/src/features/ai/WorkspaceAiPanel.tsx:121-128`：但同页交给本地复验的 `validationRequest.mustInclude` 仍是未过滤的 `project.brief.mustInclude`。
- `apps/web/src/features/ai/candidateValidation.ts:28-40`：复验要求每个 `mustInclude` 字符串都逐字出现在候选正文中。
- `apps/web/src/features/ai/CandidatePanel.tsx:37-50,103-121`：无效候选不会进入卡片列表，全部无效时只显示“模型返回的候选均未通过锁定或约束检查”。

**用户可见后果**

用户把“保留孤灯意象”或“围绕等待展开”写进必含要求时，模型根本不会收到它作为逐字约束，但前端仍要求七字候选逐字包含这整句话。结果是八条正常候选全部被判无效并隐藏；页面还把原因归为“锁定或约束”，用户会误以为模型反复失败或锁定冲突，无法知道是前端两套约束口径不一致。

**最小验收步骤**

1. 创建七绝，在必含词中填入“保留孤灯意象”，请求局部候选。
2. 模拟接口返回八条不含该整句、但满足锁定与字数的合法候选。
3. 期望这些候选显示为可用；描述式要求只能作为生成上下文，不能被当作逐字 `includes` 校验。
4. 再增加一次只含“孤灯”的短词，验证真正的逐字约束仍会拦截不含该词的候选。

### GAP-24：本地检索的繁简与作者筛选口径不一致

**证据**

- `scripts/build_local_poetry_library.py:177-190`：数据包同时保存展示字段 `author` 与简体检索字段 `searchAuthor`。
- `apps/web/src/workers/searchEngine.ts:67-91`：关键词只与 `searchText/searchTitle/searchAuthor` 等简体字段比较，但用户输入没有先做繁转简。
- `apps/web/src/workers/searchEngine.ts:95-98`：作者筛选用原始 `material.author` 比较，没有使用 `material.searchAuthor`。
- `apps/web/src/workers/searchEngine.ts:112-151`：最终命中理由又按原始展示字段重新计算，无法补回索引阶段遗漏的材料。

**用户可见后果**

同一批材料会因繁简输入而时有时无：输入繁体正文可能查不到已收录的简体检索字段；选择作者时又可能把同一作者的多数繁体展示记录排除。用户只看到“没有找到符合当前条件的材料”，无法区分是未收录、筛选错误还是繁简体差异。

**最小验收步骤**

1. 分别用简体与繁体输入同一名句，查询当前资料库。
2. 分别用简体作者名筛选同一作者，检查结果数量与来源。
3. 期望查询、正文、标题和作者筛选使用同一繁简规范形，简体与繁体查询得到同一集合。
4. 增加作者筛选测试，确保比较 `searchAuthor` 或统一归一化后的作者值，而不是直接比较展示字段。

## P2 中严重度

### GAP-06：网页搜索结果是只读孤岛，不能进入创作上下文

**证据**

- `apps/web/src/routes/LibraryPage.tsx:108-113`：`WebEvidenceDialog` 未接收当前项目 ID、保存回调或仓库实例。
- `apps/web/src/features/evidence/WebEvidenceDialog.tsx:23-24`：组件状态只有查询、结果、提示和 loading，没有“加入/固定到草稿”动作。
- `apps/web/src/features/evidence/WebEvidenceDialog.tsx:99-117`：每个结果只渲染文本、标签和外部链接。
- `apps/web/src/features/evidence/libraryReference.ts:29-60`：数据模型已支持 `web_evidence` 并可写成 `pinned`，但生产调用者 `LibraryPage.tsx:61-91` 只把 Worker 的本地 `SearchMaterial` 传给它。
- `apps/web/src/features/brief/CreationContextPanel.tsx:31-33,166-193` 与 `apps/web/src/features/ai/creationContextSnapshot.ts:81-92`：系统能展示并发送 pinned `web_evidence`，但网页搜索没有生成该记录的入口。

**用户可见后果**

用户可以在资料库搜索网页线索并打开外部链接，却无法把这条线索固定到当前草稿。工作台的“网页线索”分区和 AI 的 pinned reference 链路因此没有可用的用户入口；搜索完成后仍要手工复制、另存或重新输入。

**最小验收步骤**

1. 打开存在的本地草稿，在资料库执行网页搜索。
2. 点击结果中的“加入当前草稿/固定为网页线索”。
3. 返回工作台，期望出现 `web_evidence` 且状态为 pinned。
4. 发起 AI 候选请求，期望请求体的 `creationContext.pinnedReferences` 包含该链接；刷新后仍存在。

### GAP-07：匿名统计只有设置开关和客户端定义，没有业务事件发送者

**证据**

- `apps/web/src/features/settings/PrivacySettings.tsx:13-35`：复选框确实读写 `zhuoju.telemetry.enabled`。
- `apps/web/src/lib/telemetry/client.ts:42-98`：客户端具备八个固定事件方法，并会向 `/v1/events` 发送。
- 生产源码检索 `telemetryClient` 只命中 `apps/web/src/lib/telemetry/client.ts:98` 的定义，没有任何页面、编辑器、AI、导出或错误边界调用；其余匹配均只在测试中。
- `apps/api/app/api/v1/events.py:16-21` 与 `apps/api/app/services/analytics_service.py:18-35` 的后端写入链路是真实存在的，但没有前端生产调用者。
- `scripts/cleanup_analytics.py:6-8` 只有手动执行入口；仓库内没有部署、cron、计划任务或服务启动代码引用该脚本，因此即便未来接上事件发送，“30 天自动清理”也没有生产调度证据。

**用户可见后果**

“允许匿名统计”看起来是一个完整隐私控制，但无论开启还是关闭，产品都不会产生其声明的固定事件。用户无法从界面判断这是“控制有效”还是“统计功能未接线”，产品侧也无法用这些事件评估实际使用；隐私文案中的自动保留期限还依赖一项未调度的手工脚本。

**最小验收步骤**

1. 开启统计，依次创建项目、锁定、请求鉴赏和导出。
2. 在 Network 中期望出现固定白名单事件；数据库中不出现正文、查询或提示。
3. 关闭统计后重复操作，期望 `/v1/events` 为零请求。
4. 在测试时钟中写入 31 天前的事件，运行生产计划任务入口，期望旧事件被删除且近期事件保留。

### GAP-08：服务端检索 API 是测试专用路径，且没有真实执行其宣称的模式和筛选

**证据**

- `apps/api/app/schemas/search.py:8,15-20`：请求契约宣称支持 `keyword`、`semantic`、`hybrid`、朝代、作者、字长和来源层级。
- `apps/api/app/api/v1/search.py:16-28`：路由已注册。
- `apps/api/app/services/search.py:112-119`：生产 `search` 只把 `query/mode/limit` 传给数据库查询，丢掉朝代、作者、字长、来源层级。
- `apps/api/app/services/search.py:133-165`：数据库执行始终是 `ILIKE` + `similarity()`；`mode` 只用于 `fitReason`，没有向量召回、RRF 或降级状态。
- `apps/api/app/services/search.py:141`：结果来源层级固定写为 `'primary'`，不使用数据表中的真实层级。
- `apps/api/app/services/search.py:51-109` 的 `fuse_and_rank` 只被 `apps/api/tests/test_search_ranker.py` 引用，生产路径没有调用。
- `scripts/build_embeddings.py:36-42`：即使配置了 `EMBEDDING_API_URL`，构建命令也没有请求嵌入服务或生成向量，只向输出文件写入 `{"status":"pending_remote_embedding"}`。
- Web 生产源码没有 `/v1/search` 请求；资料库实际使用 `apps/web/src/features/evidence/LocalSearchPanel.tsx:41-116` 的本地 Worker。

**用户可见后果**

当前 Web 界面里的资料库与服务端“混合检索”不是同一条链路；用户无法选择或使用 API 宣称的服务端语义检索。直接调用该 API 时，`semantic`、`hybrid` 与 `keyword` 不会产生模式对应的召回逻辑，筛选条件被忽略，所有结果还会被标为主源。所谓嵌入构建也不会生成真实向量。该空壳会直接影响来源治理和用户对“语义检索/混合检索”能力的判断。

**最小验收步骤**

1. 分别以 `keyword`、`semantic`、`hybrid` 和不同的作者/朝代/字长条件请求 `/v1/search`。
2. 期望模式改变真实召回排序；筛选在 SQL 或预排序阶段生效；不可用语义检索时返回 `degraded: true`。
3. 期望 `sourceTier` 与数据库来源一致，而非恒为 `primary`。
4. 若产品只提供本地 Worker 搜索，则删除未接线的服务端能力宣称与测试专用路径。
5. 运行嵌入构建后检查输出必须包含与输入逐条对应的真实数值向量，而不是状态占位对象。

### GAP-09：设置页可能把已被清理的数据包继续显示为“已安装”

**证据**

- `apps/web/src/lib/data/dataPackService.ts:127-132`：`getCurrentVersion()` 只读取 localStorage 指针，不检查对应 CacheStorage 是否存在。
- `apps/web/src/features/settings/DataUpdatePanel.tsx:16-23`：只要有 localStorage 值就显示“当前数据版本”和“已安装”语境。
- `apps/web/src/lib/data/materialPack.ts:53-77`：资料库会检查 `caches.match(/data-packs/:version/materials.json)`；缓存缺失时静默返回 `null`。
- `apps/web/src/lib/data/materialPack.ts:79-119`：随后回退到站点自带最新资料包，并把可用性标为 `bundled`。

**用户可见后果**

浏览器清理或驱逐 CacheStorage 后，设置页仍可能显示旧版本已安装；资料库却已在实际使用在线随包语料。用户会以为断网仍可用，直到真正断网才发现安装失效。

**最小验收步骤**

1. 安装并启用数据包，确认设置页和资料库都显示已安装。
2. 仅删除对应的 CacheStorage 条目，保留 localStorage。
3. 重新打开设置和资料库；两处应一致显示“安装损坏/未安装”，并提供重新下载，而不能继续报告已安装。

### GAP-10：“减少此类方向”不改变后续生成，仅改变当前页面显示

**证据**

- `apps/web/src/features/ai/CandidatePanel.tsx:52-64`：提示用户“后续请求会优先显示其他方向”。
- `apps/web/src/features/ai/sessionPreference.ts:6-35`：拒绝方向存于模块内存 `Map`，没有持久化，也没有进入 API 请求。
- `apps/web/src/features/ai/WorkspaceAiPanel.tsx:337-353`：后续候选请求只发送诗体、正文、锁定、约束、证据 ID 与创作上下文，没有发送被拒绝的方向。
- `apps/web/src/features/ai/CandidatePanel.tsx:33-45,91-101`：被拒绝方向主要通过组件内 `hiddenRoutes` 隐藏；刷新页面后组件状态丢失。

**用户可见后果**

用户点击“减少此类方向”后，当次列表会隐藏该路线，容易理解为 AI 已记住偏好；但重新生成仍会消耗一条候选在该方向上，刷新后该方向也会回来。当前实现只能过滤已生成结果，不能真正调整后续生成。

**最小验收步骤**

1. 拒绝“稳妥”方向并重新生成。
2. 检查请求体是否携带项目级方向偏好，响应是否不再包含该方向。
3. 刷新页面后偏好仍应存在；若要提供恢复，应显式清除偏好并产生可验证的新请求。

### GAP-11：删除当前草稿后，资料库仍引用已删除的“最后草稿”

**证据**

- `apps/web/src/routes/WorkspacePage.tsx:231-240`：打开工作台时把项目 ID 写入 `zhuoju.lastProjectId`。
- `apps/web/src/lib/db/projectRepository.ts:171-195`：删除只把项目移入 `trashedProjects`，不会清除 localStorage 指针。
- `apps/web/src/routes/LibraryPage.tsx:51-59`：资料库每次挂载都重新读取该指针。
- `apps/web/src/routes/LibraryPage.tsx:61-71`：只有用户实际点击“加入材料”并发现项目不存在时，才把组件内 `currentProjectId` 清空，且没有移除 localStorage。
- `apps/web/src/features/evidence/MaterialCard.tsx:55-62`：只要传入的 ID 为 truthy 就显示“加入材料”，不会再显示复制按钮。

**用户可见后果**

用户删除最近打开的草稿后进入资料库，仍会看到面向该草稿的“加入材料”按钮。首次点击才提示草稿不存在；离开资料库再回来，错误控件会再次出现。

**最小验收步骤**

1. 打开草稿 A，返回草稿库进入回收站删除 A。
2. 打开资料库并执行一次本地搜索。
3. 期望不显示“加入材料”，而显示“先打开一份草稿”；刷新后仍保持同样状态。

### GAP-14：AI 已完成的分析没有本机持久化

**证据**

- `apps/web/src/features/ai/WorkspaceAiPanel.tsx:73-80`：候选、三份初稿、鉴赏、错误与 active result 都只是 React `useState`。
- `apps/web/src/features/ai/WorkspaceAiPanel.tsx:350-397`：三类请求成功后仅写入上述组件状态，没有调用项目仓库、IndexedDB 或 localStorage 保存“最近完成分析”。
- `apps/web/src/lib/db/database.ts:21-31`：数据库只有项目、快照、回收站三张表，没有 AI 分析结果表。
- `apps/web/src/routes/WorkspacePage.tsx:734-742`：工作台只把当前 `project` 传入 AI 侧栏，没有传入或保存独立分析记录。
- `docs/superpowers/specs/2026-11-21-growing-creation-context-design.md:471-475`：设计要求刷新或重新打开后恢复上下文和最近完成的分析。

**用户可见后果**

用户等待模型完成局部候选、三份初稿或整体鉴赏后，只要刷新页面、关闭后重开工作台或重新加载应用，结果就会全部消失；关闭侧栏但不刷新时结果仍在，这会强化“只是临时面板”的体验。界面没有说明这些结果仅限本次页面内存。

**最小验收步骤**

1. 分别生成候选、三份初稿和整体鉴赏，确认页面内可见。
2. 刷新工作台并重新打开 AI 侧栏。
3. 期望恢复与当前正文 revision 匹配的最近完成结果；若产品决定不持久化，侧栏必须先明确显示“刷新后清空”，且不得宣称可恢复。
4. 正文修改后恢复的结果必须标为旧 revision，不能无提示直接采用。

### GAP-15：AI 候选携带的 `evidenceIds` 在界面上被丢弃

**证据**

- `apps/api/app/schemas/candidates.py:47`：候选响应契约允许返回 `evidenceIds`。
- `apps/web/src/features/ai/candidateValidation.ts:10-17`：前端 `CandidateItem` 类型保留 `evidenceIds`。
- `apps/web/src/features/ai/WorkspaceAiPanel.tsx:129-144`：响应到展示模型时会复制 `evidenceIds`。
- `apps/web/src/features/ai/CandidateCard.tsx:20-45`：实际候选卡只展示路线、文本、理由和“AI 联想”布尔标签，没有使用 `evidenceIds`，也没有链接到已选材料。
- `apps/web/src/features/ai/aiController.ts:37-57`：采用候选时只保存文本、起止区间和 AI 记录 ID，没有把 `evidenceIds` 转成项目来源或采用记录字段。

**用户可见后果**

当模型返回非空 `evidenceIds` 时，用户既看不到候选引用了哪些材料，也无法在正文来源检查器中复核；采用后这些关联也从项目数据中消失。界面看起来有材料和 AI 联动，但最终只保留了 AI 文本。

**最小验收步骤**

1. 让候选接口返回至少一个存在于 `project.sourcesUsed` 的 `evidenceIds`。
2. 候选卡应显示材料名/来源等级，并允许打开对应材料。
3. 点击采用后，正文 span 或 `adoptedAiRecords` 必须保留可追溯的 evidence 关联；不存在或已删除的 ID 应明确标为“来源失效”。

### GAP-17：已下载未启用的数据包在刷新后“消失”

**证据**

- `apps/web/src/features/settings/DataUpdatePanel.tsx:10-14`：`pending` 与 `staged` 只保存在 React 组件状态中。
- `apps/web/src/features/settings/DataUpdatePanel.tsx:47-57`：下载并校验成功后，代码只把 `staged` 设为 `true` 并更新提示。
- `apps/web/src/features/settings/DataUpdatePanel.tsx:16-24`：组件重新挂载时只读取当前已启用版本，没有枚举 CacheStorage 中已下载的版本。
- `apps/web/src/features/settings/DataUpdatePanel.tsx:115-122`：“启用新数据”按钮只有在当前组件内存同时存在 `pending && staged` 时才渲染。
- `apps/web/src/lib/data/dataPackService.ts:111-119`：下载阶段把包写入版本缓存，但激活只由后续显式调用执行；服务没有“列出已暂存包”的接口。
- `apps/web/tests/e2e/offline.spec.ts:116-126`：更新验收在同一个页面内完成检查、下载、启用，没有覆盖中途刷新或导航。

**用户可见后果**

用户看到“已下载并通过校验，等待你启用”后，只要刷新设置页、切换到其他页面或关闭标签，再回来就没有“启用新数据”按钮。虽然缓存仍在，界面无法发现它，用户只能重新检查并点击下载，才能恢复启用入口。

**最小验收步骤**

1. 检查并下载一个新数据包，停在“等待启用”状态。
2. 刷新设置页，或先进入工作台再返回设置。
3. 期望仍能看到该已下载版本及“启用新数据”按钮，且无需再次下载。
4. 若暂存包损坏或清单已不存在，应明确标记不可启用并允许清除。

### GAP-18：数据包校验只证明“字节没变”，没有证明“材料能加载”

**证据**

- `apps/web/src/lib/data/dataPackService.ts:88-111`：下载过程只比较文件大小与 SHA-256，然后把原始字节直接写入缓存。
- `apps/web/src/lib/data/dataPackService.ts:114-119`：`activateUpdate` 只检查缓存键是否存在；不解析 `materials.json`，不检查空文件、JSON 语法、记录结构或可检索条数。
- `apps/web/src/lib/data/materialPack.ts:42-50`：真正加载时才检查顶层数组，并且用 `filter(isSearchMaterial)` 静默丢弃不合格记录；只要还剩一条就视为成功。
- `apps/web/src/features/settings/DataUpdatePanel.tsx:56-57,71-79`：界面会先宣布“下载并通过哈希校验”，再宣布“已启用数据版本”，即使内容校验尚未发生。

**用户可见后果**

一个哈希正确但内容损坏的包可以通过下载和启用；直到用户进入资料库才报“格式不正确”，或者更糟地只加载部分数据却显示“已加载 N 条”。可搜索、已启用和来源完整性看起来都已成功，实际数据包不可用或被静默截断。

**最小验收步骤**

1. 制作 SHA-256 与大小均正确、但正文为 `{}`、空数组或含一条非法记录的 manifest 包。
2. 点击“下载并校验”和“启用新数据”。
3. 期望启用前解析材料 schema，空包或全非法包被拒绝；部分非法记录应报告丢弃数量并要求确认。
4. 失败时旧数据版本必须保持启用，资料库不得显示新版本。

### GAP-19：AI 鉴赏的“格律”与候选的“已选证据”缺少真正依据

**证据**

- `apps/web/src/features/ai/CritiquePanel.tsx:14-35`：鉴赏固定展示“典故与出处”和“格律”维度。
- `apps/web/src/features/ai/WorkspaceAiPanel.tsx:386-394`：鉴赏请求只发送正文、证据 ID 和 `creationContext`，没有发送诗体、韵书、韵部、首句是否入韵或锁定范围。
- `apps/api/app/schemas/critique.py:8-13`：后台鉴赏契约同样没有诗体或韵书字段。
- `apps/web/src/features/ai/WorkspaceAiPanel.tsx:348,374,390`：候选、初稿、鉴赏均只把 `project.sourcesUsed` 映射成 ID 数组，没有发送 `originalText`、`sourceName`、`sourceTier` 或 URL。
- `apps/api/app/services/candidate_service.py:42-50`、`apps/api/app/services/draft_service.py:69-89`、`apps/api/app/services/critique_service.py:35-44`：服务只把请求对象交给模型，没有按 `selectedEvidenceIds` 查询项目来源；当前进程也没有项目来源存储。
- `apps/web/src/features/ai/WorkspaceAiPanel.tsx:349,375`：材料扩展开关固定为 `false`，界面也没有逐条选择材料或显式开启扩展的控件。

**用户可见后果**

用户选择了平水韵、锁定了一个字、并采用了带原文的候选，但 AI 侧栏只看到几个不透明 ID。要求“整体鉴赏”时，模型不知道选用的韵书，却仍给出“格律”评价；要求初稿时，模型也不知道已选来源的正文。用户会以为 AI 正在基于工作台中的材料和约束分析，实际只能猜。

**最小验收步骤**

1. 建立一首七绝，选择平水韵，锁定一处字位，并加入一条带原文和 URL 的已采用来源。
2. 请求候选、初稿和鉴赏，记录实际请求体。
3. 期望请求包含诗体/韵书/韵部/锁定及被选来源的可见正文；或由服务端按项目 ID 安全解析来源。
4. 若产品暂不允许材料扩展，应隐藏 `allowMaterialExpansion` 契约并明确“仅使用已固定参考”；若允许，必须有显式开关和逐条新增结果。

### GAP-20：AI 采用记录的“模型”和“提示快照”是占位字符串

**证据**

- `apps/web/src/features/settings/ProviderSettings.tsx:23-38`：后台配置响应包含真实模型名，并会回填到设置页。
- `apps/web/src/features/ai/WorkspaceAiPanel.tsx:405-412`：初稿采用时固定写入 `model: "backend-configured"`。
- `apps/web/src/features/ai/WorkspaceAiPanel.tsx:570-577`：局部候选采用时同样固定写 `model: "backend-configured"`。
- `apps/web/src/features/ai/aiController.ts:37-50`：保存到 `adoptedAiRecords` 的 `promptSnapshot` 固定为 `"user-invoked-workspace-ai"`，没有任何简报、上下文 revision、约束摘要或请求哈希。
- `apps/web/src/features/export/toProjectJson.ts:1-6`：完整 JSON 会原样导出这些采用记录。

**用户可见后果**

用户切换 `deepseek-flash` 与 `deepseek-v4-pro` 后，导出 JSON 里的模型始终是 `backend-configured`，提示快照也始终是同一句话。导出结果看似保留了模型记录和提示审计，实际无法判断内容由哪个模型、哪一版简报和上下文生成，之后无法可靠复核。

**最小验收步骤**

1. 在设置中选择模型 A，采用一条 AI 候选；再切换模型 B，采用另一条。
2. 导出 JSON，检查两条 `adoptedAiRecords`。
3. 期望分别记录真实模型标识、接口的非敏感部分、上下文 revision 和可审计的提示摘要/哈希。
4. 不得记录 API Key、请求头或完整未采用输出。

### GAP-21：整稿导入识别出的标题没有进入新项目

**证据**

- `apps/web/src/features/brief/draftParser.ts:88-112`：解析器会识别第一行非诗句文本为 `title`。
- `apps/web/src/features/brief/draftParser.ts:169-174`：`planDraftImport` 返回该 `title`，现有单测也断言能够识别标题。
- `apps/web/src/features/brief/HomeComposer.tsx:415-421`：创建项目时标题固定取 `brief.theme`，没有使用 `importPlan.title`。
- `apps/web/src/features/brief/HomeComposer.tsx:579-592`：正文导入预览显示诗体，但没有显示解析出的标题，用户无法在创建前发现它将被丢弃。

**用户可见后果**

用户粘贴“秋夜独坐 + 四句七言”的整稿后，系统在内部已经识别出标题，但创建项目时可能改用 AI 补出的主题，最终得到与原文标题不同的草稿名；无主题时则显示“未命名诗稿”。导入预览没有显示这一差异。

**最小验收步骤**

1. 粘贴一个标题不是五言/七言、随后恰好四句七言的草稿。
2. 在确认页检查是否显示解析标题，并创建项目。
3. 期望标题、简报主题和正文标题能够分别编辑；未由用户改动时，项目标题采用解析出的原文标题而不是 AI 主题。

### GAP-25：资料库不显示目标草稿，且首次使用时没有“加入材料”

**证据**

- `apps/web/src/routes/LibraryPage.tsx:51-59`：资料库只从 `localStorage["zhuoju.lastProjectId"]` 读取一个不可见的项目 ID。
- `apps/web/src/features/evidence/MaterialCard.tsx:55-71`：只有 `currentProjectId` 与 `onAdd` 同时存在时才渲染“加入材料”，否则只渲染“复制原文”。
- `apps/web/src/routes/LibraryPage.tsx:61-65`：虽然 `addMaterial` 内有“请先打开一份草稿”的提示分支，但无项目时按钮根本不会渲染，用户无法触发该提示。
- `apps/web/src/routes/LibraryPage.tsx:93-118`：页面没有项目选择器，也没有展示材料将加入的草稿标题。

**用户可见后果**

首次打开资料库或没有“最后草稿”时，用户只能复制原文，会以为资料库不支持加入草稿。存在多份草稿时，即使按钮出现，用户也不知道材料会进入哪一份；它可能进入几天前最后打开的项目。要使用功能，必须先离开资料库打开目标草稿，再重新回来。

**最小验收步骤**

1. 清空本地状态，直接打开资料库并检索一条材料。
2. 期望“加入材料”按钮仍可见；无目标时禁用并显示“选择/打开草稿”。
3. 打开两份草稿后回到资料库，期望页面明确显示目标草稿标题并允许切换。
4. 加入后检查目标项目的 `creationContext.references`，同时“复制原文”仍可用。

### GAP-26：自动保存状态可能先于最新修改显示“已保存”

**证据**

- `apps/web/src/routes/WorkspacePage.tsx:123-140`：每个排队操作独立执行 `.then(() => setSaveState({ kind: "saved", ... }))`，没有用修订号判断哪个操作代表最新内容。
- `apps/web/src/routes/WorkspacePage.tsx:288-309`：连续正文修改会立即更新内存并入队，但后续队列操作开始时不会再次设置“正在保存”。
- `apps/web/src/features/editor/WorkspaceStatusBar.tsx:34-64`：状态栏只显示最后一次写入回调的文本，没有显式重试或“当前仍有未落盘修改”状态。
- `apps/web/src/routes/WorkspacePage.tsx` 中没有 `pagehide`、`visibilitychange` 或离开前刷新保存队列的处理。

**用户可见后果**

用户快速输入两次后，第一次保存完成会把状态改成“已保存”，即使第二次修改仍在队列中；用户据此关闭页面，可能丢失最后几次输入。保存失败时虽会显示错误文字，但用户没有一键重试，也不能从页面直接导出一份当前内存项目作为后备。

**最小验收步骤**

1. 人为延迟第一次 IndexedDB 保存，并连续触发两次正文修改。
2. 检查第一次写入完成而第二次仍待写入时，状态不得显示“已保存到本地”。
3. 让最新一次保存失败，期望状态保持明确失败并出现“重试保存”和“立即导出 JSON”。
4. 在页面隐藏或离开时验证队列有尽力刷新路径，且旧写入不会覆盖新修订。

### GAP-27：PNG/TXT 导出没有完整来源档案与逐句映射

**证据**

- `apps/web/src/features/export/PoemCard.tsx:34-48`：PNG 中每个来源只输出 `sourceName · 等级`，没有原句、URL、检索时间、数据版本或对应句号。
- `apps/web/src/features/export/toText.ts:23-35`：TXT 只输出去重后的来源身份和“来源名：原文”，同样没有逐句范围、URL 与核对时间。
- `apps/web/src/features/export/toProjectJson.ts:3-5`：只有 JSON 保留完整项目结构；PNG/TXT 不能作为可复核来源档案。
- `apps/web/src/features/editor/LineSourceInspector.tsx` 与项目 `lines[].spans` 已有逐字/逐句来源数据，但导出器没有消费这个映射。

**用户可见后果**

一首诗若第 2、4 句分别引用不同材料，PNG 只给出一个全卡来源列表，接收者无法知道哪一句来自哪里；TXT 也没有逐句范围。用户可能认为“来源声明会固定出现在诗笺中”就足以审计，实际缺少作者、篇名、朝代、URL、检索时间和数据版本，后续无法核验或区分化用和原句。

**最小验收步骤**

1. 在两句分别标记不同来源，其中至少一条含 URL 和检索时间，然后导出 PNG 与 TXT。
2. 期望每个来源至少能定位到句号/字符范围，并保留作者、篇名、朝代、URL、检索时间和数据版本。
3. 修改任一句后重新导出，过期来源不得继续显示为该句的当前依据。
4. 不要求把敏感信息写入图片；若 PNG 空间有限，可输出可读的来源编号并在同次导出附 TXT/JSON 清单。

### GAP-28：AI 结果标签切换会清空子面板内的采用与筛选状态

**证据**

- `apps/web/src/features/ai/WorkspaceAiPanel.tsx:527-559`：候选、初稿、鉴赏以标签页切换。
- `apps/web/src/features/ai/WorkspaceAiPanel.tsx:561-590`：子面板只在对应 `displayedResult` 时条件渲染，切走即卸载。
- `apps/web/src/features/ai/DraftComparePanel.tsx:29-37`：当前稿种和 `adoptedLines` 都存放在组件本地 state，卸载后重置。
- `apps/web/src/features/ai/CandidatePanel.tsx:32-35`：`showNear` 与 `hiddenRoutes` 也存放在组件本地 state，切回候选页时被重置。

**用户可见后果**

用户采用初稿第 2 句后切到“局部候选”，再切回“三份初稿”，该句会重新显示“采用此句”，之前选中的稿种也回到默认值；减少某个候选方向后切页再回来，被隐藏的方向会重新出现。正文或偏好可能已经写入，界面却表现成操作没有发生，用户容易重复采用或误判状态。

**最小验收步骤**

1. 同时生成局部候选与三份初稿。
2. 在初稿页采用第 2 句，在候选页减少一个方向。
3. 切到另一种 AI 结果再切回，检查采用标记、当前稿种、隐藏方向与恢复入口是否仍保留。
4. 期望状态至少保存在 `WorkspaceAiPanel` 生命周期内，并能从项目来源/采用记录恢复，而不是跟随子组件卸载。

## P3 低严重度

### GAP-12：若干测试通过项没有生产入口

**证据**

- `apps/web/src/features/brief/RouteChooser.tsx:23-59` 只在 `apps/web/src/features/brief/RouteChooser.test.tsx` 中被引用；生产首页实际渲染 `CreationContextPanel`。
- `apps/web/src/features/editor/projectStore.ts:61-185` 与 `apps/web/src/features/editor/commands.ts` 只在 `projectStore.test.ts` 中被引用；工作台实际使用 `useProjectHistory.ts`。
- `apps/web/src/features/editor/draftImport.ts:5-34` 只在 `draftImport.test.ts` 中被引用；生产导入使用 `features/brief/draftParser.ts`。
- `apps/api/app/services/embedding.py:17-37` 的 `EmbeddingService`、`DeterministicFakeEmbeddingProvider` 没有生产调用者。
- `apps/api/app/services/search.py:51-109` 的 `fuse_and_rank` 只被测试引用。

**用户可见后果**

这些单元测试能保持绿色，却不提供对应用户路径。尤其“路线选择卡片”和编辑命令栈的完成度不能作为真实产品能力证据；用户实际看到的是另一套组件/状态实现，部分类型化能力（如最终状态命令）没有 UI 入口。

**最小验收步骤**

1. 对每个“已完成”能力列出一个从路由、按钮到持久化消费者均可点击的生产路径。
2. 没有生产入口的原型应从验收矩阵移除以删除；保留则在真实页面接线并由 E2E 覆盖。

## API / Worker 生产接线矩阵

| 能力 | 生产接线事实 | 结论 |
|---|---|---|
| `/v1/brief` | `HomeComposer.tsx:188-263` 调用，并有本地回退 | 已接线 |
| `/v1/assistant/config` GET/PUT | `WorkspaceAiPanel.tsx:205-241`、`ProviderSettings.tsx:23-89` 调用 | 同源可用；跨域 `PUT` 预检被 CORS 阻断（GAP-22） |
| `/v1/assist/candidates` | `WorkspaceAiPanel.tsx:335-357` 调用 | 已接线 |
| `/v1/assist/drafts` | `WorkspaceAiPanel.tsx:364-384` 调用 | 已接线 |
| `/v1/assist/critique` | `WorkspaceAiPanel.tsx:386-399` 调用 | 已接线 |
| `/v1/evidence` | `WebEvidenceDialog.tsx:31-76` 调用，但结果不能进入草稿 | 部分接线 |
| `/v1/similarity` | `useSimilarityCheck.ts:64-143` 与 `HomeComposer.tsx:275-339` 调用 | 已接线 |
| `/v1/events` | 仅客户端定义，无生产调用 | 未接线 |
| `/v1/search` | 无 Web 生产调用；服务端实际查询不执行声明的模式/筛选，嵌入构建只写状态占位 | 未接线/实现空壳 |
| `/v1/data/manifest` | API 路由存在，Web 未调用；设置页直接读 `/data-packs/latest.json` | 未接线 |
| 本地搜索 Worker | `LocalSearchPanel.tsx:41-116` 创建并驱动 `search.worker.ts` | 已接线 |
| 数据包下载/哈希/激活 | `DataUpdatePanel.tsx:26-83` 调用真实 `DataPackService` 链路 | 已接线，但版本指针与安装状态有 GAP |

## 请求领域的覆盖结果

| 领域 | 真实实现 | 空壳/失真点 |
|---|---|---|
| AI 侧栏 | 配置检查、三类 AI 请求、锁定校验、项目写入均存在 | GAP-03、GAP-10、GAP-14、GAP-15、GAP-16、GAP-19、GAP-20；无诗体时按钮仍可点，触发后只显示“请先确认诗体” |
| 创作简报 | 本地解析、AI 补全、方向/问题、项目创建均存在 | GAP-02、GAP-13、GAP-16；AI 失败时回退存在，但直接开始不会建立上下文，后续简报编辑也不会进入 AI 请求 |
| 遥测 | 后端表、API、清理脚本与前端客户端存在 | GAP-07；设置开关没有生产事件消费者，清理脚本也没有部署调度证据 |
| 检索 | 本地 Worker 检索真实可用；资料库显示结果与筛选 | GAP-08；服务端检索未被产品使用，模式/筛选与嵌入构建未实现 |
| 资料库 | 本地材料可加入当前草稿参考；网页线索可展示 | GAP-06、GAP-11；网页结果不能固定，已删除草稿仍可被当作当前项目 |
| 回收站 | 移入、列表、恢复、永久删除均接到 IndexedDB | GAP-11；跨模块“最后草稿”状态未同步 |
| 导入导出 | TXT、JSON、PNG、严格 JSON 校验与下载真实存在 | GAP-02、GAP-04、GAP-21；出处状态、同 ID 覆盖和整稿标题存在风险 |
| 设置 | 后台 AI 配置、隐私开关、备份、数据更新入口均可达 | GAP-07、GAP-09、GAP-17；AI 配置本身已真实接线 |
| 离线更新 | 版本清单、包下载、大小/SHA-256 校验、手动激活均真实实现 | GAP-01、GAP-05、GAP-09、GAP-17、GAP-18 |

## 数据包与测试反证

- `apps/web/public/data-packs/latest.json:1-11` 当前声明版本 `2026.11.21.2`、单文件 `48767320` 字节及 SHA-256。
- 只读校验当前 `apps/web/public/data-packs/2026.11.21.2/materials.json`：文件大小与 manifest 一致，SHA-256 一致，共 90,108 条记录，全部为 `secondary`，字段均满足 `materialPack.ts` 的运行校验。
- 因此“数据包下载/校验/本地搜索”不是假功能；本报告中的离线问题集中在应用壳缓存、项目版本指针与安装状态一致性。
- `apps/web/tests/e2e/offline.spec.ts` 覆盖了“在线第二次加载后再断网”的路径，但没有覆盖“首次安装后立即断网”的路径。
- `apps/web/tests/e2e/offline.spec.ts:116-126` 在同一个页面内完成数据包检查、下载和启用，未覆盖下载后刷新、跨页面返回、缓存被清理，以及“哈希正确但内容非法”的数据包。

## 证据限制

- 本报告是当前工作树的静态只读审计；工作树在审计前已有大量未提交修改，未把其他改动归因于本审计。
- 未运行会写测试缓存、浏览器报告或截图的全量测试；生产调用判断来自入口、import、fetch 和持久化链路的静态追踪。
- 浏览器 HTTP 缓存、Service Worker 安装时机和缓存驱逐存在运行时差异；GAP-01/GAP-09 的最小验收应在隔离浏览器配置、禁用缓存或显式删除 CacheStorage 的条件下执行，避免被旧资源掩盖。
