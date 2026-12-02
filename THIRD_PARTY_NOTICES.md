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
| The Metropolitan Museum of Art, [Viewing plum blossoms by moonlight](https://www.metmuseum.org/art/collection/search/44638) | Object 1986.493.2 | Public Domain, The Met Open Access | Homepage and PNG artwork collection |
| The Metropolitan Museum of Art, [Landscape](https://www.metmuseum.org/art/collection/search/51500) | Object 13.220.99g | Public Domain, The Met Open Access | Homepage and PNG artwork collection |
| The Metropolitan Museum of Art, [Landscape with Autumn Foliage](https://www.metmuseum.org/art/collection/search/51858) | Object 69.131.9 | Public Domain, The Met Open Access | Homepage and PNG artwork collection |
| The Metropolitan Museum of Art, [Lotuses on a summer evening](https://www.metmuseum.org/art/collection/search/41486) | Object 1982.470 | Public Domain, The Met Open Access | Homepage and PNG artwork collection |
| The Metropolitan Museum of Art, [Misty Landscape with Scholars and Attendants](https://www.metmuseum.org/art/collection/search/51690) | Object 47.18.75 | Public Domain, The Met Open Access | Homepage and PNG artwork collection |
| The Metropolitan Museum of Art, [Zhou Dunyi admiring lotus flowers](https://www.metmuseum.org/art/collection/search/737763) | Object 2024.549.32a, b | Public Domain, The Met Open Access | Homepage and PNG artwork collection |
| Wilfredor, [Street corner at night in the rain, Rio de Janeiro](https://commons.wikimedia.org/wiki/File:Street_corner_at_night_in_the_rain,_Rio_de_Janeiro.jpg) | Wikimedia Commons | CC0 1.0 | Previous homepage and PNG photo collection |
| Noah Silliman, [Misty lake](https://commons.wikimedia.org/wiki/File:Misty_lake_(Unsplash).jpg) | Wikimedia Commons | CC0 1.0 | Previous homepage and PNG photo collection |
| Vladlane Vadek, [Night road](https://commons.wikimedia.org/wiki/File:Night_road_(Unsplash).jpg) | Wikimedia Commons | CC0 1.0 | Previous homepage and PNG photo collection |
| Cater Yang, [Coffee shop](https://commons.wikimedia.org/wiki/File:Coffee_shop_(Unsplash).jpg) | Wikimedia Commons | CC0 1.0 | Previous homepage and PNG photo collection |
| Sweet Ice Cream Photography, [Silhouette in the sea at sunset](https://commons.wikimedia.org/wiki/File:Silhouette_in_the_sea_at_sunset_(Unsplash).jpg) | Wikimedia Commons | CC0 1.0 | Previous homepage and PNG photo collection |
| Matt Hoffman, [Urban Silence](https://commons.wikimedia.org/wiki/File:Urban_Silence_(Unsplash).jpg) | Wikimedia Commons | CC0 1.0 | Previous homepage and PNG photo collection |

`rococostudio/Allusion_detection` has no repository license and must not be copied into a distributable build.

`cn-poetry-meter-check` includes one Zhuoju-owned interoperability patch at the pinned commit: a `browser` entry that exposes only deterministic base meter checks and rhyme-table registration, preventing optional AI/filesystem/jieba modules from entering the PWA bundle.
