export type LibraryTab = "poetry" | "allusions";

export interface LibraryNavigation {
  tab: LibraryTab;
  query: string;
}

const ALLUSION_SEED_SYMBOLS = "花灯月梦客酒舟风雨雪山江秋春云夜柳梅松竹草雁鸟";

export function buildAllusionSearchQuery(seedOrTitle: string): string {
  const value = seedOrTitle.trim();
  return (
    [...ALLUSION_SEED_SYMBOLS].find((symbol) => value.includes(symbol)) ??
    value.slice(0, 16)
  );
}

export function buildLibraryPath(
  tab: LibraryTab,
  query = ""
): string {
  const params = new URLSearchParams({ tab });
  const trimmed = query.trim();
  if (trimmed) {
    params.set("q", trimmed);
  }
  return `/library?${params.toString()}`;
}

export function readLibraryNavigation(search: string): LibraryNavigation {
  const params = new URLSearchParams(search);
  return {
    tab: params.get("tab") === "allusions" ? "allusions" : "poetry",
    query: params.get("q")?.trim() ?? ""
  };
}

export function librarySourceNotice(
  poetryCount: number,
  allusionCount: number
): string {
  const poetry = poetryCount.toLocaleString("zh-CN");
  if (allusionCount > 0) {
    return (
      `已加载 ${poetry} 条诗词材料和 ${allusionCount} 条有来源典故。` +
      "正式典故标记为“有原典”，待核实线索和 AI 联想会单独区分。"
    );
  }
  return (
    `已加载 ${poetry} 条诗词材料。当前没有可用典故目录；` +
    "AI 联想不会被冒充为古籍原文。"
  );
}
