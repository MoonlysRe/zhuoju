# 差异复核报告：任务 16–21（API 侧）

复核人：差异复核员（只读） · 计划权威版：`C:\Users\24850\Desktop\人工智能社团\琢句-AI执行计划.md` 第 1027–1260 行
分派文本一致性：`docs/execution-plan.md` 同区间与外部计划**逐字节一致**（`sed -n '1027,1260p'` 双份 `diff` 无输出，各 234 行）——无副本差异。
分派范围计数差异（第 1 条差异）：分派标题写“8 个任务”，但任务号与行号区间实际只包含 **6 个任务（16–21）**；本报告按任务号 16–21 全覆盖，无遗漏。

## 1. 目录

任务 16 FastAPI 安全外壳与统一错误 · 17 PostgreSQL 公共索引与迁移 · 18 混合检索 · 19 BYOK 联网证据 · 20 按需相似度 · 21 BYOK 模型客户端。全 6 条均有结论。

## 2. 逐任务表格

| 任务号 | 名称 | 计划要求要点 | 状态表声称的证据 | 实际证据（路径:行号） | 结论 | 差异说明 |
| --- | --- | --- | --- | --- | --- | --- |
| 16 | FastAPI 安全外壳与统一错误协议 | 404/500 统一 JSON 且生产无堆栈；日志不含 body/Authorization/Key；http、localhost、私网、链路本地、IPv6 loopback、云元数据拒绝；CORS 白名单非 `*`；结构化日志仅 requestId/route/status/duration | PASS `47b4a2a`；“19 API tests; unified errors; URL/DNS guard; redaction” | `apps/api/tests/test_error_shape.py:11-22`(404 统一)、`:26-41`(500 无堆栈/无内部消息)、`:45-68`(caplog 断言无 key/query/Authorization)、`:86-106`(CORS 允许与拒绝)、`:72-82`(/v1/data/manifest BLOCKED_EXTERNAL)；`tests/test_url_guard.py:18-33`(http/localhost/127.0.0.1/10.0.0.1/169.254.169.254/100.100.100.200/[::1]/metadata.google.internal)、`:36-49`(DNS→私网、任一解析非公网即拒)；`tests/test_redaction.py:4-28`；实现 `app/security/url_guard.py:33-75`、`app/main.py:41-63`(日志字段白名单)、`app/config.py:25-38`(默认仅 localhost:5173/127.0.0.1:5173) | VERIFIED | 测试计数经静态核对吻合：1(health)+5(error_shape)+2(redaction)+11(url_guard 4defs/1param 8例)=19，与“19 API tests”一致。SSRF 与脱敏均有真实断言。 |
| 17 | PostgreSQL 公共索引和迁移 | 6 必需表 + 5 禁止表；`poem_lines.embedding vector(512)`；`pg_trgm`/`vector` 扩展；trigram GIN 与 HNSW cosine 索引；无 `TEST_DATABASE_URL` 时 BLOCKED_EXTERNAL | BLOCKED_EXTERNAL `47feaad`；“4 schema tests; offline SQL compiles; live PostgreSQL skipped” | `tests/test_schema_contract.py:21-25`(必需⊆/禁止∩)、`:28-31`(embedding.dim==512)、`:34-44`(analytics 字段白名单精确相等)、`:47-52`(search_cache 只存 query_hash)；`app/db/models.py:144-167`(ix_poems_title_trgm/author_trgm/poem_lines_text_trgm gin_trgm_ops + ix_poem_lines_embedding_hnsw vector_cosine_ops)；`migrations/versions/0001_initial.py:22-23`(CREATE EXTENSION)、`:149-174`(三 GIN + HNSW)；集成测试跳过证据 `tests/integration/test_postgres_schema.py:8-11`(pytestmark skipif not TEST_DATABASE_URL)、`:14-29`(真实建表断言，未执行) | PARTIAL | ①“offline SQL compiles”在仓库内无任何测试或脚本支撑（`grep -rn alembic/offline` 命中仅 `apps/api/alembic.ini:4` 的 URL 配置），迁移 DDL 从未编译、也未执行；②真实库建表/索引只有被跳过的集成测试，符合其 BLOCKED_EXTERNAL 自述。 |
| 18 | 导入语料、生成向量、实现混合检索 | 三模式；作者/朝代/五七言过滤先于排序；同作者前 8 ≤2（显式作者例外）；RRF 融合；来源状态随结果返回；语义不可用降级 keyword 且 `degraded:true` 不整体 500；查询编码不得冷启动下载模型；单元测试用确定性 fake vectors | BLOCKED_EXTERNAL `19732ad`；“7 focused ranker/API tests; live pgvector unavailable” | `tests/test_search_ranker.py:54-80`(三模式+同作者≤2)、`:83-98`(过滤先于 limit)、`:101-124`(前 8≤2)、`:127-140`(显式作者豁免)；`app/services/search.py:16,47-48`(RRF k=60)、`:37-45`(过滤)、`:51-108`(融合+多样性)；`tests/test_search_api.py:34-47`、`:51-61`(422 统一)、`:65-80`(无库→503 而非 500)；`tests/integration/test_search_postgres.py:7-9`(skipif 跳过)；`app/services/embedding.py:18-37`(维度校验 + DeterministicEmbeddingProvider)；`scripts/build_embeddings.py:9-40`(无 EMBEDDING_API_URL 直接失败，不下载模型) | PARTIAL | ①服务端无向量检索：`search.py:121-166` 实际仅 `ILIKE` + `similarity()`，`mode` 只写进 fitReason(`:163`)，`semantic` 与 `keyword` 返回同构结果——语义/混合检索的服务端实现属 GAP；②`fuse_and_rank`(RRF) 无生产调用者，仅被测试调用（`grep -rn fuse_and_rank` 仅 search.py 定义 + test_search_ranker 使用）；③`degraded` 恒 False（`schemas/search.py:42` 默认值，`search.py:119` 从不设置，全仓 `grep degraded` 仅 schema + 一处 fake），计划“降级 keyword + degraded:true”= GAP；④`search.py:141` 把 `sourceTier` 硬编码为 `'primary'`，未按数据实际层级返回，与“来源状态必须随结果返回”冲突（治理风险）。 |
| 19 | BYOK 联网证据搜索 | `SearchProvider.search(query, apiKey, baseUrl, limit)` + tavily/serper/searxng；WebEvidence 仅标题/短摘录/URL/时间/域名且 `sourceTier="web"`；Key 一次性请求传入后清除；普通网页不得升格 primary；超时/鉴权失败/私网 URL/重定向绕过测试；白名单域名最多 secondary | PASS `3bbf213`；“6 focused evidence/provider tests; fake search only” | `git show --stat 8377d65`：`app/services/search_providers/{__init__,base,searxng,serper,tavily}.py` 与 `tests/test_search_provider_transport.py` 全部**删除**；现存 `app/services/search_providers/` 只剩 `__pycache__`；现存断言仅 4 条：`tests/test_evidence_service.py:12-62`(后端 DeepSeek /v1/tools/search + `sourceTier=="web"` 于 :59)、`:66-80`(402 余额不足)、`tests/test_evidence_auth.py:31-50`(后端 key、`"server-secret" not in response.text`)、`:54-64`(缺 key→503 AI_NOT_CONFIGURED)；私网 URL 过滤实现 `app/services/evidence_service.py:48-59`、端点固定 `:62-67`、超时 `:92`、`httpx.HTTPError` 映射 `:111`；Key 来源 `app/api/v1/evidence.py:22`(deepseek_config())，非请求内一次性传入 | FALSE-CLAIM | 状态表 PASS 所依据的“6 条”中 2 条（provider transport 测试）**文件已不存在**，按现存代码最多 4 条。同时计划 4 项为 GAP：BYOK 三 provider 层、Key 一次性传入、超时/鉴权失败/私网 URL/重定向绕过的测试（无任何断言覆盖 `_public_web_url` 与超时分支）、白名单域名分级（仓库内无域名白名单逻辑）。`WebEvidenceDialog` 前端与其 1 条测试存在，不能补偿后端 GAP。 |
| 20 | 按需相似度和重复检查 | exact/one_char/high/thematic 四级；pg_trgm 候选 + 字符级二次距离（不只向量）；输入长度与返回条数上限；标为集句前校验原文一致，否则转化用；不自动触发/替换；集成测试需库 | BLOCKED_EXTERNAL `52c655b`；“4 focused tests; live pg_trgm unavailable” | `tests/test_similarity.py:4-9`(四级别 + 无关→None)、`:12-13`(短输入不猜 thematic)；`app/services/similarity_service.py:55-71`(pg_trgm `similarity()>=0.35` 候选)、`:80`(SequenceMatcher 二次分类)、`:86`(返回条数截断)；`app/schemas/similarity.py:13-14`(min/max_length=1/200、limit 1..20)；`tests/integration/test_similarity_postgres.py:8-11`(skipif 跳过)、`:14-21`(仅断言 `isinstance(result.matches, list)`)；`apps/web/src/features/editor/SimilarityDialog.test.tsx:25-39`(仅用户动作、不自动应用)、`:42-62`(原文不一致→化用) | PARTIAL | ①pg_trgm 真实查询路径从未执行（集成测试被跳过，且断言弱到仅查类型）；②长度/条数上限只写在 schema，无 422 越界断言；③字符级二次距离仅在单元层验证，DB 命中后的 level 判定未验证；④计划“不只看向量”——无需反驳，但没有任何测试证明候选来自 pg_trgm 而非其它路径。状态 BLOCKED_EXTERNAL 自述诚实。 |
| 21 | 安全 BYOK 模型客户端 | LlmConfig 仅存单次请求；`complete_json(messages, schema, timeout)`；预置 openai/deepseek/qwen/kimi/custom HTTPS；连接 10s/读取 90s/最大 2MB；私网/localhost/DNS→私网/重定向到私网全拒；非法 JSON→MODEL_OUTPUT_INVALID；Key 不进日志/异常/响应/持久化；前端 Key 仅内存、刷新为空 | PASS `c7ae7d8`；“10 focused security/output tests; K3” | `app/services/llm/openai_compatible.py:20`(MAX_RESPONSE_BYTES=2MB)、`:93-97`(connect min(10,timeout)/read 90 默认)、`:121`(follow_redirects=False)、`:138`(超限拒绝)；`app/services/llm/base.py:11`(provider Literal 五值)；`tests/test_llm_client.py:120-138`(非法 JSON→ModelOutputInvalid)、`:142-164`(302→LlmRequestError 且 key 不在异常与 caplog)、`:177-209`(400/401/404/429 可行动文案且不回显 key)；`tests/test_provider_guard.py:18-30`(http/localhost/127.0.0.1/[::1]/169.254.169.254)、`:33-38`(DNS→10.0.0.2)；`tests/test_llm_error_response.py:32-36`(key 不在响应体)；`apps/web/src/features/settings/ProviderSettings.tsx:17-21,61`(key 仅 useState 后上报后端) | PARTIAL | ①计划指定文件 `apps/api/tests/test_llm_no_log.py` **不存在**，`git log --all -- apps/api/tests/test_llm_no_log.py` 无任何历史——脱敏断言实际寄生在 `test_llm_client.py:142-164`；②2MB 上限与 10s/90s 超时无任何测试断言（只实现未验证）；③`ProviderSettings` 已收敛为“后端单一 DeepSeek Key”，计划要求的“5 个预置供应商 + 自定义 HTTPS 地址”前端可选入口消失（仅类型层 `base.py:11` 保留），测试 `ProviderSettings.test.tsx:16` 也只覆盖后端 DeepSeek Key 写入；④“10 focused tests”与现存计数不符（test_llm_client 6 defs/9 cases、provider_guard 3 defs/7 cases）。 |

