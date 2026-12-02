# 创作上下文演进与递进提问设计

日期：2026-11-22

状态：方向确认，P0 规格阻塞已补齐，等待规格审阅

## 目标

让创作上下文在“生成创作简报”和“进入工作台写诗”两个阶段都成为可持续演进的 AI 协作对象，而不是只在开篇生成一次的静态数据。

用户需要能够：

1. 随时补充对诗意、结构、意象或表达方式的新理解。
2. 在提交理解前选择本轮要更新的内容，可单选、多选或仅保存。
3. 随时更新创作方向路线，而不打断当前已选方向和写作骨架。
4. 根据内容复杂度生成足够多的首轮问题。
5. 写作过程中持续生成更深的问题，且不设总量上限、不强制去重。
6. 保留理解演进历史，让 AI 能看到用户后来如何修正早期想法。
7. 通过客户端保存和请求幂等避免重复追加问题或重复应用路线。
8. 在完整保留本地历史的同时，为每次 AI 请求设置明确的上下文预算。

## 非目标

- AI 不自动改诗、自动选方向或自动覆盖用户已确认内容。
- 不把补充理解直接覆盖进简报表单字段。
- 不限制整个项目生命周期内的提问总量。
- 不强制过滤问题中的语义重复。
- 不限制本地保存的问题与理解数量，但允许对发送给 AI 的提示视图做窗口裁剪。
- 不重构与上下文演进无关的编辑、格律、资料库或导出流程。

## 现有问题

- `/v1/brief` 的响应 Schema 将问题数量硬限制为 2 条。
- `applyBriefRoutes` 只接收前 2 条问题。
- 已有问题后再次推演通常保留旧问题，无法持续追问。
- `refreshCreationContext` 重新推演时会清理当前选择和骨架，写作过程容易被中断。
- `CreationContext` 没有持久化的补充理解记录。
- 侧栏只能显示当前种子、问题、路线和骨架，没有通用的上下文演进入口。

## 核心概念

### 补充理解

用户主动提交的一段自然语言，用于补充或修正当前创作理解。它不替代原始种子或简报表单，而是按时间累积。

### 更新目标

一次补充理解提交时，用户选择希望 AI 更新的结果：

- `directions`：创作方向路线
- `questions`：递进问题
- `skeleton`：写作骨架

可以单选、多选或一个都不选。

### 仅保存理解

未选择任何更新目标时，只持久化补充理解，不调用 AI。

### 递进提问

首轮问题根据内容复杂度生成 2–5 条。后续每次“继续追问”生成 1–3 条更深问题。问题只追加，不覆盖旧问题，不设置总量上限，允许语义重复。

## 用户体验

### 共用面板

“确认创作简报”页和工作台侧栏复用同一个 `CreationContextPanel`，因此能力保持一致。

### 顶部入口

上下文顶部增加“补充理解并更新”按钮。点击后打开对话框：

- 多行理解输入框
- “方向路线”复选框
- “递进问题”复选框
- “写作骨架”复选框；未选择创作方向时禁用，并显示“请先选择创作方向”
- 提交按钮

未选择目标时，提交按钮显示“仅保存理解”。

提交后：

- 立即把理解记录加入上下文历史。
- 如果选择了更新目标，调用一次上下文演进 AI。
- AI 返回前不修改现有路线、问题或骨架。
- AI 失败时理解记录仍然保留，显示可重试错误。
- 对话框勾选“递进问题”时固定使用 `questionMode=deepen`，界面不提供模式切换。

### 分区快捷操作

- 问题区域：增加“继续追问”，不需要重新输入文字，直接追加更深问题。
- 方向区域：增加“AI 更新路线”，不要求补充文字，直接生成新一轮路线。
- 骨架区域：增加“重新生成骨架”，基于当前已选路线、当前正文和最新理解生成；未选路线时禁用。

### 理解记录

侧栏增加可折叠的“补充理解记录”，按时间倒序展示，最新记录在上：

- 用户原文
- 创建时间
- 本轮勾选的更新目标
- 本轮应用状态：仅保存、等待中、已应用、失败或已取消

理解记录不直接编辑；需要修正时追加一条新记录。

### 加载与错误

