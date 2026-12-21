export type ImageryAiLevel = "same_imagery" | "related" | "unrelated";

export interface ImageryAiVerdict {
  level: ImageryAiLevel;
  reason: string;
}

export interface ImageryTerm {
  term: string;
  category: string;
}

export interface ImagerySource {
  id: string;
  lineText: string;
  title: string;
  author: string;
  dynasty: string;
  sourceName: string;
  sourceUrl?: string | undefined;
}

export interface ImageryMatch {
  score: number;
  sharedTerms: string[];
  sharedCategories: string[];
  moods: string[];
  source: ImagerySource;
  ai?: ImageryAiVerdict | undefined;
}

export type ImageryAiStatus = "disabled" | "unconfigured" | "applied" | "failed";

export interface ImageryAiState {
  status: ImageryAiStatus;
}

export interface ImageryTarget {
  lineId: string;
  lineNumber: number;
  text: string;
}

const aiLevelLabels: Record<ImageryAiLevel, string> = {
  same_imagery: "同一意象",
  related: "意象相关",
  unrelated: "意象不同"
};

interface ImageryDialogProps {
  target: ImageryTarget;
  queryTerms: ImageryTerm[];
  queryMoods: string[];
  matches: ImageryMatch[];
  ai: ImageryAiState;
  aiConfigured: boolean;
  onRequestAiReview: () => void;
  onClose: () => void;
}

function scorePercent(score: number): number {
  return Math.round(Math.min(1, Math.max(0, score)) * 100);
}

function aiStatusText(ai: ImageryAiState): string {
  if (ai.status === "applied") {
    return "AI 已复核，结果按判断重排；AI 判断不是文献证据。";
  }
  if (ai.status === "failed") {
    return "AI 复核没有完成，以下仍是词表结果。";
  }
  if (ai.status === "unconfigured") {
    return "AI 尚未配置，以下只是词表结果。";
  }
  return "";
}

/**
 * Read-only by design: an imagery match is a vocabulary recall, not a
 * bibliographic hit, so this panel deliberately has no "标为明示集句" action.
 */
export function ImageryDialog({
  target,
  queryTerms,
  queryMoods,
  matches,
  ai,
  aiConfigured,
  onRequestAiReview,
  onClose
}: ImageryDialogProps) {
  const statusText = aiStatusText(ai);

  return (
    <section className="imagery-dialog" aria-labelledby="imagery-title">
      <div className="imagery-dialog-heading">
        <h2 id="imagery-title">意象相近</h2>
        <button
          className="secondary-action button-reset"
          onClick={onClose}
          type="button"
        >
          关闭意象结果
        </button>
      </div>
      <p className="imagery-target" aria-live="polite">
        正在处理第 {target.lineNumber} 句：“{target.text}”
      </p>

      <div className="imagery-query">
        {queryTerms.length > 0 ? (
          <>
            <ul className="imagery-terms" aria-label="识别到的意象词">
              {queryTerms.map((queryTerm) => (
                <li
                  className="imagery-term"
                  key={`${queryTerm.term}-${queryTerm.category}`}
                >
                  {queryTerm.term}·{queryTerm.category}
                </li>
              ))}
            </ul>
            {queryMoods.length > 0 ? (
              <p className="imagery-moods">意境基调：{queryMoods.join("·")}</p>
            ) : null}
          </>
        ) : (
          <p className="imagery-empty">词表没有识别到这句里的意象。</p>
        )}
      </div>

      {aiConfigured && matches.length > 0 ? (
        <div className="imagery-ai-review">
          <button
            className="secondary-action button-reset"
            onClick={onRequestAiReview}
            type="button"
          >
            让 AI 复核意境
          </button>
          <span>AI 只评判下列候选，不会新增出处，也不参与集句判定。</span>
        </div>
      ) : null}

      {statusText ? (
        <p className="imagery-status" role="status">
          {statusText}
        </p>
      ) : null}

      {matches.length === 0 ? (
        <p className="imagery-empty">
          词表没有找到写同类意象的前人句子。
        </p>
      ) : (
        <div className="imagery-list">
          {matches.map((match) => {
            const percent = scorePercent(match.score);
            const title = match.source.title || "篇名待核";
            return (
              <article
                className="material-card imagery-card"
                key={match.source.id}
              >
                <div className="material-card-heading">
                  <div>
                    <h3>《{title}》</h3>
                    <p>
                      {match.source.dynasty || "朝代待核"} ·{" "}
                      {match.source.author || "未署作者"} · 《{title}》 ·{" "}
                      {match.source.sourceName || "来源待核"}
                    </p>
                  </div>
                  <span className="imagery-score-badge">{percent}%</span>
                </div>

                <div className="imagery-score" aria-hidden="true">
                  <span className="imagery-score-track">
                    <span
                      className="imagery-score-fill"
                      style={{ width: `${percent}%` }}
                    />
                  </span>
                  <span className="imagery-score-value">
                    意象相近度 {percent}%
                  </span>
                </div>

                <div className="imagery-shared">
                  <span className="imagery-shared-label">共同意象</span>
                  <ul className="imagery-terms" aria-label="共同意象">
                    {match.sharedTerms.map((sharedTerm) => (
                      <li className="imagery-term" key={sharedTerm}>
                        {sharedTerm}
                      </li>
                    ))}
                  </ul>
                </div>

                <blockquote>{match.source.lineText}</blockquote>

                {match.ai ? (
                  <p className="ai-verdict">
                    <span className="ai-verdict-label">AI 判断</span>
                    <span className="ai-verdict-level">
                      {aiLevelLabels[match.ai.level] ?? "AI 判断"}
                    </span>
                    <span className="ai-verdict-reason">
                      {match.ai.reason}
                    </span>
                  </p>
                ) : null}
              </article>
            );
          })}
        </div>
      )}

      <p className="imagery-note">
        按意象词表匹配，不是文献命中；结果只作参考，正文不会自动变化。
      </p>
    </section>
  );
}
