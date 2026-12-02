import { checkPoem, FORM_LAYOUTS, type PoemProject, type TextRange, type MeterIssue } from "@zhuoju/poetry-core";
import { useMemo, useState } from "react";

import type { CandidateItem } from "./candidateValidation.js";

interface CandidateCardProps {
  candidate: CandidateItem;
  project: PoemProject;
  lineIndex: number;
  range: TextRange | null;
  sources?: Array<{ id: string; sourceName: string }> | undefined;
  onTrial?: ((candidate: CandidateItem) => void) | undefined;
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
  project,
  lineIndex,
  range,
  sources = [],
  onTrial,
  onAdopt,
  onRejectDirection
}: CandidateCardProps) {
  const [pending, setPending] = useState(false);
  const [adopted, setAdopted] = useState(false);
  const [adoptionError, setAdoptionError] = useState<string | null>(null);
  const line = project.lines[lineIndex]!;
  const fullText = range
    ? line.text.slice(0, range.start) + candidate.text + line.text.slice(range.end)
    : candidate.text;
  const preview = useMemo(() => {
    const lines = project.lines.map((item, i) => i === lineIndex ? { ...item, text: fullText } : item);
    const length = project.form && FORM_LAYOUTS[project.form.type].charactersPerLine;
    const complete = length && lines.every((item) => item.text.length === length);
    if (!complete) return { summary: "全诗写齐后可校验格律", issues: [] };
    const before = checkPoem(project);
    const after = checkPoem({ ...project, lines });
    const key = (issue: MeterIssue) => JSON.stringify([issue.category, issue.lineIndex, issue.charIndex, issue.message]);
    const existing = new Set(before.issues.map(key));
    const issues = after.issues.filter((issue) => !existing.has(key(issue)));
    const rhyme = issues.find((issue) => issue.category === "rhyme");
    const uncertain = after.issues.find((issue) => issue.category === "unsupported");
    const summary = rhyme?.message ?? uncertain?.message ??
      (issues.length ? `替入后新增 ${issues.length} 条格律提示` : "替入后未新增格律提示");
    return { summary, issues };
  }, [project, lineIndex, fullText]);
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
      {range && fullText !== candidate.text && <p>全句 · {fullText}</p>}
      <p className="candidate-meter">{preview.summary}</p>
      <details className="candidate-reason">
        <summary>查看推敲理由</summary>
        <p>{candidate.reason}</p>
        {preview.issues.filter((issue) => issue.message !== preview.summary).map((issue, index) =>
          <p key={index}>{issue.message}</p>)}
        {sourceNames.length > 0 && (
          <p className="candidate-evidence">
            依据：{Array.from(new Set(sourceNames)).join("、")}
          </p>
        )}
      </details>
      <div className="candidate-actions">
        {onTrial && <button type="button" className="secondary-action" onClick={() => onTrial(candidate)}>试读并留作备选</button>}
        <button
          className="secondary-action button-reset"
          disabled={pending || adopted}
          onClick={() => void adoptCandidate()}
          type="button"
        >
          {pending ? "正在采用…" : adopted ? "已采用" : `采用到第 ${lineIndex + 1} 句`}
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
      </div>
      {adoptionError ? <p role="alert">{adoptionError}</p> : null}
    </article>
  );
}
