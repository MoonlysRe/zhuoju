# 琢句 V1 已知限制

## 发布结论

当前结论为 `BLOCKED_EXTERNAL`。本地产品主流程、自动化测试、可访问性和本地搜索性能已有可复现证据，但下述外部资源和真实用户验证尚未完成。

## 正式数据

- 公版诗词内测语料：90,108 条，来源为 `palemoky/chinese-poetry` 固定 commit 的 30 个确定性文件子集，加上 24 首教材级核心名篇。
- 离线 manifest 和 48.5MB 数据包已生成并校验；真实 Edge 已完成检查、下载、哈希校验、手动启用和刷新后加载，所有条目标记为 `secondary` 二手材料。
- 人工核验典故：0/300。
- 完整上游归档尚未下载，`data/sources.lock.json` 的 archive SHA-256 仍为 `null`；每个已选文件的 Git blob 与 SHA-256 记录在 `data/manifests/poetry-source-manifest.json`。
- 资料库不会把公版诗词语料或 AI 联想冒充人工核验典故。
- 当前不能验收 300 条典故检索和人工核验证据质量；本地版本化数据包下载与启用已通过。

## PostgreSQL 与检索

- 3 个集成测试因缺少 `TEST_DATABASE_URL` 而跳过。
- 未验证 PostgreSQL 16 + pgvector + pg_trgm 的真实 schema、混合检索和相似度查询。
- 无 PostgreSQL 时，相似句检查使用本地 90,108 条诗词的二元词索引过滤与相似度分类；精确命中排在模糊结果之前。
- 服务端普通检索 P95 `<2s`、HNSW recall 和生产数据库延迟均未测量。
- 前端另有真实本地语料 E2E；PostgreSQL 命中质量仍未验证。

## 线上部署

- 当前没有腾讯云 Secret ID/Key、托管环境 ID、COS/静态站点配置或生产数据库 URL。
- Dockerfile、CI 和部署文档存在，但没有完成真实镜像构建、云部署或线上 smoke test。
- 不能声称生产可用、可公网访问或已完成备份/恢复演练。

## 真实用户验证

- 开发者已在真实 Microsoft Edge 中完成 Gate A 主路径操作，详见 `docs/audit/2026-11-21-edge-manual-acceptance.md`。
- 该操作是开发验收，不能替代 10 名外部真实用户测试。
- 7/10 主观可用性目标尚待实际用户测试填写。
- AI 不伪造用户人数、成功率、满意度或任务完成率。

## AI 与搜索供应商

- AI 与搜索已统一为 DeepSeek 官方接口，前端不提供其他供应商入口。
- 本地 Web 设置的后台 Key 只存在进程内存，服务重启后需要重新填写；生产环境应使用密钥管理服务。
- 2026-11-22 真实 Edge 已在新上下文契约下用 DeepSeek 完成整体鉴赏，并验证正文版本同步；Key 仍只驻留后台进程内存，服务重启后需要重新填写。
- DeepSeek 搜索按成功请求计费；账户余额、QPS、地区网络和结果质量仍需实测。
- 网页证据仅能作为待核实线索，不能代替古籍版本核验。
- AI 联想不会进入正式证据层，也不能被标为“古籍可核实”。

## 性能与客户端

- 90,108 条真实公版语料首次加载约 3 秒；本地搜索与全篇相似句检查已在 Edge 实测。10,000 条固定 fixture 搜索 P95 为 3.27ms。
- 初始入口 JS 约 491.68kB，工作台 route chunk 约 333.72kB；构建已消除单个 chunk 大于 500kB 的警告。
- `useWorkspaceAi`、`useCreationComposer` 和 `WorkspacePage` 仍在 500–600 行，但职责已明确分离；后续仅在出现真实新需求时继续拆。
- 首次安装后的离线重载已在真实 Microsoft Edge 通过；构建体积仍是性能优化项。
- 1024px 工作台内容较密集，但无横向溢出；更窄视口按设计只读。
- Gate A 主流程已在本地 Microsoft Edge 实测；PNG、下载和完整设备矩阵仍主要由 Playwright Chrome 覆盖，其他设备尚未覆盖。

