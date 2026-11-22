# 琢句创作主链路完备性审计

日期：2026-11-22  
审计对象：`zhuoju` 当前工作树  
审计方式：只读审阅源码、状态模型、现有单元测试与 E2E 断言  

## 结论

当前版本已经具备“本地建稿、逐句编辑、锁定、自动保存、AI 候选、三稿、鉴赏、相似句处理、PNG 导出”的页面与基础动作，但主链路仍有多处“界面动作成立，创作事实没有随之成立”的断裂。

本报告记录 0 个 P0、12 个 P1、7 个 P2。最需要先处理的是：

1. 工作台里编辑创作简报后，新内容没有进入创作上下文或 AI 请求。
2. 用户回答关键问题后，方向和骨架不会随答案变化；较早回答还会导致后续 AI 问题被丢弃。
3. 改体、清除诗体、锁定、来源标记等操作没有统一使骨架和 AI 结果失效。
4. 三份初稿在采用真正成功前就显示“已采用”并跳到下一句。
5. 整稿正文和来源识别不是原子保存，正文可能被静默丢弃或来源丢失。

严重度口径：

- P0：可造成全链路不可用或不可恢复的数据毁损。
- P1：阻断用户完成关键目标，或让用户把未保存/未采用/未核验的状态误认为已完成。
- P2：可继续完成，但需要绕路、重来，或无法获得足够反馈和恢复路径。
- P3：低影响体验问题。

## 主链覆盖

| 用户旅程 | 当前可达性 | 主要证据 |
| --- | --- | --- |
| 首页种子、白话、整稿 → 简报 | 可达，但单句/混合半稿不能原样保存为正文 | P1-11 |
| 简报 → 问题、方向、骨架 | 可达，但只能选择，不能纠正；回答不改变规划 | P1-02、P1-03 |
| 简报 → 工作台 | 可达，但从“未定诗体”或“直接开始”进入时上下文不完整 | P2-01 |
| 逐句编辑、选择、锁定 | 编辑和锁定可用，但文字选区不会交给 AI | P1-05 |
| AI 候选、三稿、鉴赏 | 可达，但简报字段、锁定和来源变化没有完整进入结果依据 | P1-01、P1-04、P1-06 |
| 采用、撤销、保存 | 撤销和保存存在，但采用反馈可能早于真实成功 | P1-07 |
| 相似句 | 当前句绑定可用；导入时的来源核对存在竞态和静默失败 | P1-08 |
| 导出 | PNG 可用；完整文本/JSON 需离开工作台去设置页 | P2-04 |

## P1 问题

### P1-01 工作台修改简报后，新字段没有进入创作上下文或后续 AI 请求

**证据**

- `apps/web/src/routes/WorkspacePage.tsx:243-254`：`updateBrief()` 只替换 `project.brief` 并保存；没有更新 `project.creationContext`、`revision` 或 `updatedAt`。
- `apps/web/src/features/ai/creationContextSnapshot.ts:36-93`：发给 AI 的快照只由 `CreationContext` 生成，没有主题、场景、情绪、受众、节令或备注。
- `apps/web/src/features/ai/WorkspaceAiPanel.tsx:91-97`：结果失效签名只包含正文和 `creationContext.revision`，不含简报字段。
- `apps/web/src/features/ai/WorkspaceAiPanel.tsx:337-353`、`366-379`、`388-394`：候选、初稿、鉴赏请求均没有发送简报的主题、场景、情绪、受众、节令或备注。
- `apps/api/app/schemas/creation_context.py:51-67`：后端创作上下文契约本身也没有这些简报字段。

**用户影响**

用户在“编辑简报字段”中把主题从“秋夜独坐”改为“归乡无人等候”，再请求候选或鉴赏，界面显示修改已自动保存，但 AI 仍只看到原种子、旧方向和当前诗句。用户会以为 AI 已理解新要求，实际得到的仍是旧依据。

**修复验收**

- 建立唯一的当前创作事实快照，至少包含简报的主题、场景、情绪、受众、节令、必含词、禁用词和备注。
- 任一简报字段变化都递增上下文版本，取消依赖旧版本的请求，并把已有初稿/鉴赏标为过期。
- 用请求拦截测试证明：修改主题、场景、情绪、备注后，候选、三稿、鉴赏请求都包含最新值和递增后的版本。
- 新字段变化后，下一次 AI 结果中可看到本次实际使用的上下文摘要。