- 每个 AI 操作显示对应等待状态。
- 上下文演进采用全局互斥：请求进行时禁用“补充理解并更新”“继续追问”“AI 更新路线”“重新生成骨架”。
- 不允许新请求通过取消旧请求来抢占；需要等待、主动取消或关闭对话框。
- 对话框中取消或关闭进行中的请求前，显示“将取消本轮上下文更新”的确认。
- 取消后不应用部分结果，理解记录状态转为 `cancelled`。
- 失败只显示错误，不清空已有上下文，不修改正文。

## 数据模型

公共类型：

```ts
type ContextUpdateTarget = "directions" | "questions" | "skeleton";
type ContextUpdateStatus =
  | "saved"
  | "pending"
  | "applied"
  | "failed"
  | "cancelled";
```

### CreationInterpretation

```ts
interface CreationInterpretation {
  id: string;
  text: string;
  createdAt: string;
  updateTargets: ContextUpdateTarget[];
  requestId?: string;
  status: ContextUpdateStatus;
  appliedTargets: ContextUpdateTarget[];
  error?: string;
}
```

规则：

- `updateTargets` 为空时，记录创建后直接为 `saved`。
- 发起 AI 请求时状态为 `pending`。
- 只有整批结果应用成功后才变为 `applied`，并把 `appliedTargets` 设为本次请求目标。
- 失败和取消分别记录 `failed`、`cancelled`，不写入部分结果。
- 同一记录重试时复用原 `requestId`；新增理解时创建新的理解 ID 和请求 ID。

### CreationContext

增加向后兼容字段：

```ts
interface CreationContext {
  interpretations?: CreationInterpretation[];
}
```

旧项目缺失该字段时按空数组处理，不迁移旧草稿。

### CreationQuestion

扩展类型：

```ts
interface CreationQuestion {
  id: string;
  prompt: string;
  options: string[];
  whyItMatters: string;
  answer?: string;
  status: "pending" | "answered";
  origin: "local" | "ai" | "user";
  basisRevision: number;
  round?: number;
}
```

轮次分配：

- `/v1/brief` 返回的首轮问题统一写入 `round=1`。
- 每次追加问题取 `max(existing.round ?? 1) + 1`。
- 旧问题没有该字段时正常显示，下一次追加仍从一个稳定轮次计算。

### ContextQuestionSnapshot

```ts
interface ContextQuestionSnapshot {
  id: string;
  prompt: string;
  options: string[];
  whyItMatters: string;
  answer: string | null;
  status: "pending" | "answered";
  round: number | null;
  origin: "local" | "ai" | "user";
  basisRevision: number;
}
```

请求必须包含问题的回答文本和状态，才能生成基于既有回答的深入问题。

## 持久化

本项目是本地优先应用，不为理解记录新增服务端持久化接口。

### 工作台阶段

1. 用户提交理解后，立即把 `CreationInterpretation` 写入 `PoemProject.creationContext.interpretations`。
2. 通过现有项目仓库保存路径写入 IndexedDB。
3. 仅在本地保存成功后才把 UI 状态标为已保存。
4. AI 结果应用后，再以一次项目保存写入路线、问题、骨架和理解状态。

### 简报确认阶段

1. 项目尚未创建时，理解记录随现有 creation session 保存。
2. 创建正式草稿时，把完整 `creationContext` 写入项目。
3. 页面刷新后从 creation session 恢复。

### 旧后端

- `/v1/context/evolve` 返回 404、405 或明确的“不支持上下文演进”错误码时，只影响 AI 更新。
- 理解记录仍通过本地上下文保存，刷新后保留。
- 其他网络或 Schema 错误按普通失败处理，不退化为“旧后端不支持”。

## 合并规则

### 路线

- AI 每次返回 `safe / novel / contrarian` 各一条。
- 已完成状态管理在前端进行，不由 AI 返回 `selected` 或 `rejected`。
- 前端使用 `requestId + route.kind` 生成确定性路线 ID；同一请求重试不会创建重复路线。
- 当前已选路线始终保留。
- 用户已拒绝路线始终保留其拒绝状态。
- 新一批路线替换旧的未选、未拒绝建议。
- 新路线与已选或已拒绝路线存在完全相同的标准化标题和结构时，视为重复并不应用该条候选。
- 新路线只成为候选；用户主动选择新路线后才重算骨架。
- 已拒绝路线在界面中折叠显示，不删除本地记录。

### 问题

- 新问题使用新的 ID 追加到已有问题末尾。
- 不删除、不改写已回答问题。
- 不按文本或语义去重。
- 不设置项目生命周期内的总量上限。
- 每条问题保留 `round`、来源、基准修订号、回答状态。
- 新问题 ID 使用 `requestId + batchIndex` 生成；同一请求重试不会重复追加。

