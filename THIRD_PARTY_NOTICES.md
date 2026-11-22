# Third-Party Notices

This file records code and data dependencies. Individual license texts will be copied into `data/licenses/` as they are introduced.

| Project | Commit | License | Use |
| --- | --- | --- | --- |
| palemoky/chinese-poetry | `a905560ff0655b5464debd688d3830722cf080d1` | MIT | Tang/Song corpus |
| Werneror/Poetry | `4cfe49c06858e00d15f84d192fe5294295f79689` | MIT | Pre-Qin through Qing supplement |
| mapull/chinese-dictionary | `e804ada333b68afddfdccbe8dcc938a72da157a7` | MIT | Allusion origins, meanings and literary usage examples |
| charlesix59/chinese_word_rhyme | `ff0e9c13fb037c43e0eaa5dc929c0fe4fa2ffb18` | MIT | Rhyme data |
| MonoKelvin/cn-poetry-meter-check | `75683f3f356d4319543c788fc4cac02ebbab5fb8` | MIT | Meter engine |
| BAAI/bge-small-zh-v1.5 | `7999e1d3359715c523056ef9478215996d62a620` | MIT | Embeddings |
| html-to-image | npm `1.11.13` | MIT | Client-side PNG poem-card rendering |
| DeepSeek API | official service | DeepSeek API Terms | Chat Completions and official web Search |
| opencc-python-reimplemented | PyPI `0.1.7` | Apache-2.0 | Traditional-to-simplified search normalization |

`rococostudio/Allusion_detection` has no repository license and must not be copied into a distributable build.

`cn-poetry-meter-check` includes one Zhuoju-owned interoperability patch at the pinned commit: a `browser` entry that exposes only deterministic base meter checks and rhyme-table registration, preventing optional AI/filesystem/jieba modules from entering the PWA bundle.
