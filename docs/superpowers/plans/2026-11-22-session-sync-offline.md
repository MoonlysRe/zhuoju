# 琢句 0.2 收尾：会话恢复、上下文同步与离线可靠性

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` to execute this plan task-by-task. Each task is independently testable and must preserve the existing dirty worktree. Do not commit, reset, clean, push, or write credentials to disk.

**Goal:** 修复用户刷新或误导航后丢失创作过程、正文变化后全局理解依据不透明，以及首次安装后立即断网或暂存数据包刷新后无法继续操作的问题，使这些路径在真实 Microsoft Edge 中可完成并留下证据。

**Architecture:** 创建前状态通过版本化、可失效的本地会话快照恢复；工作台把“正文版本”和“全局分析依据版本”分开持久化，结构变化立即生效，模型分析只在用户点击时刷新；Service Worker 在安装阶段预缓存构建资产，数据包服务在写入完成标记后才把版本视为可启用，并能在设置页刷新后重新发现暂存版本。

**Tech Stack:** React 19、TypeScript、IndexedDB/Dexie、CacheStorage、Service Worker、Vite、Vitest、Playwright、Microsoft Edge、FastAPI。

---

## Global Constraints

- 版本保持 `0.2.0`，用户可见页脚保持“版本 0.2”。
- 不提交、不合并、不推送；保留全部既有未提交修改。
- API Key 只允许进入本机设置页和后台进程内存，不得写入文件、日志、报告、测试夹具或截图。
- AI 永不自动写入正文；恢复会话时不得伪造一次尚未完成的模型请求为成功。
- 创建前会话恢复必须有版本键、结构校验和损坏降级，不能因旧缓存阻止用户重新开始。
- 正文结构判断自动更新；三份初稿和整体鉴赏只在用户点击时调用模型。
- 旧异步结果不得写回较新正文。UI 必须说明当前全局理解基于哪个正文版本。
- 第一次在线打开并完成 Service Worker 安装后，不要求额外在线刷新即可断网重载。
- 暂存数据包只有在全部文件校验、内容结构校验和完成标记写入后才可启用。
- 数据包升级不自动切换当前版本。
- 每项行为先写失败测试，再实现；完成后至少运行定向测试、类型检查与真实 Edge 用户路径。

---

## Task 1：创建前会话恢复

**Files:**

- Create: `apps/web/src/features/brief/creationSession.ts`
- Create: `apps/web/src/features/brief/creationSession.test.ts`
- Modify: `apps/web/src/features/brief/HomeComposer.tsx`
- Modify: `apps/web/src/features/brief/briefFlow.test.tsx`

### 用户结果

- 输入种子后刷新首页，原始输入仍在。
- 已进入简报确认页后刷新，种子、问题回答、路线、简报字段、诗体建议、导入选择和参考材料仍在。
- AI 生成中刷新不会丢失本地可用内容；恢复后明确提示“上次 AI 补充未完成”，不显示虚假成功，也不自动再次计费。
- 从创建页误点导航后返回首页可以继续。
- 成功创建项目后清除创建会话，避免下次登录又弹出旧简报。
- 用户点“返回修改”时保留原始输入，但清除已完成简报确认状态。
- 存储损坏、版本不符或浏览器禁用存储时退回正常首页，并保留可编辑输入。

### 实现要求

1. 定义 `CreationSessionV1`，至少包含：
   - `schemaVersion: 1`
   - `savedAt`
   - `rawInput`
   - `brief | null`
   - `creationContext | null`
   - `form`
   - `skillLevel`
   - `suggestion`
   - `importPlan` 所需的可序列化字段
   - `includeDraftLines`
   - `exactImportSources`
   - `aiState: "idle" | "loading" | "settled" | "failed"`
   - `aiNotice`
2. 使用固定 key，例如 `zhuoju.creationSession.v1`。
3. 输入非空时同步写入原始输入；进入确认页后写入完整快照。
4. 读取时进行结构校验；损坏数据删除并降级。
5. 恢复 `aiState === "loading"` 时显示中断说明，并把当前 UI 状态改为可继续的 `failed`，不自动发请求。
6. 成功创建项目或直接开始草稿后清除会话。
7. 组件卸载时取消请求，但不能在导航到工作台前清空已完成的创建意图。

### TDD 顺序

1. 写 `creationSession.test.ts`：
   - round-trip 完整快照。
   - 拒绝损坏 JSON。
   - 拒绝 schema 版本不符。
   - 容忍 storage 抛错。
2. 运行测试并确认因模块缺失失败。
3. 实现最小存储模块。
4. 在 `briefFlow.test.tsx` 增加：
   - 输入后卸载/重新渲染，输入恢复。
   - 进入简报、回答、选择方向、修改简报后重新渲染，全部恢复。
   - AI 请求 pending 时重新渲染，显示“上次 AI 补充未完成”，且 fetch 未自动调用第二次。
   - 成功创建后重新渲染首页，不再自动进入旧简报。
5. 运行定向测试：

```powershell
pnpm --filter @zhuoju/web test -- --run src/features/brief/creationSession.test.ts src/features/brief/briefFlow.test.tsx
```

### Edge 验收

- 输入长白话种子，刷新首页。
- 进入简报，回答一个方向并选择路线，刷新确认页。
- 从 pending AI 状态刷新，检查中断提示。
- 进入工作台并返回首页，确认旧确认页不再出现。

---

## Task 2：正文版本与全局分析同步

**Files:**

- Modify: `packages/poetry-core/src/types.ts`
- Modify: `packages/poetry-core/src/schema.ts`
- Modify: relevant default fixture builders under `packages/poetry-core/tests` and `apps/web/src`
- Create: `apps/web/src/features/editor/contextSync.ts`
- Create: `apps/web/src/features/editor/contextSync.test.ts`
- Modify: `apps/web/src/routes/WorkspacePage.tsx`
- Modify: `apps/web/src/features/brief/CreationContextPanel.tsx`
- Modify: `apps/web/src/features/brief/CreationContextPanel.test.tsx`
- Modify: `apps/web/src/features/ai/WorkspaceAiPanel.tsx`
- Modify: `apps/web/src/features/ai/WorkspaceAiPanel.test.tsx`
- Modify: `apps/web/src/routes/WorkspacePage.test.tsx`

### 用户结果

- 每次正文内容变化后，阶段、空白句、半稿/全篇判断立即更新。
- 上下文面板明确显示“正文第 N 版”和“全局理解：已同步 / 需要同步”。
- AI 不在输入时自动调用。用户点击“三份初稿”或“整体鉴赏”后，成功结果才把理解基准更新到当前正文版本。
- 生成期间用户继续改字，旧响应被忽略，不把旧分析标成新正文已同步。
- 多次小修改只更新版本和状态，不频繁生成历史分析快照。

### 数据结构

在 `CreationContext` 增加可选字段：

```ts
bodyRevision?: number;
globalAnalysis?: {
  basisBodyRevision: number;
  syncedAt: string;
  kinds: Array<"drafts" | "critique">;
};
```

旧项目没有字段时按 `bodyRevision: 0`、`analysis: null` 兼容，不批量迁移或生成历史记录。

### 触发规则

1. `updateLines`、AI 采用、改体、改韵、撤销/重做等改变正文的操作递增 `bodyRevision`。
2. 纯锁定变化不递增正文版本，但现有 AI 结果仍按内容签名失效。
3. 全局分析请求开始时捕获当前 `bodyRevision` 与正文签名。
4. 请求完成时若最新签名不同，丢弃结果并提示正文已变化。
5. 成功刷新“三份初稿”或“整体鉴赏”后，通过回调合并 `globalAnalysis`，再保存项目。
6. 没有正文变化时不重复写项目。

### TDD 顺序

1. 写 `contextSync.test.ts`：
   - 首次正文变化设置 `bodyRevision = 1`。
   - 相同正文再次处理不递增。
   - 旧分析在有新正文后状态为 `stale`。
   - 同步当前版本后状态为 `current`。
2. 运行测试并确认模块缺失失败。
3. 实现纯函数与 schema 兼容。
4. 在 `WorkspacePage.test.tsx` 增加：
   - 修改正文后上下文显示“需要同步”。
   - 点击整体鉴赏成功回调后显示“已同步”。
   - 请求期间修改正文不会标记同步。
5. 在 `WorkspaceAiPanel.test.tsx` 增加：
   - 请求成功触发 `onGlobalAnalysisSynced(kind)`。
   - 请求期间正文签名变化时丢弃响应。
6. 运行定向测试：

```powershell
pnpm --filter @zhuoju/poetry-core test -- --run tests/creation-context.test.ts
pnpm --filter @zhuoju/web test -- --run src/features/editor/contextSync.test.ts src/features/brief/CreationContextPanel.test.tsx src/features/ai/WorkspaceAiPanel.test.tsx src/routes/WorkspacePage.test.tsx
```

### Edge 验收

- 打开草稿，修改一句，确认版本增加并提示需要同步。
- 点击整体鉴赏，成功后确认“已同步”。
- 再次发起整体鉴赏，等待中修改另一句，确认旧响应不把新正文标为已同步。

---

## Task 3：离线首访与暂存数据包恢复

**Files:**

- Modify: `apps/web/vite.config.ts`
- Modify: `apps/web/public/sw.js`
- Modify: `apps/web/src/lib/data/dataPackService.ts`
- Modify: `apps/web/src/lib/data/dataPackService.test.ts`
- Modify: `apps/web/src/features/settings/DataUpdatePanel.tsx`
- Create: `apps/web/src/features/settings/DataUpdatePanel.test.tsx`
- Modify: `apps/web/tests/e2e/offline.spec.ts`
- Modify: `apps/web/src/lib/data/materialPack.ts`
- Modify: `apps/web/src/lib/data/materialPack.test.ts`

### 用户结果

- 第一次在线打开应用并完成安装后，无需额外在线刷新即可断网重载主页、工作台、资料库和设置页。
- 构建后的 JS、CSS、HTML 和 search worker 全部被预缓存；48MB 数据包仍保持手动下载，不进入站点 shell 缓存。
- 数据包内容结构损坏时即使 SHA-256 正确也拒绝写入。
- 下载中断不会留下可启用的半包。
- 已下载但未启用的数据包，在设置页刷新后仍显示版本和“启用”按钮。
- 设置页不会为恢复暂存状态自动联网检查更新。

### 实现要求

1. 在 Vite 生产构建结束时生成 `dist/sw-precache.json`：
   - 包含 `/`、manifest、图标和全部 `assets/*`。
   - 排除 `data-packs/`、source map 和 `sw-precache.json` 自身之外的非应用资产。
2. Service Worker 安装时读取 precache manifest 并 `cache.addAll`；失败时回退抓取 `/` 并解析入口资源，不能把安装标记为成功却没有 shell。
3. 数据包写入使用临时/未完成状态，最后写完成标记；`hasVersion` 只把有完成标记的版本视为可启用。
4. `downloadUpdate` 在写缓存前验证：
   - manifest version 非空且路径安全、不重复。
   - 至少包含 `materials.json`。
   - JSON 为非空数组。
   - 每条记录具有 id、lineText、title、author、dynasty、lineLength、sourceName、sourceTier。
5. `DataPackStorage` 增加枚举已完成暂存版本的能力。
6. `DataUpdatePanel` 初次加载同时读取当前版本和暂存版本，显示“已下载，等待启用”。
7. 启用后从暂存列表移除。

### TDD 顺序

1. `dataPackService.test.ts` 增加：
   - 正确哈希但内容结构错误拒绝。
   - 下载中断不出现可启用版本。
   - 刷新/新服务实例可枚举已完成的暂存版本。
   - 启用指定暂存版本只更改 active pointer。
2. `DataUpdatePanel.test.tsx` 增加：
   - 挂载时显示暂存版本和启用按钮。
   - 启用后显示当前版本并移除按钮。
3. `offline.spec.ts` 增加独立 context：
   - 清缓存和 Service Worker。
   - 首次在线打开，等待 `navigator.serviceWorker.ready`。
   - 不额外刷新，直接 offline 后 reload。
   - 检查主页和一条核心交互。
4. 运行定向测试：

```powershell
pnpm --filter @zhuoju/web test -- --run src/lib/data/dataPackService.test.ts src/lib/data/materialPack.test.ts src/features/settings/DataUpdatePanel.test.tsx
pnpm --filter @zhuoju/web build
pnpm exec playwright test --config playwright.config.ts apps/web/tests/e2e/offline.spec.ts
```

### Edge 验收

- 使用新的临时浏览器 profile 首次打开生产/内测地址。
- 等待 Service Worker ready 后直接断网并刷新。
- 检查主页、工作台和资料库可用。
- 下载一个暂存数据包，刷新设置页，仍可启用。

---

## Task 4：按项目数据版本检索

**Files:**

- Modify: `apps/web/src/lib/data/materialPack.ts`
- Modify: `apps/web/src/lib/data/materialPack.test.ts`
- Modify: `apps/web/src/routes/LibraryPage.tsx`
- Modify: `apps/web/src/routes/LibraryPage` tests or E2E equivalent

### 用户结果

- 从某份草稿进入资料库时，优先使用该草稿记录的数据版本。
- 历史版本仍在浏览器缓存或站点中时，显示该版本。
- 历史版本缺失时明确提示“原数据版本不可用，已使用站点当前版本”，不静默冒充旧版本。

### 实现要求

1. `loadBundledMaterials` 接受 `preferredVersion`。
2. 优先读取 `zhuoju-data-${preferredVersion}` 缓存。
3. 在线时可尝试 `/data-packs/${preferredVersion}/materials.json`；404 后回退当前 manifest，并返回清晰的 `requestedVersion`/`fallbackReason`。
4. `LibraryPage` 等当前项目解析完成后，用其 `dataVersion` 加载材料，避免先加载错误版本再闪烁。
5. 无当前项目时使用当前启用/bundled 版本。

### TDD 顺序

1. 单元测试优先命中项目版本缓存。
2. 单元测试历史版本缺失时回退并带原因。
3. 运行：

```powershell
pnpm --filter @zhuoju/web test -- --run src/lib/data/materialPack.test.ts
```

### Edge 验收

- 打开记录 `2026.11.21.2` 的草稿，进入资料库，页面显示同名版本。
- 切换到记录旧版本的测试草稿，检查明确回退提示而非静默升级。

---

## 最终闸门

1. `pnpm verify`
2. `.\.venv\Scripts\python.exe scripts\verify_acceptance.py`
3. 真实 Microsoft Edge：
   - API Key 重新配置后真实 DeepSeek 局部候选、三稿、整体鉴赏各一次。
   - 完整“想法 → 简报 → 骨架 → 工作台 → 写作 → 同步 → 资料库 → 相似检查 → 导出”。
   - 控制台只允许记录第三方扩展噪声；不得有本地应用异常。
4. 更新：
   - `docs/audit/2026-11-22-edge-final-acceptance.md`
   - `docs/test-report.md`
   - `docs/execution-status.md`
   - `docs/known-limitations.md`
   - `docs/release-notes.md`
5. 确认无 API Key 泄漏、版本仍为 0.2、工作树无意外删除。