## 3. 汇总

- VERIFIED：1 → **16**
- PARTIAL：4 → **17、18、20、21**
- GAP：0（无整任务级 GAP；子项 GAP 见下）
- FALSE-CLAIM：1 → **19**
- 合计 6 条 = 分派任务数，100% 覆盖。

任务级 GAP 列表：无。**子项 GAP**（不计入四档主计数，供上游判罚）：
1. 18：语义/混合检索的服务端向量实现（`search.py:121-166` 无 embedding 向量查询）。
2. 18：语义不可用降级 + `degraded:true`（仅 schema 默认值 False）。
3. 19：BYOK 三 provider 层（tavily/serper/searxng）已在 8377d65 删除。
4. 19：证据链路的私网 URL / 重定向 / 超时 / 鉴权失败测试（`evidence_service.py:48-59,92,111` 全无断言）。
5. 21：`test_llm_no_log.py` 与 2MB/超时断言。

**FALSE-CLAIM 任务号：19。** **PARTIAL 任务号：17、18、20、21。**
交叉核对旁证：`docs/self-acceptance/K3-retrieval.md:30,36` 记录 `pytest apps/api/tests -q` 为“48 passed, 3 skipped”，并说明 3 skipped 即三个 `TEST_DATABASE_URL` 集成测试——与本次定位的 3 处 skipif 行号一致（17/18/20 各 1 个文件）。