### P1-02 工作台中的种子、问题、方向和骨架全部只读，用户无法纠正 AI

**证据**

- `apps/web/src/routes/WorkspacePage.tsx:519-537`：工作台上下文抽屉固定传入 `interactive={false}`。
- `apps/web/src/features/brief/CreationContextPanel.tsx:88-113`：问题只能点击预设选项，没有自由回答、修改问题或跳过动作。
- `apps/web/src/features/brief/CreationContextPanel.tsx:125-143`：方向卡片只有选择动作，没有编辑、拒绝、合并或换一批。
- `apps/web/src/features/brief/CreationContextPanel.tsx:148-163`：骨架只读渲染为 `<ol>`，没有编辑、禁用节点、增删或重建。
- `apps/web/src/features/brief/BriefEditor.tsx:45-52`：原始输入永久 `readOnly`，工作台不能纠正最初种子。
- `packages/poetry-core/src/types.ts:48-57` 已定义 `skipped`，但前端业务代码没有把问题设为跳过的入口。

**用户影响**

AI 一旦误解种子、把路线标题或骨架作用理解错，用户只能从头建立另一个会话。进入工作台后更加没有恢复入口。这与“用户事实优先、AI 只能建议”的目标相反。

**修复验收**

- 支持自由文本回答和跳过问题，并显示回答来源与更新时间。
- 支持编辑、拒绝、恢复方向，以及编辑、禁用、增删和重建骨架节点。
- 工作台仍可修改种子和已确认意图；修改进入撤销/重做和自动保存。
- 所有用户修正标记为 `origin: user`，后续 AI 不得自动覆盖。
- 增加从工作台修正方向、骨架、种子后刷新恢复的测试。

### P1-03 关键问题的回答不会改变方向和骨架；已有任一回答还会丢弃 AI 问题

**证据**

- `apps/web/src/features/brief/creationContext.ts:175-204`：`answerQuestion()` 只更新问题的 `status`、`answer`、`origin` 和版本，不更新 `directions`、`skeleton` 或意图内容。
- `apps/web/src/features/brief/creationContext.ts:45-89`：本地方向与问题均为固定模板，不读取用户答案。
- `apps/web/src/features/brief/creationContext.ts:145-159`：只要已有任一问题状态为 `answered`，`applyBriefRoutes()` 就完全保留旧问题列表，不再合并 AI 返回的新问题。
- `apps/web/src/features/brief/HomeComposer.tsx:241-245`：用户只要有交互，AI 返回后提示“已补充 AI 理解、问题和方向”，但没有核对问题是否实际被采用。

**用户影响**

用户回答“追忆与物是人非”后，三条方向、结构建议和骨架保持不变，像是一个无效步骤。更严重的是，用户若先回答本地通用问题，AI 随后返回的更具体问题会被静默丢弃，同时界面仍声称已补充问题。

**修复验收**

- 回答后重新排序或生成方向和骨架，或至少把下游结果明确标记为“尚未基于该答案更新”。
- 保留已回答问题，并合并未出现过的 AI 问题，而不是丢弃整组 AI 问题。
- 提示必须逐项说明实际应用内容，例如“保留你的回答；新增 2 个 AI 问题；未覆盖你的方向选择”。
- 测试覆盖“先回答本地问题，AI 后返回”“AI 问题先返回，后回答”“修改既有答案”三种顺序。

### P1-04 改体和清除诗体不会同步骨架；应用旧诗体的 AI 结果仍可能显示为有效

**证据**

- `apps/web/src/features/editor/formChange.ts:157-184`：`applyFormChange()` 只改 `form`、`lines` 和快照，不更新 `creationContext.stage`、`skeleton` 或 `revision`。
- `apps/web/src/features/brief/HomeComposer.tsx:341-344`：`chooseForm(null)` 直接返回，没有清除或降级已有骨架。
- `apps/web/src/features/editor/PoemGrid.tsx:49-53`：诗句结构角色直接读取旧 `creationContext.skeleton`。
- `apps/web/src/features/ai/WorkspaceAiPanel.tsx:94-97`：AI 结果签名不包含诗体、韵书或骨架结构。

**用户影响**

