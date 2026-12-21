# 琢句 V0.2 测试报告

## 2026-11-22 轻量诗词目录（P1-A）

- 目标：把随站点发布的诗词目录从 278,604,551 字节压到 50 MiB 以内，记录集与来源不变。
- 做法：新增列式编码 `materials-columns-v1`（来源/诗级元数据/句键唯一化），
  构建脚本与迁移脚本共用 `scripts/poetry_catalog.py` 单一编码器；
  Web 侧新增 `lib/data/materialColumns.ts` 展开，旧 `records` 载荷继续兼容。
- 结果：目录 278,604,551 → **49,756,197 字节（47.5 MiB）**；分片包 558,077,342 →
  329,228,988 字节；站点 `dist` 627 MB → **316 MB**；同时删除两个 legacy 单文件包
  目录（各约 47 MB）。
- 正确性：解码结果与 113 个诗词分片逐字段比对 2,002 条（含首尾），全部一致；
  `pnpm typecheck`、`pnpm lint`、`pnpm build` 通过。
- 自动化：`pnpm verify` 退出码 `0`；Web 61 个文件/336 通过；Python 160 通过 + 3 跳过；
  Playwright 27/27；本地搜索 P95 3.00 ms。
- 新测试：Web `materialColumns.test.ts`（11 条：展开、空格回退、列长/下标/等级校验）；
  Python `test_poetry_catalog.py`（9 条）与 `test_slim_poetry_catalog.py`（5 条：就地重建、
  幂等、dry-run、缺目录、非数组）。
- 设计文档：`docs/superpowers/specs/2026-11-22-lightweight-poetry-catalog-design.md`。
- 未完成：服务端本地相似回退（P1-B）仍需紧凑索引或 PostgreSQL；本轮未改 `/v1/similarity`。

## 2026-11-22 内测可用性收口（架构治理轮）

本轮目标不是加功能，而是让闸门重新真实全绿：修复扩充资料库那一轮遗留的"文档说通过、工作树其实红"的状态。

- `pnpm verify`：退出码 `0`，末行 `Full verification passed.`。
- lint / typecheck / 生产构建：通过；入口 JS 461.69kB（gzip 143.96kB），工作台 chunk 338.66kB。
- vendor：9 个文件、58 通过；Poetry core：7 个文件、58 通过；Web：60 个文件、325 通过。
- API 与数据脚本：146 通过、3 个 PostgreSQL 集成测试按原因跳过、1 条 Starlette 弃用警告。
- Playwright：27/27 通过；本地搜索 P95 3.09ms（10,000 条 fixture，50 次查询）。
- `verify_acceptance.py`：证据有效，结论仍为 `BLOCKED_EXTERNAL`。

本轮修复的**真实回归**（不是文档漂移）：

1. `MaterialCorpusRepository` 只认 legacy 单文件清单，读不懂 `sharded-v1`，导致 `/v1/data/manifest` 谎报不可用、服务端本地相似回退取不到材料路径。现在两套格式统一归一化为 `MaterialPack`，契约测试覆盖双格式、缺诗词目录与路径越界。
2. 内测启动器仍跑 `vite` 开发服务器，Service Worker 与离线预缓存不会注册。现在改为 `pnpm build` + `vite preview`，构建失败显式报错。

本轮修复的**证据链断裂**（测试没跟上产品）：

3. 建稿确认页主按钮文案在语境重构后变为"采用七绝建议，继续选择方向"，E2E 仍按旧文案查找 → 18 个用例超时。现在文案由 `formSuggestionPrimaryAction()` 单一来源生成，E2E 直接引用该函数。
4. 前端资料库的数量与版本断言写死 `90,108` 与 `2026.11.21.2`。现在由 `packExpectations.ts` 从随站点发布的 `latest.json` 推导；重型真实语料改由确定性分片夹具覆盖，重数据体量交给数据管线测试与人工验收。
5. 上下文侧栏出现三层嵌套 `<details>` 后，`locator("summary")` 命中 3 个元素触发 strict mode 失败。现在外层 `summary` 有独立 `data-testid`。

## 2026-11-22 V0.2 当前结果

- 分支：`refactor/v0.2-structure`
- 0.2 检查点：`9bf8a82`；结构优化在其后分阶段提交。
- `pnpm verify`：退出码 `0`（V0.2 核心功能完成后再次全量运行）。
- vendor：58 通过。
- Poetry core：55 通过。
- Web：48 个文件、254 通过。
- Beta launcher：4 通过。
- API 与数据脚本：109 通过、3 个 PostgreSQL 测试跳过、1 条 Starlette 弃用警告。
- Playwright：24/24 通过；其中包含首次安装后不额外在线刷新的离线重载。
- Lint、typecheck、Ruff、生产构建：通过。
- 初始入口 JS：491.62kB；工作台独立 chunk 333.72kB，构建不再触发大于 500kB 警告。
- 本地搜索 P95：3.40ms（10,000 条 fixture，50 次查询）。
- 验收证据结论：`BLOCKED_EXTERNAL`，原因是 0/300 人工核验典故和缺少真实 PostgreSQL/生产环境。

真实 Microsoft Edge 已完成整稿导入、正文编辑与自动保存、相似句切句重定向、来源标记、锁定、无诗体恢复、AI 未配置状态、草稿改名/删除确认、数据包下载启用、800px 只读和桌面恢复。详见 `docs/audit/2026-11-21-edge-manual-acceptance.md`。

后台 DeepSeek 配置完成后，真实 Edge 又完成了局部候选、候选采用、AI 后改写、三份初稿、单句采用、整体鉴赏、候选方向减少/恢复、刷新恢复、相似句复检和 PNG 生成。2026-11-22 又在空白七绝句和完整五绝项目上重复请求三类 AI 动作，局部候选、三份初稿和整体鉴赏均返回真实结果；实际 API 路径没有使用 mock。

