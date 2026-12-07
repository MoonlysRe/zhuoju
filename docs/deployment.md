# 部署计划

## 生产拓扑

1. React PWA 静态文件部署到腾讯云静态站点或 COS。
2. FastAPI 镜像部署到云托管/Serverless 容器。
3. 公共索引使用 PostgreSQL 16 + pgvector。
4. 前端通过 HTTPS 调用 API；CORS 只允许配置的临时域名。

## 本地/CI 已验证

- `pnpm install --frozen-lockfile`
- lint、typecheck、单元测试、构建
- Python Ruff/pytest
- Playwright 离线与 BYOK mock 流程
- Alembic 离线 SQL

## 需要云账号

- 腾讯云 Secret ID/Key
- 托管环境 ID
- 数据库 URL
- 对象存储/静态站点配置
- CORS 实际临时域名
- `DEEPSEEK_API_KEY`

本地开发可在 Web 设置页填写 DeepSeek Key。生产环境默认禁用未认证的 Web Key 写入，应通过云密钥管理或托管环境变量注入：

- `DEEPSEEK_API_KEY`：必填，禁止写入仓库或镜像。
- `DEEPSEEK_BASE_URL`：默认 `https://api.deepseek.com`。
- `DEEPSEEK_MODEL`：默认 `deepseek-flash`。

如确认生产环境具备独立管理员访问控制，可显式设置 `ZHUOJU_ALLOW_WEB_AI_SETTINGS=true` 开启 Web 写入。

公开试用可在独立后端设置 `ZHUOJU_VISITOR_AI=true`，并保持 `ZHUOJU_ALLOW_WEB_AI_SETTINGS=false`。通过同一 HTTPS 域名转发前端和 API，并保留原始 Host。访客可在设置中填写自己的 Key，配置仅保存在当前后端进程内存中，有效期两小时。部署单个 API 进程，重启后访客需重新填写。

搜索使用 `POST /v1/tools/search`，按成功请求计费；部署前需确认 DeepSeek 账户余额与 QPS。

缺少这些资源时，线上部署和 smoke test 必须标记 `BLOCKED_EXTERNAL`。

## Docker

```powershell
docker build -f apps/api/Dockerfile -t zhuoju-api apps/api
```

容器以非 root 用户运行。

## 安全

- 真实 Secret 不提交、不写入镜像、不放进前端构建。
- AI 和搜索固定调用 DeepSeek 官方 HTTPS 地址。
- 生产错误不返回堆栈。
- API/前端日志不包含诗稿、查询、提示或 Key。

## 当前阻塞

当前环境没有 Docker、腾讯云凭据或托管 PostgreSQL，因此没有执行真实部署。

## 本地 PostgreSQL 验证（无 Docker / 无管理员权限）

正式环境仍使用托管 PostgreSQL 16 + pgvector。若只是想跑
`apps/api/tests/integration`，可以在用户目录内起一个临时实例，不装服务、不改注册表：

1. 取一个**纯 ASCII** 且可写的位置作为前缀与数据目录。`initdb` 不接受含中文的
   数据目录路径（会以 GBK 字节写入 UTF-8 集群，报 `invalid byte sequence`）。
2. 用 `scripts/portable_postgres.py setup --prefix <ascii> --data <ascii>` 下载
   conda-forge 的 `postgresql`/`libpq`/`openssl`/`krb5`/`libxml2-16`/`libzlib`/
   `libiconv`/`vc14_runtime`/`ucrt`/`pgvector` 并完成 `initdb`。
3. `start` / `status` / `stop` 分别启动、查看和停止；脚本会创建 `zhuoju_test`
   并启用 `pg_trgm` 与 `vector`。
4. 运行：

```powershell
$env:DATABASE_URL="postgresql+psycopg://zhuoju@127.0.0.1:5433/zhuoju_test"
$env:TEST_DATABASE_URL=$env:DATABASE_URL
.\.venv\Scripts\python -m pytest apps/api/tests/integration -q
```

注意：schema 集成测试使用 `checkfirst=False`，同一实例重复运行前需要
`DROP DATABASE zhuoju_test WITH (FORCE)` 后重建。该实例仅用于取证，
不参与内测启动器，也不作为产品部署形态。

### 中文检索对 locale 的硬要求

pg_trgm 只对"数据库 locale 认为是字母"的字符生成三元组。在 Windows 上：

- 纯 C locale + UTF-8 编码的构建**不生成 CJK 三元组**
  （`show_trgm('空山新雨后')` 返回空数组），相似度恒为 0；
- 需要 **ICU**：`initdb --locale-provider=icu --icu-locale=zh-CN --locale=C -E UTF8`。
- conda-forge 的 win-64 `postgresql` 构建不含 ICU，所以便携实例只能验证 ASCII
  路径；官方 Windows 安装包与 `pgvector/pgvector` 容器带 ICU。

因此相似度查询不再依赖 pg_trgm：服务端取 2 字片段做候选、由 Python 统一做
繁简归一与分级，C locale 实例上也能命中中文（代价是 562k 行顺序扫描，约 0.4s）。
若实例具备 ICU，可把片段候选换回 trigram 索引以降低延迟——这只影响性能，不影响
正确性。`/v1/search` 的排序分数仍依赖 `similarity()`，无 ICU 实例上中文排序尚未实现。