- 四句绝句改为八句律诗后，骨架仍可能是“起、承、转、合”，第 5 至 8 句没有正确结构角色。
- 已生成绝句三稿后改为另一同类句数的诗体，空稿正文签名可能不变，旧三稿不会显示过期。
- 清除诗体后，界面可能同时显示“无诗体草稿”和旧诗体的完整骨架。

**修复验收**

- 诗体切换原子更新创作上下文：重建或迁移骨架、递增版本、记录快照。
- 清除诗体时把上下文降级为意图阶段，并隐藏旧骨架，或明确标注其待重新确认。
- AI 结果签名包含诗体、韵书和骨架内容；不兼容结果不可继续采用。
- 增加绝句↔律诗、五言↔七言、空稿改体、清除诗体的测试。

### P1-05 选择字词或短语后，AI 仍只能按整句请求候选

**证据**

- `apps/web/src/routes/WorkspacePage.tsx:105-108` 和 `698-700`：编辑器记录了 `lineIndex` 与 `charIndex`，但 `737` 只把 `targetLineIndex` 传给 AI 面板。
- `apps/web/src/features/ai/WorkspaceAiPanel.tsx:337-346`：候选请求固定 `level: "line"`、`currentText: targetLine.text`，没有选区起止位置。
- `apps/web/src/features/editor/LockToolbar.tsx:71-93`：编辑器支持字、短语、整句和整联动作，但 AI 候选请求没有对应作用范围。
- `apps/api/app/schemas/candidates.py:20-33`：后端契约支持 `character`、`word`、`line`、`couplet`，当前 UI 未使用前两种。

**用户影响**

用户选中一个不稳的字或二字短语并打开 AI，期望替换局部，却得到整句候选。采用后会影响整句，用户无法把“只帮我改这个字/词”的意图传给 AI。

**修复验收**

- 把当前选区 `{start,end}`、锁定范围和选区文本传入 AI 面板。
- 请求中的 `level` 与选区一致，返回候选按相同范围校验。
- 采用局部候选时只替换选区，保留其余文字和来源区间；锁定字符保持不变。
- 增加单字、短语、整句、整联四种请求与采用测试。

### P1-06 锁定和来源变化不会使已有 AI 结果失效

**证据**

- `apps/web/src/routes/WorkspacePage.tsx:318-333`：`updateLocks()` 只修改诗句锁定并保存，不更新创作上下文版本。
- `apps/web/src/features/ai/WorkspaceAiPanel.tsx:94-97`：结果签名只包含正文和上下文版本，不包含锁定或 `sourcesUsed`。
- `apps/web/src/routes/WorkspacePage.tsx:444-505`：相似句来源标记只修改 `line.spans` 和 `sourcesUsed`，不更新结果依据版本。
- `apps/web/src/features/ai/aiController.ts:28-32`：采用时才再次校验锁定，所以点击采用可能此时才失败。

**用户影响**

用户生成三稿后锁定一个新字，旧三稿仍显示为当前有效结果；点击采用时可能被锁定校验拦截，或者候选依据中缺少刚标记的古句来源。用户无法从界面判断结果是否基于最新锁定和来源状态。

**修复验收**

- 将正文、锁定、来源和当前材料纳入统一 `basisRevision` 或内容哈希。
- 锁定、解锁、标注来源或移除来源时，立即把候选/三稿/鉴赏标记为过期，并取消旧请求。
- 采用前校验本次结果的依据版本，而不只校验锁定字符。
- 测试覆盖“生成后锁定新字”“生成后标记来源”“请求等待中锁定”三种竞态。

### P1-07 三份初稿在采用真正成功前就显示“已采用”并跳到下一句

**证据**

- `apps/web/src/features/ai/DraftComparePanel.tsx:71-87`：点击时先本地写入 `adoptedLines`，随后调用返回 `void` 的 `onAdoptLine`。
- `apps/web/src/features/ai/aiController.ts:28-32`：实际采用可能因锁定内容变化抛出错误。
- `apps/web/src/features/ai/WorkspaceAiPanel.tsx:405-413`：调用 `onAdopt` 后立即切到下一句，没有等待采用结果。
- `apps/web/src/routes/WorkspacePage.tsx:413-437`：父组件的 `adoptAi()` 是异步函数，只把失败写入顶部保存状态；AI 面板拿不到成功或失败结果。
- `apps/web/src/routes/WorkspacePage.tsx:734-741`：传给 AI 面板的 `onAdopt` 被包装为 `void adoptAi(request)`。

