# 轻量诗词目录（P1-A）设计与迁移

日期：2026-11-22  
状态：实施中  
关联决策：`docs/decisions.md`「2026-11-22 内测收口与架构治理」

## 1. 目标

把随站点发布的诗词目录从 278.6 MB 降到 50 MB 以内，使资料库首屏加载、内存占用和
`dist` 体积回到内测可接受范围；数据内容、来源、条数不变。

## 2. 实测基线（2026-11-22）

`catalogs/poetry.json` = 278.6 MB / 562,479 条，字段字节贡献：

| 字段 | 占比 | 说明 |
| --- | ---: | --- |
| `sourceUrl` | 71.1 MB | 每条重复同一条 GitHub URL |
| `sourceName` | 26.8 MB | 每条重复 |
| `searchTitle` | 24.5 MB | 与 `title` 高度重复 |
| `id` | 24.5 MB | `uuid:line:span` |
| `title` | 21.2 MB | 同一首诗的多句重复 |
| `searchText` | 19.0 MB | 繁简归一化用 |
| `lineText` | 17.8 MB | 正文 |
| `dataVersion` | 15.2 MB | 每条重复 |
| `searchAuthor` | 14.4 MB | 与 `author` 重复 |
| `sourceTier` | 14.1 MB | 每条重复 |
| `author` | 11.1 MB | 同一首诗多句重复 |
| `dynasty` | 9.4 MB | 同一首诗多句重复 |
| `lineLength` | 8.4 MB | — |

结论：体积主要来自**逐条重复的来源字段与诗级元数据**，以及逐条的 JSON 键名，不是正文本身。

## 3. 目标格式：`materials-columns-v1`

目录载荷自描述，manifest 的 `catalogs[]` 契约不变（仍是 `kind/path/size/sha256/recordCount`），
因此不需要改 manifest schema；读取方按载荷 `format` 分支。

```json
{
  "format": "materials-columns-v1",
  "version": "2026.11.22",
  "count": 562479,
  "sources": [{ "name": "...", "url": "...", "tier": "secondary", "dataVersion": "2026.11.22" }],
  "keys": ["000256d0-21ac-4d7f-b03b-1f6af7be7d54", "core-dufu-chunwang"],
  "poems": [{ "title": "...", "author": "...", "dynasty": "唐", "source": 0 }],
  "columns": {
    "key": [0, 0, 1],
    "ref": ["0:0", "0:1", "1"],
    "text": ["一瀑三峰赤日天", "..."],
    "search": ["一瀑三峰赤日天", null],
    "poem": [0, 0, 1],
    "length": [7, 7, 5]
  }
}
```

规则：

- `sources`：来源唯一化，`name/url/tier/dataVersion` 只出现一次。
- `keys`：句标识前缀（诗级键）唯一化；`columns.key` 为该表下标，`-1` 表示该 id
  没有 `:` 前缀，此时 `id` 直接等于 `columns.ref`。
- `poems`：诗级元数据唯一化，同一首诗的多个句子共用一条。
- `columns.ref`：句标识去掉前缀后的剩余部分；读取方拼回 `id`，保证与原 id 完全一致。
- `columns.search`：`null` 表示与 `text` 相同，读取方回退到正文；仍保留繁简映射来源。
- 各列长度必须等于 `count`；`key`、`poem` 下标必须落在各自区间内（`key` 允许 `-1`），
  否则读取方拒绝该包。

## 4. 读取契约

| 位置 | 变更 |
| --- | --- |
| Web `lib/data/materialColumns.ts`（新） | 把列式载荷展开为 `SearchMaterial[]`，校验长度与下标 |
| Web `materialPack.ts` `parseMaterialPayload` | 识别 `format === "materials-columns-v1"`；`records` 数组与 `{records}` 旧格式继续支持 |
| API `MaterialCorpusRepository` | 无需改动：相似回退在 P1-B 才恢复，本轮仍显式 503 |
| 打包 `scripts/poetry_catalog.py`（新） | 单一编码器，构建脚本与迁移脚本共用 |
| 构建 `scripts/build_sharded_pack.py` | 诗词目录改为列式输出，后续重建自动变轻 |
| 迁移 `scripts/slim_poetry_catalog.py`（新） | 就地重建既有包目录，更新 manifest 的 size/sha256 与 `apps/web/public/data-packs/latest.json` |

## 5. 迁移与回滚

- 迁移幂等：已是 `materials-columns-v1` 时直接返回。
- 写临时文件后原子替换；manifest 与 `latest.json` 同批更新。
- 回滚：`data/raw/` 的固定 CSV 可重建原包；已提交的 Git 版本保留旧 `latest.json`。
- 版本号本轮保持 `2026.11.22`（数据内容未变，仅目录编码变化），并在 `docs/test-report.md`
  记录"同版本重建"，避免静默改变已发布语义。

## 6. 验收

1. 目录 ≤ 50 MB，条数仍为 562,479。
2. 单元测试：列式展开、长度/下标校验、旧格式兼容。
3. 资料库仍能检索"空山新雨后"、显示总数、作者筛选与继续加载。
4. `pnpm verify` 退出码 0（含 27 项 Playwright）。
5. `build_offline_pack.py --check` 与 manifest 哈希校验通过。

## 7. 本轮不做（P1-B）

- 服务端本地相似索引：需要紧凑倒排索引或 PostgreSQL，不能把 562k 条 dict 常驻内存；
  `POST /v1/similarity` 在本轮继续返回显式不可用。
- `id` 内部化压缩：需先统一 id 结构并做兼容验证，留作下一轮。
- 分片正文去重：分片本身是离线全量下载的载荷，本轮不动。

## 8. 实施结果（2026-11-22）

| 指标 | 迁移前 | 迁移后 |
| --- | ---: | ---: |
| 诗词目录 | 278,604,551 B（265.7 MiB） | **49,756,197 B（47.5 MiB）** |
| 分片包总计 | 558,077,342 B | **329,228,988 B** |
| 站点 `dist` | 627 MB | **316 MB** |
| 记录数 | 562,479 | 562,479（不变） |
| 唯一化 | 逐条重复 | 55 个来源、136,304 首诗、244,057 个句键 |

- 迁移用 `scripts/slim_poetry_catalog.py` 完成，`--from-shards` 可从分片重建。
- 校验：解码后与 113 个诗词分片逐字段比对 2,002 条（含首尾），全部一致。
- 闸门：`pnpm verify` 退出码 `0`；Playwright 27/27；Web 61 文件/336；Python 160 通过 + 3 跳过；
  本地搜索 P95 3.00 ms。
- 同时删除两个 legacy 单文件包目录（各约 47 MB），`dist` 再降 94 MB。
