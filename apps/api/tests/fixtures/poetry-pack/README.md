# Poetry pack fixture

A tiny, deterministic `sharded-v1` pack used by the API pytest suite and the
Playwright end-to-end suite. It contains a columnar poetry catalog with 14
lines so local similarity can be exercised without PostgreSQL or the 47.5 MiB
production catalog.

## Contents

- `latest.json` — sharded pack manifest, version `test-2026.12.08`.
- `test-2026.12.08/catalogs/poetry.json` — `materials-columns-v1` catalog with
  14 lines. Payload files live under `<manifest dir>/<version>/`, matching the
  layout the web client requests (`/data-packs/<version>/<catalog path>`).
- Two lines are from 《詠柳》: `不知細葉誰裁出` and `二月春風似剪刀`, with the
  simplified forms in the `search` column so the test query
  `二月春风似剪刀` matches exactly.
- Four lines are from 《江雪》: `千山鳥飛絕`, `萬徑人蹤滅`, `孤舟蓑笠翁` and
  `獨釣寒江雪`, with simplified `search` text so the imagery tests can query
  `江天暮雪压孤篷` in simplified characters.

## Source and licence

The lines are transcribed from
[`palemoky/chinese-poetry`](https://github.com/palemoky/chinese-poetry) at
commit [`a905560ff0655b5464debd688d3830722cf080d1`](https://github.com/palemoky/chinese-poetry/tree/a905560ff0655b5464debd688d3830722cf080d1),
which is distributed under the MIT licence. The full corpus is not committed;
only these 14 public-domain lines are, and they are used only as test data.

## Regenerating

The catalog is produced by `scripts.poetry_catalog.encode_poetry_catalog`, not
hand-written. A one-off generator script was used to emit the files and then
removed; the manifest records the catalog byte size and SHA-256 so accidental
edits are easy to detect.