Gate A 新增覆盖包括：

- 相似句结果绑定目标句和原句版本。
- 无诗体草稿可直接选择诗体继续写。
- 独立草稿库支持打开、改名和确认删除。
- 中文逗号/句号整稿解析与导入预览。
- 小种子输入不会被误报为失败诗句。
- 800px/390px 只读页显示标题和正文。
- 浏览器 `fetch` 绑定、数据包版本检查与启用。
- AI 配置在打开面板时提前检查和禁用。
- Service Worker 不拦截 `/v1/` 后台接口。
- 删除确认弹窗的初始焦点、Esc 取消和焦点恢复。
- 正文变化后旧局部候选、旧初稿和旧整体鉴赏失效。
- 草稿标题、摘要搜索、诗体/正文状态筛选和排序。
- 空稿中性格律提示与资料库显式样例入口。
- AI 已等待秒数、慢响应提示和设置返回路径。
- 删除弹窗 Tab/Shift+Tab 焦点陷阱。
- 模型空 JSON 自动重试、锁定候选拦截提示和 AI 单结果工作区。
- `CreationContext` 严格 Schema、旧项目兼容和深拷贝持久化。
- 一词种子即时上下文、关键方向问题、AI 三方向异步补充和起承转合/联次骨架。
- 本地古句与 AI 联想的来源分级、数量限制和去重。
- 工作台持久化上下文、可折叠展示和旧项目简报回退。
- 创作上下文进入局部候选、三份初稿和整体鉴赏，旧 API 自动降级。
- AI 针对种子生成具体问题，并保留用户抢先做出的答案和方向。
- 初稿采用后保留整组结果、标记采用版本、自动进入下一句、变化后仅标记过期。
- 正文阶段自动从种子推进到半稿/全篇，短句格律异常已修复。
- 90,108 条核心包与精确匹配优先，常见名篇可检索并自动标记导入来源。
- 字位 roving tabindex、方向键切换、Shift 扩展和 Enter/Space 快捷锁定。
- 回收站仓储接口已纳入 `ProjectRepositoryPort`，测试替身同步覆盖查看、恢复和永久删除，修复增量功能导致的 Web 类型检查断链。
- 工作台上下文改为桌面侧栏，简报、答疑和方向可编辑并持久化，AI 依据包含最新简报、诗体、韵书、锁定和来源。
- AI 候选支持按单字/短语/整句选区请求和局部采用；只有持久化成功后才显示“已采用”。
- 减少 AI 方向会按项目持久化并进入后续请求；结果标签切换不再丢失采用标记和方向过滤。
- 资料库支持离线繁简归一化、作者筛选、总数和分页加载；材料卡显示目标草稿并保留复制动作。
- 全篇相似检查按句分组，单句变化只让对应组过期，来源动作绑定到具体句 ID 和文本版本。
- 同 ID JSON 导入提供另存副本、替换前备份和取消；工作台可直接导出 TXT、完整 JSON 和 PNG。
- TXT/PNG 使用同一逐句来源档案，包含字符范围、作者篇名朝代、URL、检索时间和数据版本。
- 长段带标点白话现在识别为创作种子，不再显示“未导入指令或说明”。
- 新建草稿会记录当前资料包版本；CORS 已允许 `PUT`，跨域设置页可保存后台配置。
- 输入种子、等待 AI、回答方向、选中路线和骨架生成后的创建会话均可在刷新或误导航后恢复；成功进入工作台后清除旧会话。
- 正文写入、改体、改韵、撤销和快照恢复会更新正文版本；上下文明确显示“全局理解已同步 / 需同步”。
- 三份初稿和整体鉴赏只在用户点击后刷新全局理解基准；生成期间正文变化会丢弃旧响应。
- 生产构建生成 `sw-precache.json`，首次安装完成后无需额外在线刷新即可断网重载主页和核心交互。
- 数据包写入增加内容结构校验与完成标记；中断的半包不可启用，刷新设置页后会恢复已完成暂存版本。
- 资料库优先读取当前草稿记录的数据版本；历史版本不可用时显式提示并使用站点可用版本。
- 创建流程拆为 orchestration hook、首页、确认页和导入预览；工作台拆为持久化、文档操作、上下文侧栏和页面组合。
- AI 面板拆为请求编排 hook 与展示组件；草稿库拆为数据 hook、筛选、列表和回收站。
- API、存储和材料 manifest 边界统一，前端不再重复解析 envelope 或散落 localStorage key。
- 8 个未接线文件及其测试删除，8 个未使用运行时依赖移除；遥测移出 0.2。
- CSS 从 2721 行单文件拆为 9 个顺序明确的基础/页面域文件。
- 非首页路由懒加载，首次安装后的离线预缓存清单已包含所有 route chunk。

## 2026-11-22 扩充资料库定向结果

用户明确要求本轮不跑全量测试，因此没有运行 `pnpm test`、
`pnpm verify` 或整套 Playwright。

| 检查 | 结果 |
| --- | --- |
| `pnpm typecheck` | 通过；在 vendor 声明文件构建完成后再跑一次确认 |
| `pnpm lint` | 通过 |
| `pnpm build` | 通过；Web 生产构建成功 |
| 诗词/典故/分片/验收 Python 定向测试 | 43 passed |
| 设置页/DataPackService 定向 Vitest | 18 passed |
| 典故 UI/缓存加载定向 Vitest | 17 passed |
| 新增典故与离线 Playwright | 6 passed |
| `verify_allusions.py --strict` | 360 条，360 verified |
| sharded manifest check | 通过 |
| `verify_acceptance.py` | 证据有效，结论仍为 `BLOCKED_EXTERNAL` |

