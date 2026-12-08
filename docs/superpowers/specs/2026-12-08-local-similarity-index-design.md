# 本地相似索引（P1-B）与 e2e 真实 API 设计

日期：2026-12-08
状态：实施中（后端索引与前端文案、e2e 接线同轮落地）
关联：Issue #1、`docs/superpowers/specs/2026-11-22-lightweight-poetry-catalog-design.md`

## 1. 问题

分片包（`sharded-v1`）上线后，服务端本地相似回退被显式关掉：
`load_default_local_similarity_index` 遇到分片包直接抛 `SimilarityUnavailableError`，
`POST /v1/similarity` 返回 503。于是出现三处真实失败：

- 相似句对话框只能说明「缺少服务端相似索引」，无法给出任何命中；
- 首页与工作台按句读取参考材料（`useCreationComposer` 的 `loadCorpusReferences`，
  按行 `limit=2`）同样 503，控制台出现请求错误；
- e2e 只启动 `vite preview`（4173），从不启动 API，`/v1/similarity` 被 vite 代理
  打成 502。issue #1 的本地相似用例，以及 `home-to-poem`、`library-allusions`、
  `material-to-poem` 里被 `collectPageErrors` 捕获的 502，都是同一根因。

根因不是某个断言写错，而是两件事同时成立：

1. 47.5 MiB 的列式目录展开成 562,479 个 dict 常驻进程会到数百 MB，不能直接回退到
   P1-A 之前的做法；
2. 「没有 PostgreSQL 就返回空结果」会让「没有相似句」和「没有索引」不可区分，
   违反治理规则「不确定性必须可见，不能被静默升级」。

## 2. 方案：列式目录 → 紧凑 bigram 倒排

不新增数据文件，也不改 `sharded-v1` manifest 契约；索引直接消费已发布的
`materials-columns-v1` 诗词目录：

| 输入 | 用途 |
| --- | --- |
| `columns.text` | 正文，命中后原样展示（保持繁体底本） |
| `columns.search` | 繁简归一化检索文本；`null` 表示与正文相同 |
| `poems` / `sources` | 篇名、作者、朝代、来源名与来源 URL |

构建与查询规则：

- 对每条检索文本取相邻二字 `bigram` 去重，写入倒排表：bigram → 命中行号。
  行号用紧凑整数数组 + 偏移表保存（CSR），不把每条记录还原成完整 dict；正文、
  篇名、作者、朝代与来源只在命中后按列取。
- 查询时取查询句的 `bigram`，按命中数量取候选，再按与 PostgreSQL 路径同一套
  分级规则（`exact` / `one_char` / `high` / `thematic`）打分排序。索引只负责
  召回，候选来源不同，但等级定义与阈值一致。
- 未配置 `DATABASE_URL`（或为空）时走本地索引；配置了数据库时行为不变，仍走
  SQL 候选。索引在进程内只构建一次，后续请求复用。
- 索引确实不可用（目录缺失、格式不支持）时仍返回 503，但错误码固定为
  `SIMILARITY_INDEX_UNAVAILABLE`，前端据此说明「缺少资料包」，不再用空结果
  冒充「没有相似句」。

### 契约

| 项 | 值 |
| --- | --- |
| 环境变量 | `ZHUOJU_DATA_PACK_MANIFEST`（manifest 路径） |
| 错误码 | `SIMILARITY_INDEX_UNAVAILABLE`（HTTP 503） |
| e2e 夹具 | `apps/api/tests/fixtures/poetry-pack/latest.json`（`sharded-v1`，含《詠柳》） |
| 启动脚本 | `node scripts/start_e2e_api.mjs`，`127.0.0.1:8000`，健康检查 `/health` |

## 3. 内存与首调延迟的取舍

- **常驻内存**：索引本体是「bigram 词表 + 一段扁平 posting 数组（CSR）+
  逐行归一化文本」，不保存逐句 dict，因此常驻量随句数线性增长，而不是按
  「562k 个 Python 对象」膨胀。构建期还要额外的计数表与两遍扫描，实现注释给出
  的完整目录峰值是数百 MB 量级，构建完成后计数表回收。代价是这份索引常驻 API
  进程，且无法在请求之间释放。
- **首调延迟**：索引在进程内首次需要时构建，要完整读一遍 47.5 MiB 目录并建立
  倒排；因此第一次相似检查明显慢于后续调用，之后每次查询只遍历候选 posting。
  构建与检索都在 `run_in_threadpool` 中执行、并用一把锁串行化首次构建，所以首调
  只阻塞发起它的那个请求，`/health` 与其他接口仍能被服务；并发首请求也不会同时
  构建两份索引。对 e2e 使用的小夹具包，这段开销可以忽略；对完整语料，它是一次性
  成本。
- **为什么不预构建成二进制索引随包发布**：会新增一种交付格式、哈希与校验契约，
  而浏览器侧完全用不到；本轮先证明功能、内存量级与延迟可接受，再决定是否值得
  固化。
- **为什么不做全量打分**：对 562k 行逐条算相似度等于每次请求做一次全表扫描
  （PostgreSQL 片段路径实测 0.35–0.47s）；bigram 候选把打分限制在少量命中行内。
