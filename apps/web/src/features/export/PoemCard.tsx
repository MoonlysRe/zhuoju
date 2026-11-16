import { forwardRef } from "react";

import {
  ORIGIN_LABELS,
  SOURCE_TIER_LABELS,
  type PoemProject
} from "@zhuoju/poetry-core";

interface PoemCardProps {
  project: PoemProject;
  signature: string;
}

export const PoemCard = forwardRef<HTMLDivElement, PoemCardProps>(
  function PoemCard({ project, signature }, ref) {
    const origins = new Set(
      project.lines.flatMap((line) => line.spans.map((span) => ORIGIN_LABELS[span.origin]))
    );
    const usedAi =
      project.adoptedAiRecords.length > 0 ||
      project.lines.some((line) =>
        line.spans.some((span) => span.origin === "ai" || span.origin === "ai_edited")
      );

    return (
      <div ref={ref} className="poem-card" data-testid="poem-card">
        <h2>{project.title || "未命名诗稿"}</h2>
        <div className="poem-card-lines">
          {project.lines.map((line) => (
            <p key={line.id}>{line.text}</p>
          ))}
        </div>
        <p className="poem-card-signature">{signature.trim() || "佚名"}</p>
        <footer className="poem-card-sources">
          <strong>来源声明</strong>
          {project.sourcesUsed.length > 0 ? (
            <ul>
              {project.sourcesUsed.map((source) => (
                <li key={source.id}>
                  {source.sourceName} · {SOURCE_TIER_LABELS[source.sourceTier]}
                </li>
              ))}
            </ul>
          ) : (
            <p>正文由用户输入或组织；未引用已登记来源。</p>
          )}
          {origins.size > 0 ? <p>来源身份：{[...origins].join("、")}</p> : null}
          {usedAi ? <p className="ai-disclosure">AI 参与声明：本诗包含已采用的 AI 草稿或 AI 后改写内容。</p> : null}
        </footer>
      </div>
    );
  }
);
