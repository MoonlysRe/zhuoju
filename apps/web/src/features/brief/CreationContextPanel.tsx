import type { CreationContext, CreationStage } from "@zhuoju/poetry-core";

const stageLabels: Record<CreationStage, string> = {
  seed: "种子",
  intent: "意图",
  skeleton: "骨架",
  partial: "半稿",
  full: "全篇"
};

const stageHeadings: Record<CreationStage, string> = {
  seed: "我正在理解你的种子",
  intent: "已经确认的创作方向",
  skeleton: "正在生长的写作骨架",
  partial: "半稿与当前创作上下文",
  full: "全篇创作上下文"
};

const referenceGroups = [
  {
    kind: "corpus_line",
    heading: "本地古句",
    tierLabel: "二手材料"
  },
  {
    kind: "allusion_candidate",
    heading: "待核实典故",
    tierLabel: "待核实"
  },
  {
    kind: "web_evidence",
    heading: "网页线索",
    tierLabel: "需核验"
  },
  {
    kind: "ai_association",
    heading: "AI 联想",
    tierLabel: "非历史证据"
  }
] as const;

const questionSourceLabels = {
  local: "本地引导",
  ai: "AI 提问",
  user: "已确认"
} as const;

const directionSourceLabels = {
  local: "本地模板",
  ai: "AI 路线",
  user: "你已选择"
} as const;

export interface CreationContextPanelProps {
  context: CreationContext;
  interactive?: boolean;
  onAnswerQuestion?: (questionId: string, answer: string) => void;
  onSelectDirection?: (directionId: string) => void;
}

export function CreationContextPanel({
  context,
  interactive = true,
  onAnswerQuestion,
  onSelectDirection
}: CreationContextPanelProps) {
  const bodyRevision = context.bodyRevision ?? 0;
  const globalAnalysisState = !context.globalAnalysis
    ? "unsynced"
    : context.globalAnalysis.basisBodyRevision === bodyRevision
      ? "current"
      : "stale";
  const referenceSections = referenceGroups
    .map((group) => ({
      ...group,
      items: context.references.filter(
        (reference) => reference.kind === group.kind
      )
    }))
    .filter((group) => group.items.length > 0);

  return (
    <section className="creation-context" aria-labelledby="creation-context-title">
      <div className="creation-context-heading">
        <div>
          <p className="eyebrow">创作上下文</p>
          <h2 id="creation-context-title">{stageHeadings[context.stage]}</h2>
        </div>
        <span className="context-stage">当前阶段 · {stageLabels[context.stage]}</span>
      </div>

      {interactive ? (
        <p className="context-sync-status" role="status">
          正文第 {bodyRevision} 版 ·{" "}
          {globalAnalysisState === "current"
            ? "全局理解已同步"
            : globalAnalysisState === "stale"
              ? "全局理解需要同步"
              : "尚未生成全局理解"}
        </p>
      ) : null}

      <blockquote className="creation-seed">“{context.seed}”</blockquote>

      {context.questions.map((question) => (
        <section
          className="context-question"
          key={question.id}
          aria-labelledby={`${question.id}-prompt`}
        >
          <p className="context-kicker">
            先确认一个方向 · {questionSourceLabels[question.origin]}
          </p>
          <h3 id={`${question.id}-prompt`}>{question.prompt}</h3>
          <p>{question.whyItMatters}</p>
          <div className="context-choice-row">
            {question.options.map((option) => (
              <button
                aria-pressed={question.answer === option}
                className="context-choice"
                disabled={!interactive}
                key={option}
                onClick={() => onAnswerQuestion?.(question.id, option)}
                type="button"
              >
                {option}
              </button>
            ))}
          </div>
        </section>
      ))}

      <section className="context-directions" aria-labelledby="context-directions-title">
        <div className="context-section-heading">
          <div>
            <p className="context-kicker">可以走的路</p>
            <h3 id="context-directions-title">可探索方向</h3>
          </div>
          <span>{context.directions.length} 条</span>
        </div>
        <div className="context-direction-grid">
          {context.directions.map((direction, index) => (
            <button
              aria-pressed={direction.status === "selected"}
              className={`context-direction${direction.status === "selected" ? " is-selected" : ""}`}
              disabled={!interactive}
              key={direction.id}
              onClick={() => onSelectDirection?.(direction.id)}
              type="button"
            >
              <span className="context-direction-index">
                {String(index + 1).padStart(2, "0")}
              </span>
              <strong>{direction.title}</strong>
              <span>{direction.structure}</span>
              <span className="context-direction-risk">风险：{direction.risk}</span>
              <small className="context-direction-origin">
                {directionSourceLabels[direction.origin]}
              </small>
            </button>
          ))}
        </div>
      </section>

      {context.skeleton.length > 0 ? (
        <section className="context-skeleton" aria-labelledby="context-skeleton-title">
          <p className="context-kicker">结构已经长出来</p>
          <h3 id="context-skeleton-title">骨架预览</h3>
          <ol>
            {context.skeleton.map((slot) => (
              <li key={slot.id}>
                <strong>{slot.role}</strong>
                <span>{slot.purpose}</span>
                {slot.materialDirection ? (
                  <small>材料方向：{slot.materialDirection}</small>
                ) : null}
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {referenceSections.length > 0 ? (
        <section className="context-references" aria-labelledby="context-references-title">
          <p className="context-kicker">可以翻看的材料</p>
          <h3 id="context-references-title">参考资料</h3>
          <div className="context-reference-groups">
            {referenceSections.map((group) => (
              <section key={group.kind} aria-labelledby={`reference-${group.kind}`}>
                <div className="context-reference-heading">
                  <h4 id={`reference-${group.kind}`}>{group.heading}</h4>
                  <span>{group.tierLabel}</span>
                </div>
                <ul>
                  {group.items.map((reference) => (
                    <li key={reference.id}>
                      <p>{reference.text}</p>
                      <small>{reference.sourceName}</small>
                      {reference.sourceUrl ? (
                        <a href={reference.sourceUrl} rel="noreferrer" target="_blank">
                          查看来源
                        </a>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </section>
      ) : null}
    </section>
  );
}
