import { forwardRef } from "react";

import {
  ORIGIN_LABELS,
  SOURCE_TIER_LABELS,
  type PoemProject
} from "@zhuoju/poetry-core";
import type { StudioArtwork } from "../../assets/artworks";
import { ScrollFrame } from "../../app/ScrollFrame";

import {
  buildSourceArchive,
  formatSourceArchiveRange
} from "./toText.js";

interface PoemCardProps {
  project: PoemProject;
  signature: string;
  artwork?: StudioArtwork | undefined;
}

export const PoemCard = forwardRef<HTMLDivElement, PoemCardProps>(
  function PoemCard({ project, signature, artwork }, ref) {
    const archive = buildSourceArchive(project);
    const usedAi =
      project.adoptedAiRecords.length > 0 ||
      project.lines.some((line) =>
        line.spans.some((span) => span.origin === "ai" || span.origin === "ai_edited")
      );

    return (
      <div ref={ref} className={`poem-card${artwork ? " has-artwork" : ""}`} data-testid="poem-card">
        {artwork && <img className="poem-card-photo" alt="" src={artwork.image} />}
        <ScrollFrame className="poem-card-frame" />
        <div className="poem-card-content">
          <h2>{project.title || "未命名诗稿"}</h2>
          <div className="poem-card-lines">
            {project.lines.map((line) => (
              <p key={line.id}>{line.text}</p>
            ))}
          </div>
          <p className="poem-card-signature">{signature.trim() || "佚名"}</p>
        </div>
        <footer className="poem-card-sources">
          <strong>来源声明</strong>
          {archive.length > 0 ? (
            <section aria-label="逐句来源档案">
              <h3>逐句来源档案</h3>
              <ol>
                {archive.map((entry) => (
                  <li
                    key={`${entry.kind}-${entry.lineNumber}-${entry.start}-${entry.end}-${entry.sourceId ?? entry.aiRecordId}`}
                  >
                    <strong>{`第 ${entry.lineNumber} 句 · ${ORIGIN_LABELS[entry.origin]}`}</strong>
                    <p>{`字符范围：${formatSourceArchiveRange(entry)}`}</p>
                    <p>{`${entry.dynasty} · ${entry.author} · 《${entry.title}》`}</p>
                    <p>{`来源：${entry.sourceName} · ${SOURCE_TIER_LABELS[entry.sourceTier]}`}</p>
                    <p>
                      URL：
                      {entry.sourceUrl ? (
                        <a href={entry.sourceUrl}>{entry.sourceUrl}</a>
                      ) : (
                        "未登记"
                      )}
                    </p>
                    <p>{`检索时间：${entry.retrievedAt ?? "未登记"}`}</p>
                    <p>{`原文：${entry.originalText}`}</p>
                    <p>{`数据版本：${entry.dataVersion}`}</p>
                  </li>
                ))}
              </ol>
            </section>
          ) : (
            <p>正文由用户输入或组织；未登记逐句来源。</p>
          )}
          {usedAi ? <p className="ai-disclosure">AI 参与声明：本诗包含已采用的 AI 草稿或 AI 后改写内容。</p> : null}
          {artwork && <p className="poem-card-photo-credit">
            {artwork.credit} · <a href={artwork.source}>《{artwork.title}》</a> · 大都会艺术博物馆
          </p>}
        </footer>
      </div>
    );
  }
);
