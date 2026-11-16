import { useState } from "react";

import { CandidateCard } from "./CandidateCard.js";
import {
  validateCandidateLocally,
  type CandidateItem,
  type CandidateValidationRequest
} from "./candidateValidation.js";

interface CandidatePanelProps {
  request: CandidateValidationRequest;
  candidates: CandidateItem[];
  onAdopt: (candidate: CandidateItem) => void;
  onRejectDirection?: ((candidate: CandidateItem) => void) | undefined;
}

export function CandidatePanel({
  request,
  candidates,
  onAdopt,
  onRejectDirection
}: CandidatePanelProps) {
  const [showNear, setShowNear] = useState(false);
  const validated = candidates.map((candidate) => ({
    candidate,
    state: validateCandidateLocally(request, candidate)
  }));
  const visible = validated.filter(
    ({ state }) => state === "valid" || (showNear && state === "near")
  );
  const nearCount = validated.filter(({ state }) => state === "near").length;

  return (
    <section className="candidate-panel" aria-labelledby="candidate-panel-title">
      <h2 id="candidate-panel-title">局部候选</h2>
      <p>采用前必须由你点击；锁定、字数、禁用词和必含词已在本地重新检查。</p>
      {nearCount > 0 ? (
        <button
          className="text-action"
          onClick={() => setShowNear((current) => !current)}
          type="button"
        >
          {showNear ? "收起接近可用候选" : "展开接近可用候选"}
        </button>
      ) : null}
      <div className="candidate-grid">
        {visible.map(({ candidate }) => (
          <CandidateCard
            key={`${candidate.route}-${candidate.text}`}
            candidate={candidate}
            onAdopt={onAdopt}
            onRejectDirection={onRejectDirection}
          />
        ))}
      </div>
    </section>
  );
}