## 4. 实际读过的文件

- 计划：外部 `琢句-AI执行计划.md` 第 1027–1260 行；`zhuoju/docs/execution-plan.md` 同区间（diff 比对）。
- 台账：`docs/execution-status.md`（全文 46 行）、`docs/known-limitations.md`（全文 64 行）、`docs/self-acceptance/K3-retrieval.md`（grep 关键行）、`infra/github-actions/postgres-service.yml`（前 30 行）。
- 实现：`apps/api/app/main.py`、`config.py`、`security/url_guard.py`、`security/redaction.py`、`services/search.py`、`services/embedding.py`、`services/similarity_service.py`、`services/evidence_service.py`、`services/llm/openai_compatible.py`、`services/llm/base.py`、`api/v1/evidence.py`、`schemas/similarity.py`、`db/models.py`(grep)、`migrations/versions/0001_initial.py`(grep)。
- 测试：`tests/test_health.py`、`test_error_shape.py`、`test_redaction.py`、`test_url_guard.py`、`test_cors.py`、`test_schema_contract.py`、`integration/test_postgres_schema.py`、`test_search_ranker.py`、`test_search_api.py`、`integration/test_search_postgres.py`(grep)、`test_evidence_service.py`、`test_evidence_auth.py`、`test_similarity.py`、`integration/test_similarity_postgres.py`、`test_llm_client.py`、`test_llm_error_response.py`、`test_provider_guard.py`。
- 前端/脚本：`apps/web/src/features/editor/SimilarityDialog.test.tsx`(grep)、`features/settings/ProviderSettings.tsx`(grep)、`ProviderSettings.test.tsx`(grep)、`features/evidence/WebEvidenceDialog.test.tsx`(grep 计数)、`scripts/build_embeddings.py`、`scripts/import_postgres.py`。

