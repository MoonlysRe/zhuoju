export type SimilarityLevel = "exact" | "one_char" | "high" | "thematic";

export interface SimilaritySource {
  id: string;
  lineText: string;
  title: string;
  author: string;
  dynasty: string;
  sourceName: string;
  sourceUrl?: string | undefined;
}

export interface SimilarityMatch {
  level: SimilarityLevel;
  score: number;
  source: SimilaritySource;
}

interface SimilarityDialogProps {
  matches: SimilarityMatch[];
  currentText?: string | undefined;
  onKeepOriginal: (match: SimilarityMatch) => void;
  onMarkQuote: (match: SimilarityMatch) => void;
  onMarkAdaptation: (match: SimilarityMatch) => void;
  onContinueEditing: (match: SimilarityMatch) => void;
}

const levelLabels: Record<SimilarityLevel, string> = {
  exact: "完全一致",
  one_char: "只改一到两个字",
  high: "高度相似",
  thematic: "同题材措辞"
};

export function SimilarityDialog({
  matches,
  currentText,
  onKeepOriginal,
  onMarkQuote,
  onMarkAdaptation,
  onContinueEditing
}: SimilarityDialogProps) {
  return (
    <section className="similarity-dialog" aria-labelledby="similarity-title">
      <h2 id="similarity-title">相似古句检查</h2>
      <p>检查不会自动触发或替换正文。每条命中都需要你选择处理方式。</p>

      {matches.length === 0 ? <p>没有发现需要处理的相似句。</p> : null}
      <div className="similarity-list">
        {matches.map((match) => {
          const exactTextMatches =
            currentText === undefined || currentText === match.source.lineText;
          return (
            <article className="material-card" key={`${match.source.id}-${match.level}`}>
              <div className="material-card-heading">
                <div>
                  <h3>{levelLabels[match.level]}</h3>
                  <p>
                    {match.source.author || "未署作者"} · {match.source.title}
                  </p>
                </div>
                <span className="source-badge source-tier-web">
                  {Math.round(match.score * 100)}%
                </span>
              </div>
              <blockquote>{match.source.lineText}</blockquote>
              {!exactTextMatches ? (
                <p className="form-error">原文不完全一致，只能标为化用。</p>
              ) : null}
              <div className="similarity-actions">
                <button onClick={() => onKeepOriginal(match)} type="button">
                  保留原创
                </button>
                <button
                  disabled={!exactTextMatches}
                  onClick={() => onMarkQuote(match)}
                  type="button"
                >
                  标为明示集句
                </button>
                <button onClick={() => onMarkAdaptation(match)} type="button">
                  标为化用
                </button>
                <button onClick={() => onContinueEditing(match)} type="button">
                  继续修改
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
