import { useState } from "react";

import type {
  AllusionCatalogRecord,
  AllusionDetail
} from "./allusionTypes.js";

interface AllusionCardProps {
  allusion: AllusionCatalogRecord;
  matchReason?: string;
  loadDetails?: (id: string) => Promise<AllusionDetail>;
  onAdd?: (allusion: AllusionCatalogRecord) => void;
}

const statusLabels = {
  verified: "有原典",
  candidate: "待核实",
  ai_association: "AI 联想，非历史证据"
} as const;

export function AllusionCard({
  allusion,
  matchReason,
  loadDetails,
  onAdd
}: AllusionCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<AllusionDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function toggleDetails(): Promise<void> {
    if (expanded) {
      setExpanded(false);
      return;
    }
    setExpanded(true);
    if (detail || !loadDetails) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setDetail(await loadDetails(allusion.id));
    } catch {
      setError("详情暂时不可用；当前可用于检索和识别的信息不受影响。");
    } finally {
      setLoading(false);
    }
  }

  const origin = detail?.origin;
  return (
    <article className="allusion-card">
      <div className="allusion-card-heading">
        <div>
          <p className="context-kicker">{allusion.category ?? "典故"}</p>
          <h3>{allusion.headword}</h3>
          <p>{allusion.summary}</p>
        </div>
        <span
          className={`source-badge source-tier-${allusion.status === "verified" ? "primary" : allusion.status === "candidate" ? "secondary" : "ai_association"}`}
        >
          {statusLabels[allusion.status]}
        </span>
      </div>

      {matchReason ? <p className="fit-reason">{matchReason}</p> : null}
      {allusion.aliases.length > 0 ? (
        <p className="field-readout">别名：{allusion.aliases.join("、")}</p>
      ) : null}

      <div className="allusion-card-actions">
        <button
          className="secondary-action button-reset"
          onClick={() => void toggleDetails()}
          type="button"
        >
          {expanded ? "收起详情" : "展开详情"}
        </button>
        {onAdd ? (
          <button
            className="primary-action button-reset"
            onClick={() => onAdd(allusion)}
            type="button"
          >
            加入参考资料
          </button>
        ) : null}
      </div>

      {expanded ? (
        <div className="allusion-details">
          {loading ? <p role="status">正在读取典故详情…</p> : null}
          {error ? <p role="status">{error}</p> : null}
          {origin ? (
            <section aria-labelledby={`${allusion.id}-origin`}>
              <h4 id={`${allusion.id}-origin`}>
                {origin.sourceName}
                {origin.sourceTitle ? ` · ${origin.sourceTitle}` : ""}
              </h4>
              <blockquote>{origin.originalText}</blockquote>
              <a href={origin.sourceUrl} rel="noreferrer" target="_blank">
                查看数据源记录
              </a>
            </section>
          ) : null}
          {detail && detail.examples.length > 0 ? (
            <section aria-labelledby={`${allusion.id}-examples`}>
              <h4 id={`${allusion.id}-examples`}>古典用例</h4>
              <ul>
                {detail.examples.map((example, index) => (
                  <li key={`${example.text}-${index}`}>
                    <p>{example.text}</p>
                    <small>
                      {[example.author, example.title, example.dynasty]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