## 5. 实际执行过的命令

1. `ls apps/api/tests apps/api/tests/integration apps/api/app ... apps/api/app/services/search_providers`
2. `ls -R apps/api/migrations infra apps/api/app/api`；`ls apps/api/app/schemas apps/api/app/db`；`ls -a apps/api/app/services/search_providers`；`ls apps/api/tests/fixtures`
3. `grep -rn 'skipif|pytest.mark.skip|TEST_DATABASE_URL' apps/api/tests` → 3 处 skipif：`test_postgres_schema.py:8-10`、`test_search_postgres.py:7-9`、`test_similarity_postgres.py:8-10`
4. `grep -n` 逐一扫描 main.py/config.py/models.py/0001_initial.py/search.py/similarity_service.py/evidence_service.py/openai_compatible.py/llm/base.py
5. `grep -rn 'degraded'`、`grep -rn 'fuse_and_rank'`、`grep -rn 'embed('`（apps/api + scripts）
6. `grep -c 'def test_' / '@pytest.mark.parametrize'` 对 13 个测试文件计数
7. `git log --oneline --diff-filter=D -- apps/api/app/services/search_providers`；`git show --stat 8377d65`；`git log --oneline --all -- apps/api/tests/test_llm_no_log.py`（无输出）；`git ls-files ...`
8. `sed -n '1027,1260p'` 双份 + `diff`（无差异，各 234 行）
9. `mkdir -p docs/audit`（目录已存在，未覆盖任何既有文件）

## 6. 需闸门命令验证（静态无法定论）

1. **API 测试实跑结果未复跑**：状态表“19 API tests”“48 passed, 3 skipped”均未由我重跑（`python -m pytest apps/api/tests -q` 会写 `.pytest_cache`，本次按只读约束未执行）。
2. **19 任务的前端/DB 侧**：`pnpm --filter @zhuoju/web test -- --run ProviderSettings|SimilarityDialog|WebEvidenceDialog` 未复跑。
3. **17/18/20 真实库行为**：需提供 `TEST_DATABASE_URL`（PostgreSQL 16 + pgvector + pg_trgm）才能把三个 skipif 变成实证；在此之前 HNSW recall、pg_trgm 命中质量、迁移 DDL 可执行性均为 BLOCKED_EXTERNAL。
4. **18 的 degraded 降级**：无测试也无实现，无法用命令补齐——属代码缺口，不是环境缺口。
5. `python -m ruff check apps/api`（任务 16 步骤要求）未执行。