数据结果：

- 562,479 条唯一诗词材料，五言 306,579、七言 255,900。
- 360 条二级正式典故，314 个不同原典题名。
- 版本 `2026.11.22`：113 个诗词分片、4 个典故分片，总大小
  558,077,342 字节。
- `Werneror/Poetry` 33 个 CSV 与固定 commit 的 Git blob SHA-1 全部一致。

未完成验证：

- 全量 Vitest、全量 pytest、`pnpm verify`、完整 Playwright 与
  `verify_acceptance.py --require-accepted`。
- 真实 PostgreSQL、生产部署、10 人外部用户测试。
- 轻量诗词目录优化；当前目录约 266.0 MiB，与正文分片重复。

### 2026-11-22 真实 Edge 手动体验复测

通过 Codex 浏览器控制在真实 Edge 中完成：

- 诗词精确检索：简体“空山新雨后”能命中繁体底本中的“空山新雨后”。
- 诗词高频检索：`月` 显示 20 / 5,019，点击“继续加载”后变为 40 / 5,019。
- 诗句加入草稿、工作台展示、自动保存和刷新持久化正常。
- 典故列表加载 360 条；展开详情可看到原典引文和古典用例。
- 典故加入草稿原先会触发项目校验失败。根因是分片目录遗漏
  `sourceName/sourceUrl/sourceTier/dataVersion`；补充回归测试并修复目录生成后，
  加入和刷新恢复均通过。

本轮修复并复测：

- 典故列表增加 50 条一页的“继续加载”；实测 50 → 100 条。
- “查看更多典故”现在自动进入典故页并携带提炼后的主题词，实测进入
  `/library?tab=allusions&q=花`。
- 正式数据优先收录“庄周梦蝶”等常用典故，实测可检索、展开并加入草稿。
- “花朵”写作上下文由 0 条推荐变为 5 条，并展示花、水、雨等匹配原因。
- 资料库按实际数据量显示来源说明，不再声称没有正式典故。
- 诗词与典故版本不同时显示可见提示，并分别展示版本号。
- 详情来源链接改名为“查看数据源记录”，避免把结构化数据记录误称为古籍原页。
- 设置页已实际下载并启用 `2026.11.22`；资料库刷新后显示 562,479 条诗词、
  360 条典故，并显示“已安装离线数据包”。
- 修复分片包离线加载器只识别旧 `materials.json` 的问题；现在会优先从
  Cache Storage 读取分片诗词目录，不再回退到在线接口。

## 2026-11-17 历史结论

- 日期：2026-11-17
- 分支：`feat/v1-zhuoju`
- 被测基线：`2200857`
- 本地可执行面：通过
- 最终发布结论：`BLOCKED_EXTERNAL`

浏览器主流程、单元测试、类型检查、构建、本地离线闭环、可访问性和本地搜索性能均已通过。正式 300 条典故、离线数据包、真实 PostgreSQL 集成、线上部署和真实用户测试仍未完成，因此不能标记 `SELF_ACCEPTED`。

## 环境

- Windows 10/11 工作区
- Node.js 22
- pnpm 12.4.2
- Python 3.13
- Chrome（本机安装，Playwright 未批量下载浏览器）
- PostgreSQL 集成环境：未提供 `TEST_DATABASE_URL`
- 真实后台 DeepSeek：已在 Web 设置页配置，真实 Edge 请求成功；Key 不进入浏览器存储、报告或测试夹具

## 命令矩阵

| 命令 | 退出码 | 结果 |
| --- | ---: | --- |
| `pnpm lint` | 0 | vendor、Core、Web 和根工作区通过 |
| `pnpm typecheck` | 0 | 三个 TypeScript 工作区通过 |
| `pnpm test -- --run` | 0 | vendor 58、Core 41、Web 85，共 184 通过 |
| `pnpm build` | 0 | vendor、Core、Web 构建通过；保留 bundle 大小警告 |
| `.\.venv\Scripts\python -m ruff check apps/api scripts` | 0 | 通过 |
| `.\.venv\Scripts\python -m pytest apps/api/tests scripts/tests -q` | 0 | 86 通过，3 个 PostgreSQL 测试按明确原因跳过 |
| `pnpm test:e2e` | 0 | Playwright 15/15 通过 |
| `.\.venv\Scripts\python scripts\verify_acceptance.py` | 0 | 验收证据与 `BLOCKED_EXTERNAL` 结论一致 |
| `.\.venv\Scripts\python scripts\verify_acceptance.py --require-accepted` | 1 | 按预期拒绝未完成的正式发布 |
| `pnpm verify` | 0 | 全量顺序验收与发布证据检查通过 |

## 浏览器覆盖

| 场景 | 证据 |
| --- | --- |
| 题意 → 可编辑创作简报 → 七绝 | `home-to-poem.spec.ts` |
| Web 设置页一次配置并修改 DeepSeek Key/模型 | `deepseek-settings.spec.ts` |
| 单句起笔 → 所选诗体第一句 | `line-to-poem.spec.ts` |
| 正式材料缺失 → 不伪造卡片；DeepSeek 官方搜索返回待核实网页 | `material-to-poem.spec.ts` |
| 整稿导入 → 改体预览 → 确认应用 | `import-and-form-change.spec.ts` |
| 原创 + 明示集句 + 化用 + AI 来源并存 | `mixed-provenance.spec.ts` |
| 无浏览器 Key、无网络仍可编辑 | `no-key-offline.spec.ts` |
| 相似度只在点击后请求，可标为集句 | `similarity-and-export.spec.ts` |
| 后台 DeepSeek 三候选/三初稿显式采用，失败不改稿 | `byok-ai-flow.spec.ts` |
| 离线壳、刷新、检索、格律、TXT/JSON | `offline.spec.ts` |
| PNG 来源与 AI 声明 | `export.spec.ts` |
| 390×844 只读 | `workspace.a11y.spec.ts` |