**用户影响**

采用失败时，三稿区域仍显示“已采用 · 稳妥稿”，当前句目标已经跳到下一句，用户可能继续采用后续文本，最后才发现前一句没有写入。失败信息出现在远离操作位置的保存状态，没有逐句恢复动作。

**修复验收**

- `onAdopt` 返回可等待结果；只有项目提交成功后才标记“已采用”。
- 失败时不移动目标句，在对应候选行显示具体原因并保留“重试采用”。
- 成功后显示可撤销提示，并把焦点移到下一条实际可编辑的未采用句。
- 增加锁定冲突导致采用失败、网络/存储失败、成功采用等测试。

### P1-08 整稿来源核对异步且静默失败，用户可在核对完成前导入

**证据**

- `apps/web/src/features/brief/HomeComposer.tsx:180-186`：识别到正文后异步启动本地古句查询，不阻塞确认。
- `apps/web/src/features/brief/HomeComposer.tsx:289-309`：HTTP 非成功和网络异常都返回空匹配，没有错误状态或重试入口。
- `apps/web/src/features/brief/HomeComposer.tsx:324-335`：只有查询返回后才写入 `exactImportSources`。
- `apps/web/src/features/brief/HomeComposer.tsx:429-455`：建稿时按当时的 `exactImportSources` 标记来源；之后才进行第二次保存。
- `apps/web/src/features/brief/HomeComposer.tsx:664-680`：确认按钮的禁用条件不包含来源查询状态。
- `apps/web/src/features/brief/HomeComposer.tsx:139-145`：离开确认页会立即中止尚未完成的查询。

**用户影响**

网络慢时，用户可先进入工作台；请求随后被页面卸载取消，已导入的已知古诗没有来源。查询失败与“成功但没有相似句”显示相同结果。用户可能把古诗作为用户原创继续编辑和导出。

**修复验收**

- 明确区分“来源核对中”“核对成功”“核对失败”。
- 建稿动作等待核对结果，或要求用户明确确认“未核对即导入”；失败提供重试。
- 正文与来源在同一原子保存中提交，取消导航时不得留下半保存项目。
- 延迟响应、5xx、断网、立即点击确认四种测试都必须保持来源状态真实。

### P1-09 创建项目前的整个创作会话只存在内存中

**证据**

- `apps/web/src/features/brief/HomeComposer.tsx:85-115`：原始输入、简报、创作上下文、问题回答、方向、导入计划和 AI 状态全部是组件内 `useState`。
- `apps/web/src/features/brief/HomeComposer.tsx:63-80`：页面唯一持久化的是熟练度 `zhuoju.skillLevel`。
- `apps/web/src/features/brief/HomeComposer.tsx:415-421`：首次项目持久化发生在用户点击创建时。
- `apps/web/src/app/AppShell.tsx:3-8`、`20-30`：确认简报阶段仍保留首页、草稿、资料库、设置导航，没有离开保护。
- `docs/superpowers/specs/2026-11-21-growing-creation-context-design.md:439`：验收要求“输入一个词即可保存创作会话”。

**用户影响**

用户输入种子、回答问题和选择骨架后，只要刷新、误点导航或去设置页配置 AI，整段会话即消失。返回后只能重新整理，且原有答案和选择无法恢复。

**修复验收**

- 原始输入非空后立即保存本地创作会话。
- 刷新、切换导航和浏览器重开后恢复当前阶段、用户回答、方向、骨架和导入选项。
- 恢复时显示“上次编辑时间”，并允许删除该会话。
- 覆盖种子、AI 等待中、回答后、方向选择后、骨架生成后五个刷新场景。

### P1-10 正文与所选诗体不兼容时，系统会创建空稿且不提示正文被丢弃

**证据**

- `apps/web/src/features/brief/HomeComposer.tsx:371-388`：只有 `canCarryStarterLines` 为真时才允许正文随项目进入。
- `apps/web/src/features/brief/HomeComposer.tsx:423-457`：真正回填诗句只发生在 `form && canCarryStarterLines` 分支。
- `apps/web/src/features/brief/HomeComposer.tsx:595-631`：导入预览没有按当前已选诗体显示兼容或不兼容。
- `apps/web/src/features/brief/HomeComposer.tsx:664-679`：主按钮只阻止“有正文但无诗体”，没有阻止“有正文但与诗体不兼容”。

