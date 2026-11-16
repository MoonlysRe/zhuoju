# K4 AI 协作自验收

## 结论

- 状态：PASS
- 时间：2026-11-17 01:39（Asia/Shanghai）
- 分支：`feat/v1-zhuoju`
- 提交：AI 集成提交待记录

AI 请求时机、候选与三稿隔离、逐句采用、锁定保护、失败不改稿、来源记录和 Key 生命周期均通过自动化与真实浏览器验证。真实供应商质量、PostgreSQL 检索与正式语料仍属于外部限制。

## 需求覆盖

- AI 请求仅在用户点击按钮后发送。
- 局部候选、三份初稿、鉴赏均不自动写 store。
- 候选和三稿逐项采用。
- 采用后生成 `ai_adoption` 快照与 AiGenerationRecord。
- 改写采用标记为 `ai_edited`。
- 锁定字符不能被 AI 修改。
- 初稿切换不改正文。
- 模型错误、500 或坏 JSON 不改变诗稿。
- Key 只存在组件内存，每次请求后立即清空。
- 当前项目的拒绝偏好不会影响另一个项目。
- 三稿对比与六维鉴赏不提供总分或一键全部应用。

## 命令

| 命令 | 退出码 | 结果 |
| --- | ---: | --- |
| `pnpm lint` | 0 | 通过 |
| `pnpm typecheck` | 0 | 通过 |
| `pnpm test -- --run` | 0 | vendor 58、Core 41、Web 80 |
| `pnpm build` | 0 | 通过 |
| 离线 Playwright | 0 | 1 passed |
| BYOK AI Playwright | 0 | 1 passed |
| `pytest apps/api/tests -q` | 0 | 58 passed, 3 skipped |
| `pnpm verify` | 0 | 通过 |

## 截图

- 1440x900：`artifacts/visual/k4-candidates-1440x900.png`
- 1024x768：`artifacts/visual/k4-drafts-1024x768.png`
- 浏览器控制台错误：0
- 横向溢出：无

## 独立复核

- 代码质量：AI 请求函数无 useEffect 自动触发；采用逻辑先快照再落字；失败只写错误状态。
- 事实与许可：AI 联想持续标记；没有自动升格为历史来源。
- 隐私与安全：Key 不持久化；请求体不含服务器持久化路径；错误不显示供应商正文。
- 产品边界：没有一键成诗主流程；三稿独立对比；每句采用都是显式动作。

## 外部限制

- 真实模型 Key 未使用，供应商质量与配额未测试。
- PostgreSQL/pgvector 与正式 300 条典故未完成。
- PNG 导出、匿名统计和正式全量 E2E 尚未完成。

## 残余风险

- 主 Web chunk 约 754KB。
- 真实浏览器中的中文模型输出仍需 K5/人工内容抽检。
