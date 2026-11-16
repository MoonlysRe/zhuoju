# 腾讯云部署边界

首版目标是学校社团邀请制内测，使用腾讯云临时域名，不处理备案。

## 组件

- Web：静态站点或对象存储托管 `apps/web/dist`。
- API：腾讯云 Serverless 或容器服务运行 `apps/api/Dockerfile`。
- Database：托管 PostgreSQL 16，并启用 `pg_trgm` 和 `vector`。
- Secret：只保存在部署平台 Secret 中，不写入仓库。

## 必需配置

- `TENCENTCLOUD_SECRET_ID`
- `TENCENTCLOUD_SECRET_KEY`
- `TENCENTCLOUD_ENV_ID`
- `DATABASE_URL`
- `ZHUOJU_ALLOWED_ORIGINS`

## 当前状态

本地构建、CI 和容器镜像配置已完成。账号级托管适配器与实际 smoke test 尚未执行，因此线上部署状态为 `BLOCKED_EXTERNAL`。
