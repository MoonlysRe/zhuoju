# 数据来源与正式材料门槛

## 当前状态（2026-11-22 扩充本地构建）

- 诗词材料：562,479 条唯一诗句，全部标为 `secondary`。
- 五言诗句 306,579 条，七言诗句 255,900 条。
- 诗句来源：`palemoky/chinese-poetry` 的 30 个固定文件，加上
  `Werneror/Poetry` 的 33 个固定 CSV 文件。
- 典故：360 条 `verified`、`secondary` 材料，覆盖 314 个不同原典题名。
- 典故生成方式：`machine_extracted_verified`，即从许可证明确的固定结构化
  数据源逐条提取原典引文、题名和独立用例；没有把 AI 生成内容当作原典。
- 分片包：版本 `2026.11.22`，113 个诗词分片、4 个典故分片，总大小
  558,077,342 字节（约 532.2 MiB）。
- manifest 与每个文件的大小、SHA-256 已校验。

本批正式典故是合法的二级资料库转引，并未逐条对照纸本或影印善本。界面必须
保留 `secondary` 标识，不能宣称“人工核验古籍原本”。

## 已固定的来源

`data/sources.lock.json` 已记录：

- `palemoky/chinese-poetry`
- `Werneror/Poetry`
- `mapull/chinese-dictionary`
- `charlesix59/chinese_word_rhyme`
- `MonoKelvin/cn-poetry-meter-check`
- `BAAI/bge-small-zh-v1.5`

每个来源包含固定 commit、MIT 许可和用途。尚未下载的来源保持 `sha256: null`，下载脚本会拒绝在缺少归档哈希时自动下载。

| 来源 | 固定 commit | 当前状态 |
| --- | --- | --- |
| `palemoky/chinese-poetry` | `a905560ff0655b5464debd688d3830722cf080d1` | 已下载 30 个确定性文件子集；归档 hash 为 null，逐文件哈希见 `data/manifests/poetry-source-manifest.json` |
| `Werneror/Poetry` | `4cfe49c06858e00d15f84d192fe5294295f79689` | 33 个 CSV 的 Git blob SHA-1 与 SHA-256 已核对；原始 ZIP 流在中央目录前截断，因此归档 hash 保持 null |
| `mapull/chinese-dictionary` | `e804ada333b68afddfdccbe8dcc938a72da157a7` | 固定 `idiom/idiom.json`，SHA-256 `54f0cefb5b7d3ea9a3b357bcd7d53877f5a4c11d1c68ff1790f831800c000ace` |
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

1. 按 `data/manifests/werneror-poetry-source-manifest.json` 核对 33 个固定
   CSV 的 Git blob SHA-1 和 SHA-256。
2. 把固定 CSV 放入 `data/raw/werneror-poetry/`，运行：

```powershell
.\.venv\Scripts\python.exe scripts\build_local_poetry_library.py `
  --version 2026.11.22 --max-materials 0 --werner-max-materials 300000
```

3. 从固定 `mapull/chinese-dictionary` 数据重新生成 360 条典故：

```powershell
.\.venv\Scripts\python.exe scripts\import_mapull_allusions.py `
  --input data\raw\mapull-chinese-dictionary-idiom-e804ada3.json `
  --output data\curated\allusions.jsonl --limit 360 --version 2026.11.22
```

4. 生成并验证分片包：

```powershell
.\.venv\Scripts\python.exe scripts\build_sharded_pack.py `
  --materials data\generated\pack\materials.json `
  --allusions data\curated\allusions.jsonl `
  --output data\generated\sharded-pack --version 2026.11.22
.\.venv\Scripts\python.exe scripts\verify_allusions.py --strict
.\.venv\Scripts\python.exe scripts\build_offline_pack.py `
  --input data\generated\sharded-pack `
  --manifest data\generated\sharded-pack\manifest.json --check
```

5. 若之后获得完整 ZIP，可计算并写回归档 SHA-256；当前固定文件清单已经
   足以复现本批语料。

## 禁止做法

- 不复制无 LICENSE 的仓库数据。
- 不把 AI 联想写成古籍原文。
- 不伪造作者、篇名、卷次、URL 或哈希。
- 不用空 manifest 或假哈希冒充可发布离线包。
- 不把测试 fixture 表述为正式古籍材料。