自动化 Playwright 请求使用 mock DeepSeek API；真实 Edge 手工验收另行使用本地后台配置的 DeepSeek。没有向其他搜索供应商或腾讯云发送测试数据。

## 可访问性

使用 `@axe-core/playwright` 检查首页和工作台：

- critical：0
- serious：0
- 主导航、表单标签、按钮名称和错误状态均可由可访问角色定位。
- 390×844 跳转只读页，并显示明确原因。

## 性能

本地搜索使用 10,000 条固定 fixture，加载一次索引，执行 50 次查询：

- 查询类型：关键词、五言/七言过滤、作者、朝代、组合过滤。
- P95：`9.83–10.31ms`。
- 门槛：`<300ms`。
- 该结果只代表纯 `LocalSearchEngine`，不代表 PostgreSQL 服务端检索。

构建产物主 Web chunk 约 776kB，仍有 Vite 大于 500kB 的警告；没有阻塞本轮功能验收，已列入 K5 残余风险。

## 视觉证据

- `artifacts/visual/workspace-1440x900.png`：可编辑，无横向溢出。
- `artifacts/visual/workspace-1024x768.png`：可编辑，无横向溢出。
- `artifacts/visual/workspace-390x844.png`：只读提示清楚。

截图保持 gitignored，仅生成上述三张必要图片，未做批量素材下载。

## 未运行项

- 3 个 PostgreSQL 集成测试：缺少 `TEST_DATABASE_URL`。
- 真实 pgvector/pg_trgm 查询质量与延迟。
- 腾讯云镜像部署、公网访问和线上 smoke test。
- 真实 DeepSeek 模型的长期输出质量、Search API 质量、计费、限额和地区网络稳定性。
- 真实用户测试 7/10 目标。
- 正式 300 条典故和真实离线 manifest/数据包。

## 事实与许可复核

- `data/sources.lock.json` 的五个固定来源均在 `THIRD_PARTY_NOTICES.md` 中记录 repository 和 commit。
- 未许可的 `rococostudio/Allusion_detection` 未进入正式数据锁。
- 正式来源只允许 `primary` 或 `secondary`；AI 联想与 AI 摘要不得进入正式证据层。
- `primary` 记录必须有原文、来源名、HTTP(S) URL、核对时间和 64 位小写 SHA-256。
- 2026-11-17 当时正式典故为 0 条，因此不会把空数据或 fixture 冒充发布数据；当前已有 360 条二级 `verified` 典故，人工纸本核验仍为 0 条（见 `docs/data-provenance.md`）。

## 2026-11-22 PostgreSQL 集成验证（便携实例）

本机没有 Docker、没有 PostgreSQL 服务，也没有管理员权限；Docker Desktop 的
下载域名在本机被解析到不可信地址（`desktop.docker.com` → 205.164.50.x，
TLS 根证书校验失败），`winget install` 因此报 `InternetOpenUrl() failed` 而中止。
改用 conda-forge 的便携二进制在用户目录内直接跑一个临时实例，取得真实证据。

## 环境

- PostgreSQL **16.16**、pg_trgm **1.6**、pgvector **0.8.6**，端口 `5433`。
- 来源：conda-forge 的 win-64 包（`postgresql`、`libpq`、`openssl`、`krb5`、
  `libxml2-16`、`libzlib`、`libiconv`、`vc14_runtime`、`ucrt`、`pgvector`），
  解压到同一个前缀后 `initdb`，不安装 Windows 服务、不写注册表。
- 复现脚本：`scripts/portable_postgres.py`（开发者工具，不进入产品与启动器）。
  注意：`initdb` 不接受含中文的数据目录路径（会以 GBK 字节写入 UTF-8 库导致
  `invalid byte sequence`），前缀与数据目录必须是纯 ASCII 路径。

## 结果

干净库上跑全部集成测试：

```
DATABASE_URL=postgresql+psycopg://zhuoju@127.0.0.1:5433/zhuoju_ci
TEST_DATABASE_URL=$DATABASE_URL
python -m pytest apps/api/tests/integration -q
→ 5 passed in 0.77s
```

| 测试 | 覆盖 |
|---|---|
| `test_postgres_schema.py` | `CREATE EXTENSION pg_trgm/vector`、`metadata.create_all`、六张表齐备 |
| `test_search_postgres.py`（3 条） | 真实库上的检索 SQL、字段完整性、标题/作者命中、ASCII 三元组打分与排序 |
| `test_similarity_postgres.py` | pg_trgm 查询路径可执行；另有 `test_cjk_trigrams_are_available` 以 `xfail(strict=True)` 守住中文三元组能力 |

## 真实数据导入

`scripts/import_poetry_pack.py` 把轻量目录解码后批量写入：**136,304 首诗、
562,479 行、3 个来源数据集，44.9 秒**（embedding 留空，vector 属任务 18）。
`/v1/similarity` 因此不再返回 503，而是走真实数据库。

## 发现的两个真实缺陷

1. **`/v1/search` 500**：SQL 返回 `lineLength`，但 `SearchResultItem` 没有该字段
   且 `extra="forbid"` → `ValidationError`。已补字段，并把只断言
   `isinstance(list)` 的集成测试改成断言字段与真实命中。
2. **中文 trigram 不可用**：本机便携实例以 C locale 初始化且构建不含 ICU，
   `show_trgm('空山新雨后') = []`、`similarity(...) = 0.0`，而 ASCII 正常
   （0.7857）。这意味着当前实例上中文相似度拿不到候选。官方 Windows 安装包与
   `pgvector` 容器带 ICU，需要在那种实例上复验。

