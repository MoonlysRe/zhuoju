# 琢句 0.2 全项目完备性优化路线

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to execute the phase plans task-by-task. This roadmap defines order and release gates; each phase plan contains the implementation detail.

**Goal:** 把“看得见但不可用”或“动作成功但事实没有同步”的功能修成用户可完成、可恢复、可验证的创作闭环，并以 0.2 版本完成真实 Edge 验收。

**Architecture:** 先建立统一的创作事实和可编辑上下文，再让 AI、相似句、资料库和导出消费同一版本依据；随后修数据安全、离线可靠性与用户可恢复路径。每个阶段独立可运行、可测试、可验收。

**Tech Stack:** React 19、TypeScript、IndexedDB/Dexie、Web Worker、FastAPI、Pydantic、Vitest、Testing Library、Playwright、Microsoft Edge。

**Specs:**

- `docs/audit/2026-11-22-main-journey-completeness.md`
- `docs/audit/2026-11-22-shellgap-code-audit.md`
- `docs/audit/2026-11-22-data-settings-export-completeness.md`

## Global Constraints

- 版本保持 `0.2.0`，用户可见页脚为“版本 0.2”。
- AI 永不自动写入最终正文；任何采用都必须由用户点击并成功持久化后才显示完成。
- 用户原文、古句、网页证据、AI 联想和 AI 采用内容必须保持来源分层。
- 旧项目必须继续打开；迁移不得删除现有草稿、快照、回收站或来源。
- 不提交、不合并、不推送；保留工作树中所有既有未提交修改。
- 不把 API Key、请求头或完整模型请求写入文件、日志、报告或测试夹具。
- 每批先写失败测试，再实施；单元测试和类型检查通过后，必须在真实 Microsoft Edge 走用户路径。
- 真实 Edge 验收必须截图、检查控制台错误，并记录无法从截图证明的边界。

---

## 发布顺序

### Batch 1：创作事实与工作台上下文

**Plan:** `docs/superpowers/plans/2026-11-22-context-truth.md`

用户结果：

- 工作台里修改简报后，AI 请求立即使用新值。
- 工作台可修改种子、问题答案和方向，刷新后保留。
- 上下文改为桌面侧栏，写作区首屏可见。
- 直接开始写的新稿也拥有正式创作上下文。

完成闸门：

- `pnpm --filter @zhuoju/web test -- --run` 相关测试通过。
- `.\.venv\Scripts\python.exe -m pytest apps/api/tests/test_creation_context_contract.py -q` 通过。
- 真实 Edge 从种子进入工作台，修改简报与方向，请求 AI，确认请求依据与结果过期反馈。

### Batch 2：AI 局部编辑与采用可靠性

用户结果：

- 选中单字/短语后，AI 只改所选范围。
- 初稿采用失败时不再提前显示“已采用”。
- 锁定、来源、诗体或材料变化后，旧结果明确过期。
- 初稿采用后仍可编辑、撤销，并保留真实模型与依据摘要。
- 描述性约束不再参与逐字校验，避免一条“必含某种关系”使全部候选消失。
- AI 结果标签切换后，采用标记、稿种和减少方向状态仍然保留。

完成闸门：

- 单字、短语、整句三类采用测试通过。
- 锁定冲突、存储失败、成功采用三类状态测试通过。
- 真实 Edge 完成“选字 → 候选 → 采用局部 → 手动改写 → 撤销”。

### Batch 3：相似句、资料库与全局查重

用户结果：

- 相似检查支持“当前句 / 全篇”，结果和用户决定可持久化。
- 90,108 条资料支持简繁查询、作者筛选、结果总数和继续加载。
- 资料库显示材料将加入哪份草稿，并允许固定网页线索。
- 样本浏览按完整作品和主题分组，不再随机展示同一作品的碎片。

完成闸门：

- 简体查询命中繁体材料，繁体查询命中简体材料。
- 四句和八句全篇查重均可完成并刷新恢复。
- 真实 Edge 完成“资料库查名句 → 加入草稿 → 全篇相似检查 → 标为集句”。

### Batch 4：数据安全、备份与作品出口

用户结果：

- 导入同 ID 草稿先确认，可另存或保留覆盖前备份。
- 支持一次备份全部活动草稿与回收站。
- 工作台直接导出 TXT、完整 JSON、PNG。
- TXT/PNG 包含逐句作者、篇名、朝代、URL、等级和核对信息。
- 已知古诗来源未核验时，不会被声明为用户原创。

完成闸门：

- 冲突导入、取消导入、批量备份、三格式导出测试通过。
- 真实 Edge 完成一份含原创、明示集句、化用、AI 采用记录的完整导出。

### Batch 5：离线、健康检查与体验收口

用户结果：

- 首访安装完成后立即断网仍能重载应用。
- 已下载未启用的数据包在刷新后仍可启用。
- 数据包启用前验证内容结构，不只验证哈希。
- AI 配置区分“Key 已保存”和“服务可用”。
- 页面错误有重试、返回、导入备份等恢复动作。
- 跨域部署保存配置时允许 `PUT` 预检通过。

完成闸门：

- 首访安装后立即断网重载通过。
- 内容损坏但哈希正确的测试包被拒绝。
- 真实 Edge 完成断网写作、数据包更新与 AI 连接测试。

---

## 版本收口

全部批次完成后执行：

1. `pnpm verify`
2. `.\.venv\Scripts\python.exe scripts\verify_acceptance.py`
3. 真实 Microsoft Edge 全流程验收
4. 更新 `docs/test-report.md`、`docs/execution-status.md`、`docs/release-notes.md`
5. 确认页脚仍为“版本 0.2”，不创建提交

