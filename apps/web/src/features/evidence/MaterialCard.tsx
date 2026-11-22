import { useState } from "react";

import type { SearchMaterial } from "../../workers/search.types.js";
import { EvidenceBadge } from "./EvidenceBadge.js";

interface MaterialCardProps {
  material: SearchMaterial & {
    fitReason?: string | undefined;
  };
  targetProjectTitle?: string | undefined;
  onAdd?: ((material: SearchMaterial) => void) | undefined;
}

export function MaterialCard({
  material,
  targetProjectTitle,
  onAdd
}: MaterialCardProps) {
  const [copyState, setCopyState] = useState<string | null>(null);
  const canAdd = Boolean(targetProjectTitle && onAdd);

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
        <div className="material-card-actions">
          <button
            className="secondary-action button-reset"
            onClick={() => void copyOriginal()}
            type="button"
          >
            复制原文
          </button>
          <button
            className="secondary-action button-reset"
            disabled={!canAdd}
            onClick={() => {
              if (canAdd) {
                onAdd?.(material);
              }
            }}
            type="button"
          >
            {canAdd ? `加入《${targetProjectTitle}》` : "先打开草稿"}
          </button>
        </div>
      </div>
      {!canAdd ? (
        <p>先打开一份草稿后，才能加入参考资料。</p>
      ) : null}
      {copyState ? <p role="status">{copyState}</p> : null}
    </article>
  );
}