- **精度取舍**：bigram 只做召回，候选集也不是全量线性扫描——与查询句**一个
  bigram 都不共享**的行不会被召回（共享 1 个即可）。旧实现与 PostgreSQL 的
  `LIKE` 片段路径有同样的召回边界；这类结果本来也只是低置信候选（例如两字对调
  的 `ab`/`ba` 没有任何共同 bigram），且不会把「没召回到」伪造成「没有相似句」。

内存峰值、构建耗时与单次查询延迟以 562,479 行合成列式目录的一次性基准为准，
结果记入 `docs/test-report.md`；未测得前不写入估算值冒充测量值。

## 4. e2e 如何跑真实 API

- `playwright.config.ts` 的 `webServer` 改为数组：4173（`vite preview`，原有）
  + 8000（真实 API，`url: http://127.0.0.1:8000/health`，`timeout: 60_000`，
  后端启动比前端慢）。前端沿用「非 CI 复用已有进程」；**API 不复用**
  （`reuseExistingServer: false`），否则本地遗留的 `pnpm beta` 进程会用另一份
  工作树回答请求，让用例在坏代码上「通过」。
- `scripts/start_e2e_api.mjs` 负责 API 进程：
  - 解析 `.venv` 解释器：Windows 用 `<root>/.venv/Scripts/python.exe`，其他平台用
    `<root>/.venv/bin/python`；缺失时打印中文指引（先建 `.venv`，再
    `pip install -e "./apps/api[dev]"`）并以 1 退出。
  - `spawn` 前台运行
    `python -m uvicorn app.main:app --app-dir apps/api --host 127.0.0.1 --port 8000 --no-access-log`，
    `cwd` 为仓库根，`stdio: "inherit"`，uvicorn 日志直接进 Playwright 输出。
  - 注入 `ZHUOJU_DATA_PACK_MANIFEST`（夹具 manifest 绝对路径）、`DATABASE_URL=`
    （**空字符串**）、`ZHUOJU_ENV=test`。空 `DATABASE_URL` 是关键：CI 里若带上真实
    或空的 PostgreSQL URL，API 会走数据库路径，空表返回零命中，测试仍然失败，
    但失败原因会从「没有 API」变成「没有数据」，更难排查。
  - 子进程自己退出时透传退出码；收到 SIGINT/SIGTERM 时转发给子进程，5 秒内
    未退出再 SIGKILL。
- 夹具只放少量诗句（含《詠柳》），让 e2e 快且确定；562k 真实语料的体积、检索
  质量与性能仍由数据管线测试与人工验收覆盖，不用 e2e 承担。

## 5. 前端可观察行为

- `useSimilarityCheck` 的不可用文案改为：「相似古句检查需要本机诗库索引：当前
  没有找到可用的资料包，因此不会用空结果冒充“没有相似句”。」
- `similarityErrorMessage` 先按 `ApiRequestError.code === "SIMILARITY_INDEX_UNAVAILABLE"`
  映射到上述文案；其余 503（例如代理先应答、没有应用错误码）仍映射到同一句
  缺失说明；5xx 保留原有「稍后重试」文案；其余错误行为不变。
- 相似结果必须带来源：e2e 断言结果行同时出现朝代「唐」、作者「賀知章」、篇名
  「詠柳」与来源 `palemoky/chinese-poetry@a905560`，并断言页面不出现「不可用」。

## 6. 回滚方式

- **配置回滚**：从 `playwright.config.ts` 的 `webServer` 数组里删掉 API 一项即可
  回到「只测前端壳」的旧行为；此时相似用例必须同步标记为需要 API，否则会重新
  出现 502 误红。
- **功能回滚**：索引构建失败时 `POST /v1/similarity` 仍返回 503
  `SIMILARITY_INDEX_UNAVAILABLE`，前端显示缺失说明而不是伪造空结果；不涉及数据
  迁移，也不改 manifest 或已发布数据包。
- **文案回滚**：只改 `useSimilarityCheck.ts` 的一处常量与对应测试断言。

## 7. 验收

1. API 侧索引与路由用例通过（含错误码 `SIMILARITY_INDEX_UNAVAILABLE`）。
2. `pnpm --filter @zhuoju/web exec vitest run src/features/editor/useSimilarityCheck.test.tsx`
   通过，覆盖错误码分支与新文案。
3. `pnpm test:e2e`：`local-similarity.spec.ts` 在真实 API 下通过，且不再出现
   由 502 引起的 console error。
4. `pnpm verify` 退出码 0。
5. 562,479 行合成目录基准（构建耗时、峰值 RSS、单次查询延迟）记入
   `docs/test-report.md`。

## 8. 本轮不做

- 索引的持久化/随包发布格式（先证明内存与延迟可接受）。
- PostgreSQL 片段倒排或 ICU trigram：`/v1/search` 排序仍依赖 `similarity()`，
  无 ICU 实例上中文分数恒为 0，这是既有问题，不在本轮范围。
- 长句改写的语义召回：仍是低置信、可漏召回的已知边界。
