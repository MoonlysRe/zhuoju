# K2 离线闭环自验收

## 结论

- 状态：BLOCKED_EXTERNAL
- 时间：2026-11-17 01:19（Asia/Shanghai）
- 分支：`feat/v1-zhuoju`
- 提交：`f5a8753`

离线应用壳、编辑、本地搜索界面、格律、TXT/JSON 导出均已通过；正式 300 条典故库、版本化离线数据包和真实 manifest 哈希仍因 Task 12 外部阻塞不存在。因此 K2 不能标记完整通过。

## 需求覆盖

### 已通过

- PWA 安装所需 manifest、Service Worker、主题色与图标。
- 断网刷新后重新加载应用壳。
- 断网后打开本地项目并编辑七言诗句。
- 断网打开资料库和 Web Worker 搜索界面。
- 断网打开格律与韵书面板。
- 断网下载 UTF-8 TXT，并读回验证诗句。
- 断网下载完整 JSON，并读回验证正文和 `dataVersion`。
- JSON 导入严格校验，错误含字段路径。
- 数据包哈希错误不替换当前版本；新包必须显式启用。
- 四种来源层级使用独立文字标签；AI 联想不能被升格为正式来源。

### 外部阻塞

- 正式典故数量：0 / 300。
- 正式离线 manifest：不存在。
- 正式数据包：0MB，未生成。
- `verify_allusions.py --strict`：退出码 1。
- `build_offline_pack.py --check`：退出码 1，manifest 不存在。

## 命令

| 命令 | 退出码 | 结果 |
| --- | ---: | --- |
| `pnpm lint` | 0 | 通过 |
| `pnpm typecheck` | 0 | vendor/Core/Web 通过 |
| `pnpm test -- --run` | 0 | vendor 58、Core 41、Web 64 |
| `pnpm build` | 0 | 构建通过 |
| `ruff check apps/api scripts` | 0 | 通过 |
| `pytest apps/api/tests scripts/tests -q` | 0 | 7 passed |
| 离线 Playwright | 0 | 1 passed；TXT/JSON 下载读回 |
| `pnpm verify` | 0 | 治理检查通过 |
| `verify_allusions.py --strict` | 1 | 预期的外部阻塞：0 条正式典故 |
| `build_offline_pack.py --check` | 1 | 预期的外部阻塞：manifest 不存在 |

## 截图

- 1440x900：`artifacts/visual/k2-workspace-offline-1440x900.png`
- 1024x768：`artifacts/visual/k2-settings-export-1024x768.png`
- 浏览器控制台错误：0
- 横向溢出：无

截图只覆盖离线工作台与备份/更新设置，共两张。

## 独立复核

- 代码质量：导出为纯函数，导入先 JSON 解析再严格 Zod 校验；坏数据不会覆盖当前项目。
- 事实与许可：正式证据门槛拒绝 AI 未核验候选；许可证和来源固定；没有假来源或假哈希。
- 隐私与安全：导出完全在浏览器内完成；没有服务器草稿、Key 或提示持久化。
- 产品边界：无账号/社区/移动编辑；锁定和来源随 JSON 保留；文本不泄露内部标识。

## 残余风险

- 主 Web chunk 约 741KB，仍需性能优化。
- 正式数据包缺失使离线诗库搜索和 300 条典故体验无法验收。
- PNG 诗笺导出属于 Task 26，尚未执行。
- 10,000 条搜索性能测试属于 Task 29，尚未执行。