## 数据包交付

- 本地源码中的 48.5MB `materials.json` 保持版本化不可变路径，并由 manifest 锁定 SHA-256。
- 正式仓库交付不把 48.5MB 二进制直接加入普通 Git 历史；发布阶段应作为版本化发布资产或对象存储文件交付，仓库只保留 manifest、许可和生成脚本。
- 当前工作区文件尚未提交 Git，提交与发布方式需要用户明确授权。

## 产品边界

- 移动端只读是首版约束，不是待修复缺陷。
- 无账号、云草稿、社区、收藏、公开作品页和词曲编辑。
- 没有“一键成诗”主流程，没有综合分数或原创认证。

## 计划 × 代码复核发现的未披露缺口（2026-11-17）

以下缺口此前未在本文件登记，均在 `docs/plan-code-gap.md` 中有证据（文件:行号）。它们不是环境阻塞，而是实现或接线的缺口。

- **三条立意路线未进产品**：`features/brief/RouteChooser.tsx` 全仓零生产调用点（仅被自身测试引用），Web 端从不请求 `/v1/brief`。对应任务 22。
- **匿名事件已移出 0.2**：未接线的前端遥测、隐私开关和 `/v1/events` 已删除；历史数据库表和迁移保留，未来监控需重新设计和验证。
- **服务端检索无向量路径**：`services/search.py` 仅 ILIKE + pg_trgm，`fuse_and_rank` 除测试外无生产调用者，`degraded` 恒为 `false`（`schemas/search.py:42` 无赋值点）。对应任务 18。
- **来源分级被服务端抹平（治理风险）**：`services/search.py:141` 硬编码 `source_tier = primary`，与「用户可区分四种来源」的承诺冲突。对应任务 18。
- **PNG 来源声明（已修复）**：TXT/PNG 现在共享逐句来源档案，含字符范围、作者篇名朝代、URL、检索时间和数据版本。
- **AI 请求不带项目标识**：`WorkspaceAiPanel.tsx:112-147` 的请求体无 project ID，无法在服务端做项目级约束；亦无「忽略某来源」路径。对应任务 25。
- **候选与材料的边界校验不全**：后端二次校验无测试（`candidate_service.py:48-64`）；材料放开开关硬编码 `false`，无逐条材料状态；AI 联想采用后 `isAiAssociation` 不落库。对应任务 23。
- **切换新韵/通韵无解释**：只显示目标韵书名（`FormChangeDialog.tsx:71`），未说明换韵后果。对应任务 11。
- **离线数据包版本（已修复）**：资料库现在优先读取当前草稿记录的 `dataVersion`；缓存或站点存在对应版本时直接加载，缺失时显示可见回退原因。
- **BYOK 多供应商范围已随产品决策取消**：三 provider 与传输测试在 `8377d65` 删除，AI 与搜索统一为 DeepSeek 官方接口。任务 19 的原有证据描述不再成立。
- **工具链偏离计划**：`package.json:6` 为 `pnpm@12.4.2`，计划要求 `10.9.8`；偏离只在 `README.md:30` 记录，未进 `docs/decisions.md`。

本地闸门命令在 2026-11-17 实测全绿（`pnpm verify` 退出码 0，含 lint / typecheck / 85 JS tests / build / ruff / 86 pytest / 15 Playwright / acceptance），因此上述缺口**不是**「测试跑不过」，而是「测不到或没接线」。

## 解除阻塞条件

1. 批准数据下载预算，固定归档 SHA-256，完成至少 300 条可追溯材料。
2. 生成并验证 20–50MB 版本化离线包与真实 manifest。
3. 提供 PostgreSQL 16 + pgvector + pg_trgm，运行全部集成测试。
4. 提供腾讯云与生产数据库资源，完成线上 smoke test。
5. 由真实用户完成至少 10 人测试并独立记录 7/10 结果。
6. 重新运行 `pnpm verify` 与 `verify_acceptance.py --require-accepted`。
