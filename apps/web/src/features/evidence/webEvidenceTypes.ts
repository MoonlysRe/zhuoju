export type SearchProviderName = "tavily" | "serper" | "searxng";

export interface WebEvidence {
  title: string;
  excerpt: string;
  url: string;
  retrievedAt: string;
  domain: string;
  sourceTier: "web";
}
