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