## 影响（对上一版本结论的更正）

- 任务 **17 保持 PASS**（扩展与建表在真实库上验证）。
- 任务 **20 先退回 `BLOCKED_EXTERNAL`**（先前 `PASS` 只证明 SQL 能跑），随后
  改为片段候选后在真实库上重新取得证据，现已回到 `PASS`（见下节）。
- 任务 **18 保持 `BLOCKED_EXTERNAL`**：外部环境已具备，但向量生成与
  `degraded` 降级仍未实现。
- 新增 `test_cjk_trigrams_are_available`：当前环境 `xfailed`（C locale 无 ICU），
  在 ICU 实例上会 XPASS 并失败，强制删除标记——把"环境不满足"变成显式信号。

## 2026-11-22 中文相似度改为片段候选（不依赖 pg_trgm）

pg_trgm 在 C locale 的 UTF-8 集群上不处理 CJK，因此候选选择改为：

1. 把查询规范化为简体并取最多 6 个 2 字片段 + 整串；
2. SQL 用 `line_text LIKE ANY(:fragments)`（标题/作者同样匹配）取候选池
   （上限 2000 行）；
3. Python 分类器对候选做繁简归一后分级：`exact` / `one_char` / `high` /
   `thematic`，按分数排序截断。

真实 562k 语料实测：

| 查询 | 结果 | 耗时 |
|---|---|---:|
| `空山新雨后` | `exact` 命中《山居秋暝》王维 1.0，另含 `one_char`/`thematic` 候选 | 0.47s |
| `秋色满江天欲暮` | `thematic` 0.67 / 0.5 等候选 | 0.35s |

集成测试从 5 条增至 **8 条**并通过：片段切分、中文繁简 `exact`、单字差异
`one_char`、无关句不命中。移除 `test_cjk_trigrams_are_available` 的 xfail 守卫，
因为相似度已不再依赖该能力。

剩余：`/v1/search` 的排序分数仍取自 `similarity()`（无 ICU 时为 0，只按 id 兜底）；
片段候选是全表扫描，索引化（片段倒排表）是后续性能项。

## 2026-11-22 真实浏览器验收与交互修复

用本机 Chrome（非 mock、非 jsdom）连真实后端与 562k 行数据库，以"未配置 Key 的新用户"身份完整走了一遍：首页 → 简报 → 工作台 → 格律 → 相似句检查 → AI 面板 → 资料库 → 设置 → 导出。

### 通过

- 相似句检查命中真实语料：`空山新雨后` → 完全一致《山居秋暝》王维 100%；非逐字一致时"标为明示集句"被禁用并提示只能标为化用。
- 资料库显示"已加载 562,479 条诗词材料 / 数据版本 2026.11.22"。
- 导出弹窗的逐句来源档案包含句号、朝代·作者·篇名、来源层级、URL、检索时间、原文与数据版本。
- AI 未配置时面板明确提示并禁用三个动作按钮。

### 发现并修复

| 问题 | 修复 | 证据 |
| --- | --- | --- |
| 相似结果没有整体关闭入口：Esc、点击空白都无效，7 条命中要点 7 次"保留原创"才退出 | 两个视图都加"关闭检查结果" | `SimilarityDialog` / `PoemSimilarityReport` 新增 `onClose`，工作台接 `similarity.invalidate()`；组件测试各 +1 |
| 未配置 Key 时仍请求 `/v1/brief`，控制台出现 503 且界面不解释 | 先查 `/v1/assistant/config`，`configured === false` 时不发请求，并提示"AI 尚未配置：以下为本地理解与本地方向…" | 真实浏览器复核：提示出现、`/v1/brief` 调用次数 **0**（修复前 1 次 + 503） |
| 资料库只让用户"去设置页手动安装"，但包已随站点提供 | 资料库直接给"安装离线数据包"按钮（下载 → 校验 → 启用），失败提示保留旧版本 | 按钮出现；未安装状态隐藏；LibraryPage 测试 +2 |

### 仍然存在

- 相似结果的"同题材 60%"与"只改一到两个字 60%"分数重合，强弱不易判断。
- 环境陷阱：一个遗留的 API 进程（占用 8000）带着旧的运行时配置，会把 `configured` 报成 true 并让 AI 请求 503，排查时极易误判；内测启动器遇到端口占用只会提示"只启动了一半"。

## 2026-12-08 本地相似索引（P1-B）与 e2e 真实 API（Issue #1）

`POST /v1/similarity` 的“无 PostgreSQL 即 503”路径改为真实本地索引：服务端从
`materials-columns-v1` 列式目录构建紧凑 bigram 倒排索引，沿用与 PostgreSQL 路径
同一套相似分级规则；Playwright 也不再只起前端，而是通过
`scripts/start_e2e_api.mjs` 启动真实 API。这样 `local-similarity` 用例、以及
`home-to-poem` / `library-allusions` / `material-to-poem` 里被 `collectPageErrors`
捕获的 502 才有同一个正确前提。

改动：

- 新增 `apps/api/app/services/poetry_catalog.py`：`materials-columns-v1` 的紧凑
  解码（列数组 + `array` 下标列，不展开 562k 个 dict），与
  `scripts/poetry_catalog.decode_poetry_catalog` 做交叉校验测试防漂移。
- 新增 `apps/api/app/services/local_similarity_index.py`：CSR bigram 倒排
  （`codes/offsets/postings`），候选检索与排序沿用同一套分级规则。
- `apps/api/app/services/similarity_service.py`：列式 / 旧 `materials.json` /
  `{"records":[...]}` 三种载荷统一入口，删除 `sharded-v1` 直接 503；索引构建与
  检索走 `run_in_threadpool`，首次构建加锁串行化，避免 6 s 级构建卡住事件循环或
  被并发首请求重复执行。
