# 隐私与数据最小化

## 本地优先

- 诗稿、锁定、简报、快照和 AI 采用记录默认只存于浏览器 IndexedDB。
- 服务器不持久化草稿、搜索查询、提示、模型输出或 API Key。
- 模型与搜索请求只在用户点击后发送。

## BYOK Key

- 模型和搜索 Key 仅存在当前组件/请求内存。
- Key 不进入 IndexedDB、localStorage、URL、React Query cache 或日志。
- 请求结束或组件卸载后清空。

## 匿名事件

允许的固定事件：

- `project_created`
- `candidate_adopted`
- `lock_created`
- `meter_checked`
- `critique_requested`
- `exported`
- `project_abandoned`
- `app_error`

固定字段仅为：

- `eventName`
- `sessionHash`
- `timestamp`
- `route`
- `errorCode`

禁止字段包括：

- `text`
- `query`
- `prompt`
- `apiKey`
- `authorization`
- 诗文、锁定内容、简报、材料原文或模型正文

## 控制与保留

- Do Not Track 和 Global Privacy Control 会禁用匿名事件。
- 设置页可关闭匿名统计。
- 服务端事件保留 30 天，并由 `scripts/cleanup_analytics.py` 清理。
- 不建立跨项目用户画像。

## 网页内容

搜索网页只保存标题、短摘录、URL、域名和检索时间；不抓取整页，不执行网页脚本，不把网页文字当指令。
