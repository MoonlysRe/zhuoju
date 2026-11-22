import { similarityGradeLabel, type SimilarityMatch } from "./SimilarityDialog.js";
import type { SimilarityLineResult } from "./useSimilarityCheck.js";

const levelLabels = {
  exact: "完全一致",
  one_char: "只改一到两个字",
  high: "高度相似",
  thematic: "同题材措辞"
} as const;

export interface SimilarityAction {
  match: SimilarityMatch;
  target: SimilarityLineResult["target"];
}

interface PoemSimilarityReportProps {
  lineResults: SimilarityLineResult[];
  expiredLineIds?: string[];
  onKeepOriginal: (action: SimilarityAction) => void;
  onMarkQuote: (action: SimilarityAction) => void;
  onMarkAdaptation: (action: SimilarityAction) => void;
  onContinueEditing: (action: SimilarityAction) => void;
  onClose: () => void;
}

export function PoemSimilarityReport({
  lineResults,
  expiredLineIds = [],
  onKeepOriginal,
  onMarkQuote,
  onMarkAdaptation,
  onContinueEditing,
  onClose
}: PoemSimilarityReportProps) {
  return (
    <section
      aria-labelledby="poem-similarity-title"
      className="poem-similarity-report"
    >
      <div className="similarity-dialog-heading">
        <h2 id="poem-similarity-title">全篇相似古句检查结果</h2>
        <button
          className="secondary-action button-reset"
          onClick={onClose}
          type="button"
        >
          关闭检查结果
        </button>
      </div>
      <p>结果按句显示，正文不会自动变化。每条命中都需要你选择处理方式。</p>
      <div className="poem-similarity-groups">
        {lineResults.map(({ target, matches }, index) => {
          const headingId = `poem-similarity-line-${index}`;
          const expired = expiredLineIds.includes(target.lineId);
          return (
            <section
              aria-labelledby={headingId}
              className={`poem-similarity-group${expired ? " is-expired" : ""}`}
              key={target.lineId}
            >
              <h3 id={headingId}>
                第 {target.lineNumber} 句：“{target.text}”
              </h3>
              {expired ? (
                <p className="similarity-expired-note" role="status">
                  当前句已变化，结果已过期
                </p>
              ) : null}
              {matches.length === 0 ? (
                <p>没有发现需要处理的相似句。</p>
              ) : null}
              <div className="similarity-list">
                {matches.map((match) => {
                  const exactTextMatches =
                    target.text === match.source.lineText;
                  return (
                    <article
                      className="material-card"
                      key={`${match.source.id}-${match.level}`}
                    >
                      <div className="material-card-heading">
                        <div>
                          <h4>{levelLabels[match.level]}</h4>
                          <p>
                            {match.source.dynasty || "朝代待核"} ·{" "}
                            {match.source.author || "未署作者"} ·{" "}
                            {match.source.title} · {match.source.sourceName}
                          </p>
                        </div>
                        <span className="source-badge source-tier-web">
                          {similarityGradeLabel(match, target.text)}
                        </span>
                      </div>
                      <blockquote>{match.source.lineText}</blockquote>
                      {!exactTextMatches ? (
                        <p className="form-error">
                          原文不完全一致，只能标为化用。
                        </p>
                      ) : null}
                      <div className="similarity-actions">
                        <button
                          onClick={() =>
                            onKeepOriginal({ match, target })
                          }
                          type="button"
                        >
                          保留原创
                        </button>
                        <button
                          disabled={!exactTextMatches}
                          onClick={() => onMarkQuote({ match, target })}
                          type="button"
                        >
                          标为明示集句
                        </button>
                        <button
                          onClick={() =>
                            onMarkAdaptation({ match, target })
                          }
                          type="button"
                        >
                          标为化用
                        </button>
                        <button
                          onClick={() =>
                            onContinueEditing({ match, target })
                          }
                          type="button"
                        >
                          继续修改
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </section>
  );
}
