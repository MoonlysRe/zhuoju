# K5 发布自验收

## 结论

- 状态：BLOCKED_EXTERNAL
- 时间：2026-11-17 10:01（Asia/Shanghai）
- 分支：`feat/v1-zhuoju`
- 提交：`2200857`

本地可执行的产品主流程、自动化测试、可访问性和性能门槛已通过。正式 300 条典故、离线数据包、真实 PostgreSQL 集成、腾讯云部署与真实用户测试尚未完成，因此不能声明 `SELF_ACCEPTED` 或生产可用。

## 需求覆盖

### 已通过

- 五绝、七绝、五律、七律和三部韵书的本地编辑/检查。
- 整稿导入、改体和改韵确认流程。
- 四级锁定、撤销、关键快照和 IndexedDB 恢复。
- 原创、明示集句、化用、AI 草稿和 AI 后改写可区分。
- 相似古句只在用户点击后检查，四种处理路径都已接入。
- 浏览器无 Key、无网络仍可创建、编辑、检查和导出。
- 后台 DeepSeek 候选、三份初稿和六维鉴赏不自动写稿。
- AI 与搜索统一使用后台 DeepSeek 配置，前端不再提交 Key。
- 本地可在 Web 设置页一次填写并在之后修改 Key/模型；服务重启后需重新填写。
- 联网搜索使用 DeepSeek 官方 `/v1/tools/search`，结果保持待核实网页状态。
- 本地搜索、PWA 离线壳和数据包哈希校验。
- TXT、JSON、PNG 导出与固定来源声明。
- 1440×900、1024×768 可编辑；390×844 只读。
- Axe 无 critical/serious。
- 10,000 条本地搜索 P95 `<300ms`。

### 外部阻塞

- 正式典故：0/300。
- 正式离线 manifest 和数据包：不存在。
- PostgreSQL 16 + pgvector + pg_trgm：缺少 `TEST_DATABASE_URL`。
- 腾讯云部署：缺少凭据、托管环境和生产数据库。
- 真实用户测试：未执行，7/10 目标待人工验证。

## 命令

| 命令 | 退出码 | 结果 |
| --- | ---: | --- |
| `pnpm lint` | 0 | 通过 |
| `pnpm typecheck` | 0 | 通过 |
| `pnpm test -- --run` | 0 | 184 通过 |
| `pnpm build` | 0 | 通过，保留 bundle 警告 |
| `ruff check apps/api scripts` | 0 | 通过 |
| `pytest apps/api/tests scripts/tests -q` | 0 | 86 passed, 3 skipped |
| `pnpm test:e2e` | 0 | 15 passed |
| `verify_acceptance.py` | 0 | 阻塞结论与证据一致 |
| `verify_acceptance.py --require-accepted` | 1 | 按预期拒绝未完成的正式发布 |
| `pnpm verify` | 0 | 全量顺序验收通过 |

3 个 skipped 均明确要求 `TEST_DATABASE_URL`，不属于无理由跳过。

## 独立复核

### 代码与产品

- AI 和搜索请求只由点击触发；候选和初稿不自动写入项目。
- 锁定内容在 AI 采用和来源标记前仍受 Core 校验。
- `uncertain` 状态不会被改成确定 `ok`。
- 正式来源与 AI 联想分离；AI 内容没有升格路径。
- DeepSeek Key 仅由后台注入，不进入浏览器、持久化、URL、日志或错误响应。
- AI 和搜索固定调用 DeepSeek 官方 HTTPS 接口。
- 无效 AI 响应和 500 不改变诗稿。

### 事实与许可

- 五个固定来源记录 commit 与 MIT 许可。
- 无许可的数据仓库未进入来源锁。
- 正式 `primary` 记录要求原文、URL、核对日期和 SHA-256。
- 当前空正式库没有被 fixture、AI 生成卡片或假 manifest 填充。

### 视觉与可访问性

- 1440×900、1024×768 无横向溢出或明显遮挡。
- 390×844 显示只读说明，不显示编辑输入。
- Axe 首页/工作台 critical 和 serious 均为 0。
- 空、加载、错误和阻塞状态均使用文字说明。

## 视觉证据

- `artifacts/visual/workspace-1440x900.png`
- `artifacts/visual/workspace-1024x768.png`
- `artifacts/visual/workspace-390x844.png`

三张截图均为本地验收所需，未上传或批量生成图片。

## 未运行项

- 真实 PostgreSQL/pgvector/pg_trgm 集成。
- 腾讯云线上部署、HTTPS 和 smoke test。
- 真实 DeepSeek Chat/Search 质量、计费与配额。
- 真实用户测试 7/10。
- 正式 300 条典故与真实数据包升级。

## 残余风险

- 主 Web bundle 约 776kB，构建有 >500kB 警告。
- 1024px 布局信息密度较高，真实用户可能仍需要可读性调整。
- 数据库查询质量、延迟和 recall 尚未测量。
- DeepSeek 的地区网络、搜索限流、计费和输出稳定性未验证。

## 最终判定

`BLOCKED_EXTERNAL`

解除条件：完成正式数据与 manifest、真实数据库集成、线上部署和真实用户 7/10 测试后，重新运行 `pnpm verify` 和：

```powershell
.\.venv\Scripts\python scripts\verify_acceptance.py --require-accepted
```