- `apps/api/app/services/material_corpus.py`：`load_materials()` 支持列式；
  新增 `ZHUOJU_DATA_PACK_MANIFEST` 覆盖。
- `apps/api/app/main.py`：`SimilarityUnavailableError` → 503
  `SIMILARITY_INDEX_UNAVAILABLE`，日志只记 requestId，不含诗句。
- 新增 `scripts/start_e2e_api.mjs`：解析 `.venv` Python（缺失时中文提示并退出 1），
  前台运行 uvicorn `127.0.0.1:8000`，注入
  `ZHUOJU_DATA_PACK_MANIFEST=apps/api/tests/fixtures/poetry-pack/latest.json`、
  `DATABASE_URL=`（空字符串）、`ZHUOJU_ENV=test`，透传退出码，SIGINT/SIGTERM 转发给
  子进程。
- `playwright.config.ts`：`webServer` 改为数组（4173 前端 + 8000 API，
  健康检查 `/health`，60 s 超时）；API 不复用已有进程，避免本地遗留的
  `pnpm beta` 用另一份工作树回答请求。**跑 e2e 前必须先停掉内测版**，否则 8000
  被占用会直接报错（这是有意的：宁愿失败也不要对着旧进程假通过）。
- `apps/api/app/services/material_corpus.py`：修正分片包的内容根目录。分片包把文件
  发布在 `<manifest 目录>/<version>/` 下（与浏览器请求 `/data-packs/<version>/…`
  一致），此前 `get_material_path()` 少拼了版本段，装上真实数据包后仍会报
  “未安装本地诗词资料包”。夹具目录也随之改为 `poetry-pack/test-2026.12.08/…`。
- `apps/web/src/features/editor/useSimilarityCheck.ts`：`SIMILARITY_INDEX_UNAVAILABLE`
  时直接展示后端给出的具体原因（缺包 / 目录为空 / 格式非法），无该错误码的 503
  才用通用“暂时不可用”，不再把所有 503 都说成缺资料包。
- `apps/web/tests/e2e/local-similarity.spec.ts`：追加来源断言（唐 / 賀知章 / 詠柳 /
  `palemoky/chinese-poetry@a905560`）与“不出现不可用文案”断言。
- 设计文档：`docs/superpowers/specs/2026-12-08-local-similarity-index-design.md`。

本轮实际执行的命令：

| 命令 | 退出码 | 结果 |
| --- | ---: | --- |
| `pnpm --filter @zhuoju/web exec vitest run src/features/editor/useSimilarityCheck.test.tsx` | 0 | 1 文件 / **8 通过**（含错误码分支、后端原因透传与新文案） |
| `pnpm --filter @zhuoju/web test` | 0 | **64 文件 / 374 通过** |
| `pnpm --filter @zhuoju/web exec tsc --noEmit` | 0 | 通过 |
| `pnpm --filter @zhuoju/web exec eslint <3 个改动文件>` | 0 | 通过 |
| `pnpm exec playwright test --config playwright.config.ts` | 0 | **39 用例全部通过（2.0 min）**，含此前失败的 4 条 |
| `.venv\Scripts\python -m pytest apps/api/tests scripts/tests -q` | 0 | **206 passed, 8 skipped**（8 条为需 PostgreSQL 的 integration） |
| `.venv\Scripts\python -m ruff check apps/api scripts` | 0 | All checks passed |
| `pnpm lint` / `pnpm typecheck` / `pnpm build` | 0 | 通过 |
| `node scripts/start_e2e_api.mjs` | — | `/health` 就绪；`POST /v1/similarity` 返回 HTTP 200 |
| 同一脚本指向不存在的项目根 / 改错 manifest 路径 | 1 | 分别打印“缺少 Python 虚拟环境”“缺少 e2e 诗词资料包 manifest”中文指引后退出 1 |
| 同一脚本替换子进程为 `node -e "process.exit(7)"` | 7 | 子进程退出码被原样透传 |

真实 e2e 证据（`pnpm exec playwright test --config playwright.config.ts`）：

```
ok  18 apps/web/tests/e2e/home-to-poem.spec.ts:5:1 › turns a theme brief into an editable seven-character poem (2.1s)
ok  20 apps/web/tests/e2e/library-allusions.spec.ts:10:1 › searches an allusion, adds it to context, and restores it after reload (3.5s)
ok  27 apps/web/tests/e2e/local-similarity.spec.ts:4:1 › checks similarity against the installed local poetry corpus (2.2s)
ok  28 apps/web/tests/e2e/material-to-poem.spec.ts:7:1 › loads local poetry materials and keeps web evidence separate (3.4s)
...
39 passed (2.0m)
```

其中 18 / 20 / 28 此前红在 `/v1/similarity` 的代理 502（`collectPageErrors` 捕获），
27 红在结果对话框不出现；现在四条在同一轮真实 API + 夹具包下同时通过。Playwright
退出后 8000 / 4173 端口均已释放，没有残留 uvicorn。

接口层直接验证（启动脚本单跑）：

```
POST /v1/similarity {"text":"二月春风似剪刀","limit":8}
→ HTTP 200，1 条 exact 命中
  lineText=二月春風似剪刀，title=詠柳，author=賀知章，dynasty=唐
  sourceName=palemoky/chinese-poetry@a905560
```

## 562,479 行规模的实测（合成列式目录）

仓库不包含 47.5 MiB 真实数据包，因此用 `scripts/poetry_catalog.encode_poetry_catalog`
合成 562,479 行、7 言的列式目录（24,166,940 字节，1,000 行基料循环），在独立进程测量，
3 轮取中位：