### 骨架

- 只有用户主动选择新路线或点击“重新生成骨架”时才更新。
- 重新生成使用当前已选路线、当前诗体、当前正文和最新理解。
- 路线的普通更新不会自动清空已有骨架。
- 用户选择新路线时，使用现有确定性骨架生成逻辑立即重算，不额外调用 AI；因此不会产生“自动重算失败后是否保留”的分支。
- AI 重新生成骨架失败时，整批不应用，旧骨架保持不变。

## API

新增：

```text
POST /v1/context/evolve
```

### 请求

```ts
interface ContextEvolutionRequest {
  requestId: string;
  projectId: string | null;
  contextRevision: number;
  linesVersion: string;
  targets: ContextUpdateTarget[];
  note?: string;
  questionMode?: "deepen";
  seed: string;
  brief: BriefSnapshot;
  form: FormId | null;
  rhymeBook: RhymeBookId | null;
  lines: string[];
  questionPromptView: ContextQuestionSnapshot[];
  omittedQuestionCount: number;
  directions: ContextDirectionSnapshot[];
  selectedDirectionId: string | null;
  skeleton: ContextSkeletonSnapshot[];
  interpretationPromptView: CreationInterpretation[];
  omittedInterpretationCount: number;
}
```

当没有重新输入文字但点击“继续追问”或“AI 更新路线”时，`note` 可以省略。

`questionMode` 只在 `targets` 包含 `questions` 时必填；不更新问题时省略。

`projectId` 在简报确认阶段为 `null`，进入工作台后为正式项目 ID。

`linesVersion` 是当前诗句内容的稳定指纹，不能只依赖可能为 `0` 的 `bodyRevision`。

选择 `skeleton` 时必须提供非空 `selectedDirectionId`；否则前端禁用提交，后端返回 422。

### 首轮问题来源

首轮问题由现有 `/v1/brief` 返回并完成闭环：

- `BriefResponse.questions` 数量上限从 2 调整为 5。
- `applyBriefRoutes` 保存全部返回问题，不再只取前 2 条。
- 首轮问题统一写入 `round=1`。
- `/v1/context/evolve` 只负责后续 `questionMode=deepen`，不承担首轮初始化。

新后端向旧客户端返回超过 2 条问题时，旧客户端仍只使用前 2 条，因此保持向后兼容。

### 响应

```ts
interface ContextEvolutionResponse {
  requestId: string;
  revision: number;
  appliedTargets: ContextUpdateTarget[];
  directions?: RouteSuggestion[];
  questions?: BriefQuestionSuggestion[];
  skeleton?: ContextSkeletonSuggestion[];
}
```

响应只能包含本次请求的目标：

- 请求包含 `directions` 时必须返回恰好 3 条有效路线。
- 请求包含 `questions` 时：
  - `questionMode=deepen` 返回 1–3 条。
- 请求包含 `skeleton` 时返回当前诗体所需的完整骨架。
- `requestId` 必须与请求一致。
- `appliedTargets` 必须与请求的 `targets` 完全一致。
- `revision` 是结果应用后的目标上下文修订号。

### 原子性

多目标请求采用全有或全无：

- 任一被请求结果缺失或不符合 Schema，整批不应用。
- 原有上下文保持原样。
- 用户补充理解仍保留在记录中，可重试。

### 过期响应

请求携带 `requestId`、`contextRevision`、`linesVersion`，响应回传 `requestId`、`revision` 和 `appliedTargets`。请求开始时同时记录客户端请求签名。响应返回时：

- `requestId` 不一致时丢弃。
- 当前上下文修订号不等于请求时的 `contextRevision` 时丢弃。
- 当前正文内容指纹不等于请求时的 `linesVersion` 时丢弃。
- 全局互斥保证不会存在第二个并发的上下文演进请求。
- 被丢弃的请求不应用任何结果；关联理解记录转为 `failed`，错误说明为“上下文已变化，请重试”。

## AI 行为

### 首轮问题

- 单一意象、单一关系：生成约 2 条关键问题。
- 多个意象、复杂情绪或明确写作目标：生成 4–5 条能分别澄清不同维度的问题。
- 不为了达到数量而制造无关问题。

### 后续追问

- 必须基于已有问题、已回答内容、当前正文和补充理解继续深入。
- 允许重问早期主题，因为写作后可能改变原判断。
- 新问题应比上一轮更具体，避免只是换一种说法。

