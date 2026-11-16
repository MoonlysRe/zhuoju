import type { CandidateItem } from "./candidateValidation.js";

interface CandidateCardProps {
  candidate: CandidateItem;
  onAdopt: (candidate: CandidateItem) => void;
  onRejectDirection?: ((candidate: CandidateItem) => void) | undefined;
}

const routeLabels = {
  safe: "稳妥",
  novel: "创新",
  contrarian: "反向"
} as const;

export function CandidateCard({
  candidate,
  onAdopt,
  onRejectDirection
}: CandidateCardProps) {
  return (
    <article className="candidate-card">
      <div className="candidate-card-heading">
        <span className="source-badge source-origin-user">{routeLabels[candidate.route]}</span>
        {candidate.isAiAssociation ? (
          <span className="source-badge source-tier-ai_association">AI 联想</span>
        ) : null}
      </div>
      <p className="candidate-text">{candidate.text}</p>
      <p>{candidate.reason}</p>
      <button
        className="secondary-action button-reset"
        onClick={() => onAdopt(candidate)}
        type="button"
      >
        采用此候选
      </button>
      {onRejectDirection ? (
        <button
          className="text-action"
          onClick={() => onRejectDirection(candidate)}
          type="button"
        >
          减少此类方向
        </button>
      ) : null}
    </article>
  );
}