**复现事实**

粘贴四句七言后改选“五言绝句”，主按钮仍可点击。创建结果是一个每句五字的空项目；四句七言仍在原始输入的备注里，但不再作为正文出现，也没有确认丢弃提示。

**用户影响**

用户会认为四句正文已经进入工作台，继续在新稿上写作，最后发现先前文本只是隐藏在备注中。对整稿用户，这是主链上的重大意外。

**修复验收**

- 选择诗体时即时计算并显示每句兼容性。
- 不兼容时阻止创建，或提供“改选建议诗体 / 以无诗体保留 / 明确丢弃正文”确认。
- 创建成功与否必须与预览一致，不能出现“预览显示 N 句、项目实际 0 句”。
- 增加四句七言选五绝、单句七言选五绝、混合句长选七绝的测试。

### P1-11 单句或零散半稿无法在不选诗体的情况下作为正文保存

**证据**

- `apps/web/src/features/brief/HomeComposer.tsx:626-630`：识别到正文但未选诗体时，只能“先选择诗体，或改为只保留简报”。
- `apps/web/src/features/brief/HomeComposer.tsx:666-669`：该状态下主按钮被禁用。
- `packages/poetry-core/src/forms.ts:114-118`：无诗体项目固定创建为 `lines: []`。
- `apps/web/src/routes/WorkspacePage.tsx:695-713`：无诗体工作台只显示“先选择诗体”的空态，没有建立自由句子的入口。
- `docs/superpowers/specs/2026-11-21-growing-creation-context-design.md:456`：验收要求部分诗句、空白句位和未定诗体都可保存。

**用户影响**

用户只写出一句“秋色满江天欲暮”时，必须提前决定五言或七言诗体，否则只能把这句降级成简报备注。首页“一句诗也可以开始”的承诺没有兑现。

**修复验收**

- 支持无诗体自由半稿，保存一至多句、混合字长和空白句位。
- 后续确定诗体时预览保留、丢弃和重排结果，由用户确认。
- 单句七言、单句五言、三句混合字长分别刷新后仍可恢复正文。

### P1-12 正文持续写作时，创作上下文只在阶段跳变时更新

**证据**

- `packages/poetry-core/src/creationStage.ts:13-36`：只有从种子进入半稿或从半稿进入全篇时才改变上下文；阶段相同的情况下直接返回原项目。
- `packages/poetry-core/src/creationStage.ts:35-46`：只有 `nextStage !== context.stage` 时才递增 `revision`、刷新 `updatedAt`。
- `apps/web/src/routes/WorkspacePage.tsx:288-309`：每次正文变化都会推进项目阶段，但第二次及后续同类编辑不会更新上下文版本。
- `apps/web/src/features/ai/WorkspaceAiPanel.tsx:155-190`：正文变化会取消旧请求并令结果过期，但这是结果层处理，不会重算问题、方向、骨架或“当前理解”。
- `apps/web/src/features/brief/CreationContextPanel.tsx:76-194`：上下文展示完全由持久化对象驱动，没有“正在同步最新草稿”或“理解已更新”的状态。

**用户影响**

诗从第一句写到第二句、第三句时，界面阶段可能一直显示“半稿”，但问题、方向、骨架、材料判断和上下文时间都停留在首次进入半稿的状态。用户无法判断侧栏内容是否仍适用于最新诗稿，也无法看到本轮修改是否改变了全局理解。

**修复验收**

- 任一正文变化立即使上下文事实版本失效，即使创作阶段名称不变也递增 `basisRevision`。
- 本地结构、锁定和资料判断立即更新；需要 AI 的理解按最新内容防抖重算，旧请求不得写回。
- 正常输入只显示稳定的上一版理解；超过约定等待时间显示“正在同步最新草稿”，成功时一次性替换。
- 连续输入十次只保留最后一个待分析版本，并有一个成功结果关联最终正文哈希。

## P2 问题

### P2-01 无诗体路径、直接开始路径无法自然生长出正式创作上下文

**证据**

