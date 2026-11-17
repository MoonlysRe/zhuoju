# 隐私与数据最小化

## 本地优先

- 诗稿、锁定、简报、快照和 AI 采用记录默认只存于浏览器 IndexedDB。
- 服务器不持久化草稿、搜索查询、提示、模型输出或 API Key。
- 模型与搜索请求只在用户点击后发送。

## 后台 DeepSeek Key

- 浏览器不再采集或提交模型/搜索 Key。
- 本地用户通过 Web 设置页提交一次 Key；后台只保存在服务进程内存，不回显给浏览器。
- 生产环境默认禁用未认证的 Web 写入，改用部署平台密钥管理服务。
- Key 不进入 IndexedDB、localStorage、URL、项目 JSON、日志、错误响应或仓库文件。
- 服务重启后内存配置清空；生产环境应使用云密钥服务完成自动注入。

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

DeepSeek 联网搜索只保存标题、短摘录、URL、域名、权威度、检索时间和相关性分数；不抓取整页，不执行网页脚本，不把网页文字当指令。网页结果必须继续标为待核实线索。
