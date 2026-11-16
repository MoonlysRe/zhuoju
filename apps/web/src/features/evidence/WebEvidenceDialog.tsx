import { useState, type FormEvent } from "react";

import type { SearchProviderName, WebEvidence } from "./webEvidenceTypes.js";
import { EvidenceBadge } from "./EvidenceBadge.js";

interface EvidenceApiItem {
  title: string;
  excerpt: string;
  url: string;
  retrievedAt: string;
  domain: string;
  sourceTier: "web";
}

export function WebEvidenceDialog() {
  const [provider, setProvider] = useState<SearchProviderName>("tavily");
  const [baseUrl, setBaseUrl] = useState("");
  const [query, setQuery] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [items, setItems] = useState<WebEvidence[]>([]);
  const [state, setState] = useState("搜索 Key 仅保留在当前页面内存。");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setLoading(true);
    setState("只在点击后发送本次查询…");

    try {
      const response = await fetch("/v1/evidence", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Search-Key": apiKey
        },
        body: JSON.stringify({
          provider,
          query,
          baseUrl: baseUrl || null,
          limit: 8
        })
      });
      if (!response.ok) {
        throw new Error(`联网证据请求失败（${response.status}）。`);
      }
      const payload = (await response.json()) as {
        data: { items: EvidenceApiItem[] };
      };
      setItems(payload.data.items);
      setState(
        payload.data.items.length > 0
          ? `找到 ${payload.data.items.length} 条待核实网页线索。`
          : "没有找到网页线索。"
      );
    } catch (error) {
      setItems([]);
      setState(error instanceof Error ? error.message : "联网证据请求失败。");
    } finally {
      setApiKey("");
      setLoading(false);
    }
  }

  return (
    <details className="web-evidence-dialog">
      <summary>联网补充材料（BYOK）</summary>
      <form onSubmit={(event) => void submit(event)}>
        <label>
          搜索服务
          <select
            value={provider}
            onChange={(event) => setProvider(event.target.value as SearchProviderName)}
          >
            <option value="tavily">Tavily</option>
            <option value="serper">Serper</option>
            <option value="searxng">SearXNG</option>
          </select>
        </label>
        <label>
          查询
          <input
            required
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <label>
          API Key
          <input
            autoComplete="off"
            required
            type="password"
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
          />
        </label>
        <label>
          自定义 HTTPS 地址
          <input
            placeholder="仅 SearXNG 自定义地址通常需要"
            type="url"
            value={baseUrl}
            onChange={(event) => setBaseUrl(event.target.value)}
          />
        </label>
        <button
          className="secondary-action button-reset"
          disabled={loading}
          type="submit"
        >
          {loading ? "正在搜索…" : "搜索网页线索"}
        </button>
      </form>
      <p role="status">{state}</p>
      <div className="material-grid">
        {items.map((item) => (
          <article className="material-card" key={item.url}>
            <div className="material-card-heading">
              <h3>{item.title}</h3>
              <EvidenceBadge sourceTier={item.sourceTier} />
            </div>
            <p>{item.excerpt}</p>
            <a href={item.url} rel="noreferrer" target="_blank">
              {item.domain} · 查看外部来源
            </a>
          </article>
        ))}
      </div>
    </details>
  );
}
