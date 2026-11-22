import { useEffect, useRef } from "react";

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

export interface SimilarityTarget {
  lineId: string;
  lineNumber: number;
  text: string;
}

interface SimilarityDialogProps {
  target: SimilarityTarget;
  matches: SimilarityMatch[];
  onKeepOriginal: (match: SimilarityMatch) => void;
  onMarkQuote: (match: SimilarityMatch) => void;
  onMarkAdaptation: (match: SimilarityMatch) => void;
  onContinueEditing: (match: SimilarityMatch) => void;
  onClose: () => void;
}

/**
 * A raw percentage reads the same for "只改一到两个字" and "同题材措辞" even
 * though they mean very different things. Show what the level actually claims;
 * keep the exact match ratio in the title for anyone who wants it.
 */
export function similarityGradeLabel(
  match: SimilarityMatch,
  targetText: string
): string {
  if (match.level === "exact") {
    return "逐字一致";
  }
  if (match.level === "one_char") {
    const length = Array.from(
      targetText.replace(/[\s，。！？；：、,.!?;:]/gu, "")
    ).length;
    const differences = Math.max(1, Math.round((1 - match.score) * length));
    return `差 ${differences} 字`;
  }
  if (match.level === "thematic") {
    return "题材相关";
  }
  return `${Math.round(match.score * 100)}%`;
}

const levelLabels: Record<SimilarityLevel, string> = {
  exact: "完全一致",
  one_char: "只改一到两个字",
  high: "高度相似",
  thematic: "同题材措辞"
};

export function SimilarityDialog({
  target,
  matches,
  onKeepOriginal,
  onMarkQuote,
  onMarkAdaptation,
  onContinueEditing,
  onClose
}: SimilarityDialogProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const previousMatchCount = useRef(matches.length);

  useEffect(() => {
    if (matches.length > 0) {
      listRef.current?.scrollIntoView?.({ block: "nearest" });
      if (previousMatchCount.current > matches.length) {
        listRef.current
          ?.querySelector<HTMLButtonElement>(
            ".similarity-actions button:not(:disabled)"
          )
          ?.focus();
      }
    }
    previousMatchCount.current = matches.length;
  }, [matches.length]);

  return (
    <section className="similarity-dialog" aria-labelledby="similarity-title">
      <div className="similarity-dialog-heading">
        <h2 id="similarity-title">相似古句检查</h2>
        <button
          className="secondary-action button-reset"
          onClick={onClose}
          type="button"
        >
          关闭检查结果
        </button>
      </div>
      <p>检查不会自动触发或替换正文。每条命中都需要你选择处理方式。</p>
      <p className="similarity-target" aria-live="polite">
        正在处理第 {target.lineNumber} 句：“{target.text}”
      </p>

      {matches.length === 0 ? <p>没有发现需要处理的相似句。</p> : null}
      <div className="similarity-list" ref={listRef}>
        {matches.map((match) => {
          const exactTextMatches =
            target.text === match.source.lineText;
          return (
            <article className="material-card" key={`${match.source.id}-${match.level}`}>
              <div className="material-card-heading">
                <div>
                  <h3>{levelLabels[match.level]}</h3>
                  <p>
                    {match.source.dynasty || "朝代待核"} ·{" "}
                    {match.source.author || "未署作者"} · {match.source.title} ·{" "}
                    {match.source.sourceName}
                  </p>
                </div>
                <span className="source-badge source-tier-web">
                  {similarityGradeLabel(match, target.text)}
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