| 指标 | 结果 |
| --- | ---: |
| `json.loads` + `decode_columnar_catalog` | 约 0.34 s |
| `CatalogSimilarityIndex` 构建 | 约 5.8 s |
| decode + build | **约 6.1 s**（对照：逐行 OpenCC 版本 23.0 s） |
| 进程峰值 RSS | **约 205 MB** |
| 单次查询（`二月春风似剪刀`，5 次中位） | **约 107 ms** |

偏差方向：循环语料让 bigram 词表偏小、postings 偏密，所以 RSS 是真实包的**下界**、
查询延迟是**上界**；真实 47.5 MiB 包的首调构建预计更慢、常驻更高。这些限制已写入
`docs/known-limitations.md`。

## 真实数据包安装验证（2026-12-08）

本机按 `docs/data-provenance.md` 的恢复步骤重建了完整语料，并装到
`apps/web/public/data-packs/2026.11.22/`（314 MiB，119 个文件）：

| 步骤 | 结果 |
| --- | ---: |
| 30 个 palemoky 固定文件 | 13.2 MB，逐文件 SHA-256 全部匹配 |
| 33 个 Werneror CSV | 227.3 MB，逐文件 SHA-256 全部匹配 |
| `build_local_poetry_library` 产物 | **562,479 条**，278,604,540 字节 |
| `build_sharded_pack` 产物 | 113 + 4 分片，**329,228,988 字节** |

重建后的诗词目录与每个分片的 SHA-256、记录数、大小均与已提交的
`apps/web/public/data-packs/latest.json` 完全一致，因此没有改动该 manifest。

装包后的端到端验证（真实语料、真实浏览器）：

| 项 | 结果 |
| --- | --- |
| `GET /data-packs/2026.11.22/catalogs/poetry.json` | 200，49,756,197 字节 |
| `POST /v1/similarity`（冷启动，含建索引） | 200，**11.1 s**，命中《詠柳》exact |
| 同一请求再跑 3 次 | 200，**50–68 ms** |
| 资料库页面 | “已加载 **562,479** 条诗词材料”，数据版本 2026.11.22，典故 360 条 |
| 相似结果卡片 | 唐 · 賀知章 · 詠柳 · palemoky/chinese-poetry@a905560ff065 |

已知遗留（本次未改）：输入简体、命中繁体原句时，后端判为 `exact`，但前端按原文
逐字比较会同时显示“原文不完全一致，只能标为化用”并禁用“标为明示集句”——
即 `docs/audit/2026-11-22-data-settings-export-completeness.md` 记录的 SIM-03。

## 独立审查记录

本轮由未参与实现的审查方对照 Issue #1 的验收标准复核 `6788692..HEAD`，可复述的结论：

- **无阻断级缺陷**。CSR 构建用 30 组随机语料与朴素 dict 对拍，`codes/offsets/postings`
  完全一致；200 条随机查询的候选计数、排序、`level/score/id` 与旧
  `LocalPoetrySimilarityIndex` 完全一致；列式解码与 `scripts/poetry_catalog` 的参考实现
  在 200 个随机合法 payload 上全等，变异载荷按契约被拒。
- **应修 2 条，均已修**：①首次构建在事件循环上执行（改为线程池 + 首次构建加锁）；
  ②前端把所有 503 都说成“缺资料包”（改为 `SIMILARITY_INDEX_UNAVAILABLE` 时展示后端
  具体原因，其余 503 用通用文案）。另按要求把 e2e 的 API server 改为不复用已有进程，
  并让两个 503 用例不再依赖“仓库默认位置没有资料包”这一机器状态。
- **审查方未复跑**全量 Playwright 与 `pnpm verify`，这两项由实现方在本机执行（见上表）；
  审查方两次全量 web 单测分别得到 372/374 与 373/374，失败为 `WorkspacePage.test.tsx`
  的相似句用例超时（单跑 452 ms 通过），判断为本机并发负载抖动，需在 CI 干净负载下复核。

## 意象相近（P1-C，2026-12-09）

在字面查重之外新增 `POST /v1/imagery` 与工作台「意象相近」入口：按人工意象词表召回
写同类意象的前人句子，并给出共同意象；AI 复核为可选层，需用户自己的 Key。

实现要点：

- 词表 217 条（天象 30、山水 23、草木 25、禽鸟 16、器用 26、建筑 17、人事 26、
  时令 24、色彩 6、声音 24），19 个单字词限定在白名单内，16 个别名。
- 索引与字面查重共用同一份 `CatalogSource`（解码目录 + 归一化文本只做一次）。
- 打分 `w(t)=ln((N+1)/(df(t)+1))+1`，按查询词权重归一，叠加多类别与同基调加成；
  单共享词需 `df ≤ N/5000`（夹具等小语料低于 5000 行时下限为 1）才放行。
- 同一首诗最多 2 句；结果面板只读，不含集句/化用按钮；AI 结论标注「AI 判断」。

实测（真实包 562,479 行 / 49.7 MB）：

| 指标 | 结果 |
| --- | ---: |
| 解码 + 归一化（与字面查重共享，只做一次） | 2.3–6.8 s（受负载与 OS 缓存影响） |
| 意象索引构建 | **1.13 s（热）/ 2.63 s（干净进程）** |
| postings | **160,684 条 = 0.61 MiB** |
| 索引增量内存 | 0.7 MB（tracemalloc）/ 1.0 MB（RSS 差） |
| 查询「江天暮雪压孤篷」 | **4–8 ms**，6 条命中 |
| 查询高频单字「雪/月」 | 5–14 ms，0 命中（宁缺毋滥） |

测试：

| 命令 | 结果 |
| --- | --- |
| `.venv\Scripts\python -m pytest apps/api/tests scripts/tests -q` | **242 passed / 8 skipped** |
| `.venv\Scripts\python -m ruff check apps/api scripts` | All checks passed |
| `pnpm test -- --run`（web） | 66 文件 / **392 通过** |
| `pnpm typecheck` / `pnpm lint` / `pnpm build` | 均通过 |
| `pnpm exec playwright test --config playwright.config.ts` | **40 passed（2.3 min）**，含新增 `imagery-similarity.spec.ts` |