- `apps/web/src/features/brief/HomeComposer.tsx:397-405`：只要项目没有诗体，就把上下文无条件设为 `stage: "intent"`，即使没有回答或选择方向。
- `apps/web/src/routes/WorkspacePage.tsx:343-365`：无诗体草稿后来选择诗体时只调用改体，不创建骨架或恢复方向交互。
- `apps/web/src/features/brief/HomeComposer.tsx:468-477`：“直接开始写”创建项目时完全不传 `creationContext`。
- `apps/web/src/routes/WorkspacePage.tsx:539-561`：缺少上下文的项目统一显示“旧项目没有正式创作上下文”。

**用户影响**

刚通过“直接开始写”创建的新稿会被称为“旧项目”。从种子进入无诗体草稿时可能尚未确认任何方向，却被显示为“已经确认的创作方向”；以后再选诗体也没有骨架生成入口。

**修复验收**

- 新稿总是创建空白种子上下文，文案显示“从第一句开始”，仅真正旧数据使用旧项目提示。
- 无回答、无选择时保留 `seed`，不得无条件升为 `intent`。
- 后续选择诗体时，根据已选方向生成骨架；未选方向时提供明确的选择入口。

### P2-02 建稿和整稿导入不是原子操作，第二次保存失败会留下空白孤稿

**证据**

- `apps/web/src/features/brief/HomeComposer.tsx:415-421`：先调用 `repository.createProject()` 持久化项目。
- `apps/web/src/lib/db/projectRepository.ts:70-75`：`createProject()` 内部已经执行一次 `saveProject()`。
- `apps/web/src/features/brief/HomeComposer.tsx:449-455`：再修改诗句和来源，执行第二次 `saveProject()`。
- `apps/web/src/features/brief/HomeComposer.tsx:459-462`：第二次失败只显示错误，不删除刚创建的空白项目，也不提供打开或重试入口。

**用户影响**

存储空间不足或事务异常时，页面提示创建失败，但草稿库可能已经出现一份空白稿。用户再次确认会创建重复项目，且无法判断哪一份包含导入正文。

**修复验收**

- 在内存中构造完整项目、正文和来源后只执行一次原子保存。
- 若底层 API 只能分步，则第二次失败时回滚第一步并验证草稿库无孤稿。
- 错误本地化并提供相同操作的幂等重试，不允许重复创建。

### P2-03 AI 简报等待中允许直接进入；失败后没有保留当前选择的 AI 重试

**证据**

- `apps/web/src/features/brief/HomeComposer.tsx:666-669`：主按钮禁用条件不包含 `briefAiLoading`。
- `apps/web/src/features/brief/HomeComposer.tsx:139-145`：导航离开时立即中止 AI 简报和参考资料请求。
- `apps/web/src/features/brief/HomeComposer.tsx:247-256`：失败只显示本地降级通知，没有重试动作。
- `apps/web/src/features/brief/HomeComposer.tsx:683-699`：要重新整理只能“返回修改”，该动作清空当前上下文、问题和方向。

**用户影响**

网络稍慢时，用户可能在 AI 方向和问题返回前进入工作台，之后请求被取消。若简报失败，用户无法仅在当前状态重试，只能重来并再次回答和选择。

**修复验收**

- 等待中提供明确的“继续等待 AI / 仅用本地理解进入”。
- 本地进入后保留“稍后重新理解”或“重试 AI”入口。
- 重试保留用户已编辑字段、答案和方向选择，并清楚显示哪些字段没有被覆盖。
- 覆盖 AI 成功、超时、失败、用户提前进入四种测试。

### P2-04 工作台导出只有 PNG，文本和 JSON 被移到设置页

**证据**

- `apps/web/src/features/export/ExportDialog.tsx:18-31`、`34-76`：工作台导出对话框只提供 PNG 生成与下载。
- `apps/web/src/routes/WorkspacePage.tsx:763-765`：工作台只挂载 `ExportDialog`。
- `apps/web/src/features/settings/BackupPanel.tsx:89-122`：TXT 和 JSON 导出仅存在于设置页的每份草稿列表。
- `README.md:16` 与 `docs/product-plan.md:762-786` 将文本、JSON、PNG 声明为完整导出能力。

**用户影响**

用户在写作结束后的同一位置只能带走图片。若要保留可继续编辑的 JSON、锁定、来源和快照，必须离开工作台、进入设置、逐份查找。这削弱了离线本地作品的可迁移性。

