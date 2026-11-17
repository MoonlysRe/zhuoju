import { useState, type FormEvent } from "react";

import type { WebEvidence } from "./webEvidenceTypes.js";
import { EvidenceBadge } from "./EvidenceBadge.js";

interface EvidenceApiItem {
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

interface WebEvidenceDialogProps {
  fetchImpl?: typeof fetch;
}

export function WebEvidenceDialog({ fetchImpl = fetch }: WebEvidenceDialogProps) {
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<WebEvidence[]>([]);
  const [state, setState] = useState(
    "由后台 DeepSeek 官方搜索接口执行，浏览器不保存搜索 Key。"
  );
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setLoading(true);
    setState("只在点击后发送本次查询…");

    try {
      const response = await fetchImpl("/v1/evidence", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          query,
          limit: 8
        })
      });
      if (!response.ok) {
        let message = `DeepSeek 搜索失败（${response.status}）。`;
        try {
          const errorPayload = (await response.json()) as {
            error?: { message?: string };
          };
          if (errorPayload.error?.message?.trim()) {
            message = errorPayload.error.message;
          }
        } catch {
          // Keep the status-only fallback for non-JSON errors.
        }
        throw new Error(message);
      }
      const payload = (await response.json()) as {
        data: { items: EvidenceApiItem[] };
      };
      setItems(payload.data.items);
      setState(
        payload.data.items.length > 0
          ? `DeepSeek 找到 ${payload.data.items.length} 条待核实网页线索。`
          : "DeepSeek 没有找到网页线索。"
      );
    } catch (error) {
      setItems([]);
      setState(error instanceof Error ? error.message : "DeepSeek 搜索失败。");
    } finally {
      setLoading(false);
    }
  }

  return (
    <details className="web-evidence-dialog">
      <summary>DeepSeek 联网搜索</summary>
      <form onSubmit={(event) => void submit(event)}>
        <label>
          查询
          <input
            required
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <button
          className="secondary-action button-reset"
          disabled={loading}
          type="submit"
        >
          {loading ? "正在搜索…" : "请求 DeepSeek 搜索"}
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
            <p className="source-badge source-tier-web">待核实网页线索</p>
            <p>{item.excerpt}</p>
            <p>
              {item.siteName || item.domain}
              {typeof item.authority === "number" && item.authority >= 3
                ? " · DeepSeek 高权威度结果"
                : ""}
            </p>
            <a href={item.url} rel="noreferrer" target="_blank">
              查看外部来源
            </a>
          </article>
        ))}
      </div>
    </details>
  );
}
