# 琢句文档索引

## 当前事实

- [Agent 交接说明](../AGENT_HANDOFF.md)：当前快照、源码包边界、环境准备和接手顺序。
- [架构总览](./architecture/overview.md)：模块责任、依赖方向和主要数据流。
- [代码健康](./architecture/code-health.md)：重构前后指标、残余热点和结构规则。
- [产品计划](./product-plan.md)：产品边界、交互原则和后续候选能力。
- [已知限制](./known-limitations.md)：当前仍不能声称完成的环境与发布条件。
- [测试报告](./test-report.md)：最新自动化、浏览器、性能和安全隐私证据。
- [执行状态](./execution-status.md)：30 项任务与 K1–K5 的当前状态。
- [版本隔离](./versioning.md)：产品、API、内部包、数据包与 Git 分支的版本边界。
- [发布说明](./release-notes.md)：0.2 用户可见能力和发布边界。

## 验收证据

- [最终 Edge 验收](./audit/2026-11-22-edge-final-acceptance.md)
- [全用户旅程审计](./audit/2026-11-21-full-user-journey-audit.md)
- [代码外壳差距审计](./audit/2026-11-22-shellgap-code-audit.md)

## 历史实施计划

`docs/superpowers/plans/` 保存形成当前产品形态的历史计划和逐阶段验收记录。历史文档用于追溯，不覆盖上面的当前事实文档。

## 常用命令

```powershell
pnpm verify
.\.venv\Scripts\python.exe scripts\verify_acceptance.py
pnpm dev:web
pnpm --filter @zhuoju/web test -- --run
pnpm exec playwright test --config playwright.config.ts
```
