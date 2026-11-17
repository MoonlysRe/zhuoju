# 琢句 0.1.0 发布候选说明

发布日期：2026-11-17

## 发布状态

`BLOCKED_EXTERNAL`

这是一个可本地运行和验收的 V1 发布候选，不是已完成正式数据和线上部署的生产发布。

## 本版包含

- 桌面优先的 React/Vite PWA 工作台。
- 五绝、七绝、五律、七律结构化编辑。
- 平水韵、中华新韵、中华通韵确定性格律提示。
- 四级锁定、撤销栈、关键快照、IndexedDB 本地项目。
- 整稿导入、改体/改韵预览和确认。
- 本地材料搜索、后台统一 DeepSeek 配置、官方联网搜索和数据包哈希校验。
- 三条立意路线、局部候选、三份独立初稿、六维鉴赏。
- 按需相似古句检查，以及原创、集句、化用、AI 来源区分。
- TXT、JSON 和带来源/AI 声明的 PNG 诗笺。
- 匿名事件固定字段、DNT/GPC 和 30 天清理逻辑。
- FastAPI 安全外壳、PostgreSQL schema、CI 和部署配置。

## 验收摘要

- Playwright：15/15 通过。
- Web 单元测试：85/85 通过。
- Core：41/41 通过；vendor：58/58 通过。
- Python：84 通过，3 个 PostgreSQL 集成测试按明确原因跳过。
- Axe：首页和工作台无 critical/serious。
- 10,000 条本地搜索：P95 约 10ms，目标 `<300ms`。
- 1440×900、1024×768 可编辑；390×844 只读。

## 未发布项

- 正式 300 条典故与正式离线数据包。
- 真实 PostgreSQL/pgvector/pg_trgm 集成结果。
- 腾讯云线上部署和 smoke test。
- 真实用户 7/10 验证。
- 真实 AI/搜索供应商质量与配额验证。

## 安全与隐私

- 草稿、锁定、提示、搜索查询和模型输出不写入服务器。
- API Key 仅驻留组件或单次请求内存。
- 网页内容只作为不可信数据，不执行其指令。
- 正式来源与 AI 联想严格分离。

## 相关文档

- `docs/test-report.md`
- `docs/known-limitations.md`
- `docs/data-provenance.md`
- `docs/self-acceptance/K5-release.md`