已知取舍（已写入 `docs/known-limitations.md`）：全量语料上「江天暮雪压孤篷」返回共享
「江天+雪」的句子（含释德洪《宋迪作八境绝妙…江天暮雪》），柳宗元《江雪》只共享「雪」一个词表意象，
按阈值排在前 6 之外；夹具包（14 行）上则稳定命中《江雪》，作为回归基线。

## 2026-12-21 P1-C 独立复核与收口

独立审查方（未参与实现）复核 `6842bc4..3ead09e`：无阻断级缺陷；3 项应修
与 4 项小问题已修并由新测试固定：

- “同一首诗最多 2 句”原按 `poem_positions` 分组，而它按 (title, author, dynasty,
  source) 归并；实测 562k 语料有 27,704 个位置合并了多首同题作品、涉及 271,436 行。
  现按 material id 前缀（`key_positions`）区分诗篇；无前缀 id 退回元数据组。
- 模型给出空 `judgements` 或全部未知 id 时，原先仍报 `ai.status="applied"`；
  现报 `failed`，不再谎称重排。`useAi=true` 时先取前 12 条候选交模型
  （此前 `limit=6` 让 `AI_CANDIDATE_LIMIT` 形同虚设）；词表无候选时不调用模型。
- 并发冷启动 `/v1/similarity` 与 `/v1/imagery` 会两次解码目录：`load_default_catalog`
  原先的 `lru_cache` 不合并并发 miss。现加双检锁单飞，补双线程屏障测试。

其余：无候选时不显示「让 AI 复核意境」；AI 复核等待中保留旧词表结果、传输失败后
恢复该结果并标 `ai.status="failed"`；`imagery.md` 写明 `line`/`candidates` 是数据不是指令；
订正真实命中出处为释德洪《宋迪作八境绝妙…江天暮雪》；架构总览补充 `useAiConfiguration`
与 `useImageryCheck`。

验证（2026-12-21）：

| 命令 | 结果 |
| --- | --- |
| `.venv\Scripts\python -m pytest apps/api/tests scripts/tests -q` | **252 passed / 8 skipped** |
| `.venv\Scripts\python -m ruff check apps/api scripts` | All checks passed |
| `pnpm test -- --run` | web 66 文件 / **395 通过**，core 58，vendor 58 |
| `pnpm typecheck` / `pnpm lint` / `pnpm build` | 通过 |
| `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/verify.ps1` | **exit 0，Full verification passed**；Playwright 40 passed，验收结论 BLOCKED_EXTERNAL |

环境注记：`E:\package.json` 有一份 2026-12-08 留下的 DSH 插件包碎片（非法 JSON，2225 字节），
vendor vitest 的 esbuild 向上查找 package.json 时会读到它并失败。已把它改名为
`E:\package.json.dsh-commands-stray.bak` 隔离（未删除），`pnpm verify` 才能全量通过。

## 仍未运行

- PostgreSQL integration 用例（8 条）：本机没有测试数据库，标记为 skipped。

## 2026-12-21 宽屏上下文弹窗被遮挡修复

截图复现：宽屏（≥1180px）下 `.workspace-context-slot` 是 `position: sticky`，会形成独立的
层叠上下文；其中的 `.context-dialog-backdrop` 即使 `z-index:80`，仍被编辑列里 `z-index:2`
的诗稿框与操作按钮盖住。修复：在该媒体查询内给 `:has(.context-dialog-backdrop)` 的 sticky
slot 临时 `z-index:90`，仅弹窗打开时生效。

回归测试：`brief-context-evolution.spec.ts` 在 1440×1000 打开「补充理解并更新」后，用
`elementFromPoint` 扫描对话框可见区域的网格，任一采样点不能命中对话框外的元素。修复前该
断言失败（命中底层「格律详情」按钮），修复后通过。

## 2026-12-21 「查重与意象」统一模块

工作台原来并排的「相似古句检查」「全篇相似检查」「意象相近」三个按钮合并为
「查重与意象」section（`CheckModule`）：

- 标题 + 说明 + 同一组三个方式按钮（当前句查重 / 全篇查重 / 意象相近），`aria-pressed`
  标记当前方式，loading 时整组禁用并 `aria-busy`。
- 下面只显示当前方式的说明、状态和结果：字面相似仍可标为集句/化用，意象相近仍为只读
  且写明「不是文献命中」。
- 点选方式即开始相应检查；三个原 API、hooks 与结果面板不变。
- 新组件 `CheckModule.tsx` 只负责展示；状态仍在 `WorkspacePage` 与两个 hook。
- 测试：新增 `CheckModule.test.tsx`（3 例）和 WorkspacePage 的模式切换集成测试；
  相关单测与 e2e 的按钮标签改为「当前句查重」「全篇查重」「意象相近」。

验证（2026-12-21）：`pnpm verify` exit 0；web 67 文件 / 399 通过，Python 252 passed /
8 skipped，Playwright 40 passed。样式沿用现有设计 token、字体、纸色和细边框，不引入
新配色或新视觉体系。随后把上方「诗体与资料」也改为同样的纸色卡片、衬线标题和说明行，
与「查重与意象」模块对齐；只改外观，不改功能。随后把「目标诗体」「预览改体」「目标韵书」
「预览改韵」四个控件也改成同一套四列选项卡片（粗体标题 + 小字说明、同样的边框圆角纸色）；
选择器和按钮功能不变，选择器标签与按钮 accessible name 带上说明文字后同步更新了 e2e 选择器。
