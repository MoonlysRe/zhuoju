import { readStorage, writeStorage } from "../lib/storage/browserStorage";

const assets = import.meta.glob<string>("./paintings/*.webp", {
  eager: true,
  import: "default",
  query: "?url"
});

export interface StudioArtwork {
  id: string;
  title: string;
  credit: string;
  source: string;
  image: string;
  small: string;
  thumbnail: string;
}

function artwork(id: string, title: string, credit: string, museumId: number): StudioArtwork {
  return {
    id, title, credit,
    source: `https://www.metmuseum.org/art/collection/search/${museumId}`,
    image: assets[`./paintings/${id}.webp`]!,
    small: assets[`./paintings/${id}-small.webp`]!,
    thumbnail: assets[`./paintings/${id}-thumb.webp`]!
  };
}

export const studioArtworks = [
  artwork("moon-plum", "月下赏梅图", "南宋 · 马远", 44638),
  artwork("snow-retreat", "岩居积雪图", "清 · 佚名", 51500),
  artwork("autumn-grove", "秋林山水", "明或清 · 传沈周", 51858),
  artwork("summer-lotus", "夏夜清荷图", "清 · 佚名仿恽寿平", 41486),
  artwork("mist-scholars", "烟岚高士", "宋代待考 · 佚名", 51690),
  artwork("lotus-viewing", "湖畔观莲图", "清 · 任薰", 737763)
] as const;

const lastArtworkKey = "zhuoju.lastHomeArtwork";

function tabStorage(): Storage | null {
  try {
    return globalThis.sessionStorage;
  } catch {
    return null;
  }
}

export function drawHomeArtwork(): StudioArtwork {
  const previous = readStorage(lastArtworkKey, tabStorage());
  const choices = studioArtworks.filter((item) => item.id !== previous);
  return choices[Math.floor(Math.random() * choices.length)] ?? studioArtworks[0];
}

export function rememberHomeArtwork(id: string): void {
  writeStorage(lastArtworkKey, id, tabStorage());
}
