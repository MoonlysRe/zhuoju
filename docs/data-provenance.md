# 数据来源与正式材料门槛

## 当前状态

- Task 12：`BLOCKED_EXTERNAL`
- 正式典故：0 条
- 离线数据包：未生成
- 原因：尚未在受控下载预算内获取固定语料，也没有完成 300 条可追溯材料的来源绑定与人工/规则复核。

## 已固定的来源

`data/sources.lock.json` 已记录：

- `palemoky/chinese-poetry`
- `Werneror/Poetry`
- `charlesix59/chinese_word_rhyme`
- `MonoKelvin/cn-poetry-meter-check`
- `BAAI/bge-small-zh-v1.5`

每个来源包含固定 commit、MIT 许可和用途。尚未下载的来源保持 `sha256: null`，下载脚本会拒绝在缺少归档哈希时自动下载。

| 来源 | 固定 commit | 当前状态 |
| --- | --- | --- |
| `palemoky/chinese-poetry` | `a905560ff0655b5464debd688d3830722cf080d1` | 未下载，hash 为 null |
| `Werneror/Poetry` | `4cfe49c06858e00d15f84d192fe5294295f79689` | 未下载，hash 为 null |
| `charlesix59/chinese_word_rhyme` | `ff0e9c13fb037c43e0eaa5dc929c0fe4fa2ffb18` | 未下载，hash 为 null |
| `MonoKelvin/cn-poetry-meter-check` | `75683f3f356d4319543c788fc4cac02ebbab5fb8` | 已本地 vendor，归档 hash 仍为 null |
| `BAAI/bge-small-zh-v1.5` | `7999e1d3359715c523056ef9478215996d62a620` | 未下载，hash 为 null |

固定 commit 和许可已写入 `THIRD_PARTY_NOTICES.md`。没有 LICENSE 的 `rococostudio/Allusion_detection` 明确排除在发布数据之外。

## 正式材料要求

每条正式典故必须包含：

- `originalText`
- `sourceName`
- `sourceUrl`
- `sourceTier`（仅允许 `primary` 或 `secondary`）
- `verifiedAt`
- `dataVersion`
- `sourceHash`
- `creationMethod`

AI 未核验候选不得进入正式证据层。候选脚本只输出 `ai_association` 和 `unverified` 状态。

`scripts/verify_acceptance.py` 会再次检查：

- 正式库只允许 `primary` 或 `secondary`。
- `primary` 必须有原文、来源名、HTTP(S) URL、核对日期和 64 位小写 SHA-256。
- `ai` creation method 或 `isAiSummary=true` 不得进入正式库。
- 来源锁中的 repository 和固定 commit 必须出现在第三方通知中。
- 无许可仓库不得进入来源锁。

## 恢复步骤

1. 人工批准指定来源的下载预算和最大文件大小。
2. 使用 `scripts/fetch_sources.py --download` 获取固定 commit 归档，计算并写回 SHA-256。
3. 运行 `scripts/build_corpus.py`，只保留先秦至清并记录 `dataVersion`。
4. 从公版原文、可靠影印或明确二手来源绑定至少 300 条典故；AI 候选必须重新核源。
5. 运行：

```powershell
.\.venv\Scripts\python.exe scripts\verify_allusions.py --strict
.\.venv\Scripts\python.exe scripts\build_offline_pack.py --version <version>
.\.venv\Scripts\python.exe scripts\build_offline_pack.py --check
```

6. 导入通过后，将 Task 12 从 `BLOCKED_EXTERNAL` 更新为 `PASS`。

完成以上步骤前，K2、K3、Task 12 和最终 K5 都必须保持 `BLOCKED_EXTERNAL`。

## 禁止做法

- 不复制无 LICENSE 的仓库数据。
- 不把 AI 联想写成古籍原文。
- 不伪造作者、篇名、卷次、URL 或哈希。
- 不用空 manifest 或假哈希冒充可发布离线包。
- 不把测试 fixture 表述为正式古籍材料。