### 上下文提示预算

本地完整保存所有理解和问题，但发送给 AI 时使用确定性的提示视图：

- 理解记录：按时间取最新 8 条，总文本最多 6,000 字符。
- 问题：未回答问题优先，已回答问题随后，均从最新记录向前填充；总文本最多 6,000 字符，最多 12 条。
- 超出窗口时附带 `omittedInterpretationCount` 或 `omittedQuestionCount`。
- 裁剪只影响本次提示，不删除本地记录，也不改变用户在界面中看到的历史。
- 同一套提示视图函数供上下文演进、局部候选、三份初稿和整体鉴赏复用。

### 上下文传播

`interpretationPromptView` 必须进入：

- 上下文演进请求
- 局部候选
- 三份初稿
- 整体鉴赏

候选和初稿提示需明确：较新的补充理解可以修正早期理解，但不得静默抹掉仍未明确撤回的原始要求。

## 兼容性

- `interpretations` 为可选字段。
- 后端 `CreationContextSnapshot` 增加可选 `interpretations`，旧客户端不发送时保持兼容。
- 前端遇到不支持新端点的旧后端时显示“当前后台版本尚未支持上下文演进”，本地理解记录仍可保存。
- 旧问题没有 `round` 时正常显示。

## 可访问性

- 对话框使用 `role="dialog"`、标题关联、焦点陷阱和 Esc 关闭。
- 打开后焦点进入理解输入框。
- 关闭后焦点返回触发按钮。
- 复选框组使用 `fieldset` 与 `legend`。
- 加载和成功使用 `role="status"`（polite）；失败使用 `role="alert"`。
- 状态文本只在状态实际变化时更新，避免重复播报。
- 请求中进行关闭或取消时，先说明将取消本轮更新。

## 测试

### 数据模型

- 追加理解不覆盖旧记录。
- 仅保存理解不调用 AI。
- 仅保存理解的记录能从 creation session 和 IndexedDB 恢复。
- 同一 `requestId` 重试不会重复追加问题或路线。
- 记录状态按 `saved / pending / applied / failed / cancelled` 正确迁移。
- 问题追加时允许重复文本并生成不同 ID。
- 路线更新保留已选和已拒绝路线。
- 已拒绝路线与新候选完全重复时不再次进入候选。
- 普通路线更新不重置骨架。
- 选择新路线后才重算骨架。
- 提示窗口会保留完整本地历史，但按时间、条数和字符预算裁剪发送视图。

### UI

- 简报确认页和侧栏都能打开同一对话框。
- 单选、多选和零选提交正确。
- “继续追问”不使用输入框即可追加问题。
- “AI 更新路线”不中断当前已选方向。
- 加载、失败、取消与重试状态正确。
- 未选择路线时“写作骨架”复选框禁用。
- 上下文演进请求期间所有演进按钮全局禁用。
- 对话框键盘与焦点行为正确。
- `status` 和失败提示不会误导为“已应用”。

### API

- `/v1/brief` 首轮 2–5 条问题的 Schema 验证。
- `questionMode=deepen` 追加 1–3 条问题的 Schema 验证。
- 多目标响应缺失任一目标时整批拒绝。
- 请求目标之外的结果不应用。
- 重复问题通过验证。
- 请求和响应中的 `requestId / revision / appliedTargets` 一致。
- 未选择路线却请求骨架时返回 422。

### 集成

- 上下文补充理解进入候选、初稿和鉴赏请求。
- 写作中更新路线后面板仍保留当前选择。
- 页面刷新后理解记录、问题轮次和路线状态恢复。
- 上下文或正文在请求期间变化时，旧响应不应用。
- 旧后端返回 404/405 时理解记录仍可本地保存并恢复。

## 验收标准

1. 用户能在简报确认页和工作台侧栏提交补充理解。
2. 用户能单选、多选或不选更新目标。
3. 补充理解按时间保留，刷新后不丢失。
4. 复杂主题经 `/v1/brief` 首轮可获得超过 2 条问题。
5. 用户可反复“继续追问”，问题持续追加且无总量上限。
6. 更新路线不会自动取消当前路线或清空骨架。
7. 多目标 AI 失败不会部分修改上下文。
8. 候选、初稿和鉴赏都能读取最新补充理解。
9. 现有项目和旧草稿不需要迁移即可继续使用。
