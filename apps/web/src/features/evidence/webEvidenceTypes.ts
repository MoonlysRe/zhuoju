export interface WebEvidence {
  title: string;
  excerpt: string;
  url: string;
  retrievedAt: string;
  domain: string;
  sourceTier: "web";
  siteName?: string | null;
  publishedAt?: string | null;
  authority?: number;
  relevanceScore?: number;
}
