import type { PoemProject, TextRange } from "@zhuoju/poetry-core";
import { useState } from "react";

import { CandidateCard } from "./CandidateCard.js";
import {
  validateCandidateLocally,
  type CandidateRoute,
  type CandidateItem,
  type CandidateValidationRequest
} from "./candidateValidation.js";

interface CandidatePanelProps {
  project: PoemProject;
  lineIndex: number;
  range?: TextRange | null;
  request: CandidateValidationRequest;
  candidates: CandidateItem[];
  sources?: Array<{ id: string; sourceName: string }> | undefined;
  onTrial?: ((candidate: CandidateItem) => void) | undefined;
  onAdopt: (candidate: CandidateItem) => Promise<boolean>;
  onRejectDirection?: ((candidate: CandidateItem) => void) | undefined;
  onRestoreDirections?: (() => void) | undefined;
}

const routeLabels: Record<CandidateRoute, string> = {
  safe: "稳妥",
  novel: "创新",
  contrarian: "反向"
};

export function CandidatePanel({
  project, lineIndex, range = null,
  request,
  candidates,
  sources = [],
  onTrial,
  onAdopt,
  onRejectDirection,
  onRestoreDirections
}: CandidatePanelProps) {
  const [showNear, setShowNear] = useState(false);
  const [hiddenRoutes, setHiddenRoutes] = useState<Set<CandidateRoute>>(
    () => new Set()
  );
  const [feedback, setFeedback] = useState<string | null>(null);
  const validated = candidates.map((candidate) => ({
    candidate,
    state: validateCandidateLocally(request, candidate)
  }));
  const visible = validated.filter(
    ({ candidate, state }) =>
      !hiddenRoutes.has(candidate.route) &&
      (state === "valid" || (showNear && state === "near"))
  );
  const nearCount = validated.filter(({ state }) => state === "near").length;
  const invalidCount = validated.filter(
    ({ state }) => state === "invalid"
  ).length;
  const allInvalid = validated.length > 0 && invalidCount === validated.length;

  function rejectDirection(candidate: CandidateItem): void {
    const sameDirection = candidates.filter(
      (item) => item.route === candidate.route
    ).length;
    onRejectDirection?.(candidate);
    setHiddenRoutes((current) => {
      const next = new Set(current);
      next.add(candidate.route);
      return next;
    });
    setFeedback(
      `已减少“${routeLabels[candidate.route]}”方向，隐藏 ${sameDirection} 条候选。后续请求会优先显示其他方向。`
    );
  }

  function restoreDirections(): void {
    setHiddenRoutes(new Set());
    setFeedback(null);
    onRestoreDirections?.();
  }

  return (
    <section className="candidate-panel" aria-labelledby="candidate-panel-title">
      <h2 id="candidate-panel-title">第 {lineIndex + 1} 句候选</h2>
      {onTrial && <small>试读过的句子会留在本句备选中。</small>}
      {nearCount > 0 ? (
        <button
          className="text-action"
          onClick={() => setShowNear((current) => !current)}
          type="button"
        >
          {showNear ? "收起接近可用候选" : "展开接近可用候选"}
        </button>
      ) : null}
      {invalidCount > 0 ? (
        <p className="candidate-rejected-count" role="status">
          {invalidCount} 条候选因锁定或约束被拦截。
        </p>
      ) : null}
      {hiddenRoutes.size > 0 ? (
        <div className="candidate-filter-feedback" role="status">
          <span>{feedback}</span>
          <button
            className="text-action"
            onClick={restoreDirections}
            type="button"
          >
            恢复全部方向
          </button>
        </div>
      ) : null}
      <div className="candidate-grid">
        {visible.map(({ candidate }) => (
          <CandidateCard
            key={`${candidate.route}-${candidate.text}`}
            candidate={candidate}
            project={project}
            lineIndex={lineIndex}
            range={range}
            sources={sources}
            onTrial={onTrial}
            onAdopt={onAdopt}
            onRejectDirection={
              onRejectDirection ? rejectDirection : undefined
            }
          />
        ))}
      </div>
      {visible.length === 0 ? (
        <p className="candidate-empty">
          {allInvalid
            ? "模型返回的候选均未通过锁定或约束检查，正文和锁定内容没有变化。请重试。"
            : hiddenRoutes.size > 0
              ? "当前可用候选都在已减少的方向中，可以恢复方向或重新生成。"
              : "当前没有可直接采用的候选，可以展开接近项或重新生成。"}
        </p>
      ) : null}
    </section>
  );
}
