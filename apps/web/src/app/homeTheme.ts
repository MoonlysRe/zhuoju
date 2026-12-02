import { readStorage, STORAGE_KEYS } from "../lib/storage/browserStorage";

export const homeThemes = [
  { id: "pine", label: "松烟绿" },
  { id: "indigo", label: "靛蓝" },
  { id: "cinnabar", label: "朱砂" },
  { id: "moonwhite", label: "月白" }
] as const;

export type HomeTheme = (typeof homeThemes)[number]["id"];

export function readHomeTheme(): HomeTheme {
  const saved = readStorage(STORAGE_KEYS.homeTheme);
  return homeThemes.find(({ id }) => id === saved)?.id ?? homeThemes[0].id;
}