**修复验收**

- 工作台提供统一导出入口，展示 TXT、完整 JSON、PNG 三种格式及各自保留内容。
- 导出前显示当前保存状态；保存失败时提示可导出的最近已保存版本。
- 测试三种格式都从工作台直接产生下载。

### P2-05 AI 可写入“受众”字段，但界面没有查看或修改入口

**证据**

- `apps/web/src/features/brief/HomeComposer.tsx:210-221`：AI 返回的 `audience` 写入简报。
- `packages/poetry-core/src/types.ts:36-46`：`audience` 是正式简报字段。
- `apps/web/src/features/brief/BriefEditor.tsx:55-107`：编辑区只呈现主题、场景、情绪、节令、必含词、禁用词和备注。
- `apps/web/src/routes/WorkspacePage.tsx:605-610` 复用该编辑器，因此工作台也无法修正受众。

**用户影响**

AI 对“写给谁、用于什么场合”的判断留在数据中，但用户看不到也无法纠正。后续语气、称谓或鉴赏标准可能受一个不可见字段影响。

**修复验收**

- 增加受众/场合编辑字段及清空动作。
- 该字段标明来源为本地、AI 或用户确认。
- 修改进入统一上下文版本，并传给后续 AI 请求。

### P2-06 工作台读取失败和草稿不存在没有恢复动作

**证据**

- `apps/web/src/routes/WorkspacePage.tsx:198-224`：读取失败只设置 `missing` 或 `error` 状态。
- `apps/web/src/routes/WorkspacePage.tsx:584-588`：`missing` 和 `error` 只渲染提示文字，没有“重试读取”“返回草稿库”“导入备份”或“恢复最近项目”。
- `apps/web/src/features/brief/HomeComposer.tsx:755-758`：最近草稿读取失败也没有重试按钮。

**用户影响**

一次瞬时数据库错误后，用户面对“请稍后重试”但没有重试动作，只能自行刷新或猜下一步。草稿缺失时也无法从提示直接进入备份恢复。

**修复验收**

- 读取失败提供原地重试，并保留当前 URL。
- 草稿不存在提供“返回草稿库”“导入 JSON 备份”入口。
- 错误区分临时读写失败、数据库升级失败和确属不存在。

### P2-07 导入时识别出的标题没有用于项目创建

**证据**

- `apps/web/src/features/brief/draftParser.ts:88-112`、`169-175`：解析器识别并返回 `importPlan.title`。
- `apps/web/src/features/brief/HomeComposer.tsx:415-417`：项目标题只使用 `brief.theme`，没有使用 `importPlan.title`。

**用户影响**

用户粘贴“标题 + 整首正文”时，系统已经识别标题，项目仍可能被命名为 AI 概括的主题。若 AI 返回时间不同，最终标题还会变化，用户无法确认导入后的作品名称。

**修复验收**

- 导入预览展示识别标题并允许修改。
- 建稿优先使用用户确认的导入标题；AI 主题只保存在简报主题字段。
- 同一输入在 AI 慢返回、快返回和失败三种情况下生成相同标题。

## 已确认可用的局部闭环

- 项目建立后，`creationContext` 会随项目进入 IndexedDB，工作台可恢复已保存阶段和方向，见 `apps/web/src/routes/WorkspacePage.tsx:198-218`。
- AI 请求已经携带种子、已回答问题、选中方向、骨架和固定材料，见 `apps/web/src/features/ai/creationContextSnapshot.ts:36-93`。
- 相似句结果绑定到目标句 ID、句号和文本；来源标记前会验证原句没有变化，见 `apps/web/src/routes/WorkspacePage.tsx:440-505`。
- AI 采用后可以进入统一撤销/重做和快照历史，见 `apps/web/src/routes/WorkspacePage.tsx:146-165`、`413-437`。
- AI 请求失败、取消或正文变化时，现有实现不会自动修改诗稿，并保留了基本错误或取消提示。

## 审计限制

- 本报告基于当前工作树源码和现有测试断言，未启动会写入 E2E 报告的测试运行。
- 当前工作树包含大量未提交改动；此处行号对应当前文件状态，不对应 `HEAD`。
- 本报告只证明所列源码路径和状态转换，不把现有单元测试通过视为完整用户旅程已通过。
