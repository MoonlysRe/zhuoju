import { useState } from "react";

import type { SearchMaterial } from "../../workers/search.types.js";
import { EvidenceBadge } from "./EvidenceBadge.js";

interface MaterialCardProps {
  material: SearchMaterial & {
    fitReason?: string | undefined;
  };
  currentProjectId?: string | undefined;
  onAdd?: ((material: SearchMaterial) => void) | undefined;
}

export function MaterialCard({
  material,
  currentProjectId,
  onAdd
}: MaterialCardProps) {
  const [copyState, setCopyState] = useState<string | null>(null);

  async function copyOriginal(): Promise<void> {
    try {
      await navigator.clipboard.writeText(material.lineText);
      setCopyState("原文已复制。");
    } catch {
      setCopyState("浏览器未授予剪贴板权限，请手动选择原文。");
    }
  }

  return (
    <article className="material-card">
      <div className="material-card-heading">
        <div>
          <h3>{material.title}</h3>
          <p>
            {material.author || "未署作者"} · {material.dynasty || "朝代待核实"} ·{" "}
            {material.lineLength === 5 ? "五言" : "七言"}
          </p>
        </div>
        <EvidenceBadge sourceTier={material.sourceTier} />
      </div>

      <blockquote>{material.lineText}</blockquote>
      {material.fitReason ? <p className="fit-reason">{material.fitReason}</p> : null}

      <div className="material-card-footer">
        <div>
          <span>{material.sourceName}</span>
          {material.sourceUrl ? (
            <a href={material.sourceUrl} rel="noreferrer" target="_blank">
              查看来源
            </a>
          ) : null}
        </div>
        {currentProjectId && onAdd ? (
          <button
            className="secondary-action button-reset"
            onClick={() => onAdd(material)}
            type="button"
          >
            加入材料
          </button>
        ) : (
          <button
            className="secondary-action button-reset"
            onClick={() => void copyOriginal()}
            type="button"
          >
            复制原文
          </button>
        )}
      </div>
      {copyState ? <p role="status">{copyState}</p> : null}
    </article>
  );
}
