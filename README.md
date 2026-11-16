# 琢句

面向中国古典诗词创作者与学习者的本地优先创作工作台。

当前状态：V1 实施中。产品规格见 `docs/product-plan.md`，执行计划见 `docs/execution-plan.md`。

## 目标

- 五绝、七绝、五律、七律的结构化创作。
- 平水韵、中华新韵、中华通韵检查。
- 典故、意象和诗句检索，保留出处与可信状态。
- 字、词、句、联锁定和关键版本快照。
- 用户自带 Key 的 AI 候选、三份独立初稿和整体鉴赏。
- 无网络时仍可编辑、检索核心内容和检查格律。
- 文本、JSON 和带来源声明的 PNG 导出。

## 非目标

首版不做账号、云草稿、社区、收藏、移动端编辑、词曲、付费和公开作品页。

## 环境

- Node.js 22
- pnpm 12.4.2
- Python 3.13

## 安装

```powershell
pnpm install
python -m venv .venv
.\.venv\Scripts\python -m pip install -e ".\apps\api[dev]"
```

## 运行

```powershell
pnpm dev:web
.\.venv\Scripts\python -m uvicorn app.main:app --app-dir apps\api --reload
```

## 验证

```powershell
pnpm lint
pnpm typecheck
pnpm test
pnpm build
.\.venv\Scripts\python -m ruff check apps/api scripts
.\.venv\Scripts\python -m pytest apps/api/tests scripts/tests -q
pnpm --filter @zhuoju/web exec playwright test
pnpm verify
```

## 隐私

诗稿仅保存在浏览器 IndexedDB。模型与搜索 Key 只驻留当前请求/组件内存。匿名事件只能包含固定字段，详见 `docs/privacy.md`。

## 已知限制

- 正式 300 条典故与离线数据包仍被来源核验阻塞。
- PostgreSQL/pgvector 集成测试需要 `TEST_DATABASE_URL`。
- 腾讯云实际部署需要账号凭据，当前未上线。

## 许可

代码使用 MIT 许可证。诗词、韵表和第三方工具的许可分别记录在 `THIRD_PARTY_NOTICES.md` 和 `data/licenses/`。
