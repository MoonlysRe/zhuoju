# K3 检索与证据自验收

## 结论

- 状态：BLOCKED_EXTERNAL
- 时间：2026-11-17 01:30（Asia/Shanghai）
- 分支：`feat/v1-zhuoju`
- 提交：`c7ae7d8`

搜索/证据 API、fake provider、相似度分类、URL/DNS 防护和 BYOK 模型客户端均通过；真实 PostgreSQL、pgvector、pg_trgm 查询和正式语料未运行，因此 K3 不能完整通过。

## 已通过

- 关键词/语义/混合检索的 API 与纯 RRF 排序器。
- 同作者前八条最多两条；显式作者筛选例外。
- Tavily / Serper / SearXNG BYOK 接口与 fake transport。
- 普通网页只能为 `web` 来源，不能升格为古籍主源。
- 私网、回环、链路本地、metadata、DNS 私网解析和重定向拒绝。
- 相似度完全一致、改一至两字、高相似、同题材和无关文本分类。
- 标为集句前校验原文一致，不一致只能标为化用。
- LLM JSON 严格校验、90 秒读取超时、2MB 响应上限。
- 搜索 Key 和模型 Key 不进入响应、错误或日志；前端请求后立即清空。
- 正式数据为空时 manifest 显示 `BLOCKED_EXTERNAL`，不伪造成功。

## 命令

| 命令 | 退出码 | 结果 |
| --- | ---: | --- |
| `ruff check apps/api scripts` | 0 | 通过 |
| `pytest apps/api/tests -q` | 0 | 48 passed, 3 skipped |
| `pnpm lint` | 0 | 通过 |
| `pnpm typecheck` | 0 | 通过 |
| `pnpm test -- --run` | 0 | vendor 58、Core 41、Web 67 |
| `pnpm build` | 0 | 通过 |

3 个 skipped 均为 `TEST_DATABASE_URL` 缺失的 PostgreSQL 集成测试。

## 截图

- 1440x900：`artifacts/visual/k3-library-byok-1440x900.png`
- 1024x768：`artifacts/visual/k3-provider-settings-1024x768.png`
- 浏览器控制台错误：0
- 横向溢出：无

## 独立复核

- 代码质量：模型输出经过 Pydantic；JSON 解析失败统一映射；没有自动重试污染。
- 事实与许可：普通网页保持待核实；AI 联想不能升格；正式数据缺失可见。
- 隐私与安全：Key 只存在单次请求/组件内存；日志无请求体、查询、提示或鉴权头。
- 产品边界：搜索和相似度必须由用户触发；不存在自动改标。

## 外部阻塞

- PostgreSQL 16 + pgvector + pg_trgm 的 schema、搜索、相似度集成测试。
- 正式语料/300 条典故和离线数据包。
- `byok-ai-flow` 正式 E2E 在 Task 25 才创建。

## 残余风险

- 主 Web chunk 约 745KB。
- 真实供应商配额和地区网络未测试。
- 生产 DB 延迟、HNSW recall 和 pg_trgm 质量未测量。
