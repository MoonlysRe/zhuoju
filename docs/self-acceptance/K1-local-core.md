# K1 本地创作核心自验收

## 结论

- 状态：PASS
- 时间：2026-11-17 01:07（Asia/Shanghai）
- 分支：`feat/v1-zhuoju`
- 提交：`dd46ceb`

## 需求覆盖

- 创建草稿：通过统一入口创建本地七绝草稿，并将四句七言导入对应句位。
- 编辑：独立 input layer 接收中文输入，字符位置与句数受诗体限制。
- 锁定：在真实浏览器中用键盘选中两字并执行“锁定词”；IndexedDB 持久化后锁数量为 `[1,0,0,0]`。
- 格律：接入固定 commit 的确定性规则，覆盖平仄、押韵、粘对、孤平、三平/三仄、拗救和多音字提示。
- 韵书：平水韵为默认；中华新韵和中华通韵已接入，中华通韵在首次选择时按需加载并注册。
- 不确定状态：多音字和韵表未录内容显示“需人工判断”，不升级成通过或确定错误。
- 改体：预览后确认七绝改五绝，IndexedDB 中产生 `form_change` 快照。
- 逐字面板：展示音韵释义、多读与入声、来源用例三级折叠；未绑定来源时不补造例证。
- 保存不阻断：格律问题只显示警告，保存动作仍完成。

## 命令

| 命令 | 退出码 | 结果 |
| --- | ---: | --- |
| `pnpm lint` | 0 | 3 个工作区 lint 通过 |
| `pnpm typecheck` | 0 | vendor、Core、Web 类型检查通过 |
| `pnpm test -- --run` | 0 | vendor 58/58、Core 41/41、Web 52/52 |
| `pnpm build` | 0 | vendor、Core、Web 构建通过 |
| `ruff check apps/api` | 0 | API Python 静态检查通过 |
| `pytest apps/api/tests -q` | 0 | 1 passed |
| `pnpm verify` | 0 | 治理检查通过 |
| `git diff --check` | 0 | 无空白错误 |

## 浏览器验收

使用项目内 Vite preview 和本机 Chrome 执行：

```text
创建草稿 → 导入四句七言 → 键盘选区 → 锁定词 → 保存
→ 检查格律面板 → 七绝改五绝预览 → 确认改体 → 读取 IndexedDB
```

结果：

- 锁定已持久化：`[1,0,0,0]`
- 快照原因：`["form_change"]`
- 最终诗体：`wujue`
- 浏览器控制台错误：0
- 横向溢出：无
- 多音字显示“需人工判断”
- 违规韵脚显示“警告”，没有阻止保存

## 截图

- 1440x900：`artifacts/visual/k1-workspace-1440x900.png`
- 1024x768：`artifacts/visual/k1-workspace-1024x768.png`
- 390x844：沿用 Task 6/7 的同一只读断点检查；K1 不额外生成移动端图片

两张 K1 图只覆盖格律和逐字面板证据，图片保持 gitignored，未做批量素材下载。

## 独立复核

- 代码质量：vendor 只暴露基础 `browser` 子入口，避免 AI、文件系统和 jieba 进入 PWA；Core adapter 统一转换 vendor 类型。
- 事实与许可：固定 commit `75683f3f356d4319543c788fc4cac02ebbab5fb8`；MIT 许可证已复制到 `data/licenses/`；本地互操作补丁写入 `THIRD_PARTY_NOTICES.md`。
- 隐私与安全：K1 流程不调用模型、不发送诗稿、不读取 Key；不存在账号或服务器草稿。
- 产品边界：格律只警告不阻断；锁定可见；无 AI 自动落字；无社区、收藏或移动编辑。

## 残余风险

- 当前主 Web chunk 约 729.78KB，另有中华通韵动态 chunk 约 297.49KB，Vite 给出 >500KB 警告。无功能阻塞，但列入 K2/K5 性能优化。
- 逐字“来源用例”尚未绑定可靠数据，界面明确显示未绑定，不伪造内容。
- 导出功能尚未实现，故本节点只验证“保存不阻断”；导出不阻断将由 Task 15/26 验证。
- Task 29 的正式 Playwright 测试文件尚未建立；本次真实浏览器流程由临时验收脚本执行，截图和 IndexedDB 结果已记录。
