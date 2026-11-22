import { useState } from "react";

import type { CandidateItem } from "./candidateValidation.js";

interface CandidateCardProps {
  candidate: CandidateItem;
  sources?: Array<{ id: string; sourceName: string }> | undefined;
  onAdopt: (candidate: CandidateItem) => Promise<boolean>;
  onRejectDirection?: ((candidate: CandidateItem) => void) | undefined;
}

const routeLabels = {
  safe: "稳妥",
  novel: "创新",
  contrarian: "反向"
} as const;

export function CandidateCard({
  candidate,
  sources = [],
  onAdopt,
  onRejectDirection
}: CandidateCardProps) {
  const [pending, setPending] = useState(false);
  const [adopted, setAdopted] = useState(false);
  const [adoptionError, setAdoptionError] = useState<string | null>(null);
  const sourceNames = candidate.evidenceIds.flatMap((evidenceId) => {
    const source = sources.find((item) => item.id === evidenceId);
    return source ? [source.sourceName] : [];
  });

  async function adoptCandidate(): Promise<void> {
    if (pending || adopted) {
      return;
    }
    setPending(true);
    setAdoptionError(null);
    try {
      const succeeded = await onAdopt(candidate);
      if (succeeded) {
        setAdopted(true);
      } else {
        setAdoptionError("采用失败，请重试");
      }
    } catch {
      setAdoptionError("采用失败，请重试");
    } finally {
      setPending(false);
    }
  }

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
      {sourceNames.length > 0 ? (
        <p className="candidate-evidence">
          依据：{Array.from(new Set(sourceNames)).join("、")}
        </p>
      ) : null}
      <button
        className="secondary-action button-reset"
        disabled={pending || adopted}
        onClick={() => void adoptCandidate()}
        type="button"
      >
        {pending ? "正在采用…" : adopted ? "已采用" : "采用此候选"}
      </button>
      {adoptionError ? <p role="alert">{adoptionError}</p> : null}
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
