import { useEffect, useState, type ReactNode } from "react";

import type {
  ContextUpdateTarget,
  CreationContext,
  CreationStage
} from "@zhuoju/poetry-core";

import { ContextEvolutionDialog } from "./ContextEvolutionDialog.js";
import {
  ContextEvolutionErrorStatus,
  ContextEvolutionLoadingStatus
} from "./ContextEvolutionStatus.js";
import { InterpretationHistory } from "./InterpretationHistory.js";
import { getGlobalAnalysisState } from "../editor/contextSync.js";
import type { AllusionRecommendation } from "./allusionRecommendations.js";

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
    kind: "verified_allusion",
    heading: "正式典故",
    tierLabel: "有原典"
  },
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

interface ContextStageDisclosureProps {
  title: string;
  aside: string;
  defaultOpen: boolean;
  children: ReactNode;
}

function ContextStageDisclosure({
  title,
  aside,
  defaultOpen,
  children
}: ContextStageDisclosureProps) {
  const [open, setOpen] = useState(defaultOpen);

  useEffect(() => {
    setOpen(defaultOpen);
  }, [defaultOpen]);

  return (
    <details
      className="context-stage-disclosure"
      onToggle={(event) => setOpen(event.currentTarget.open)}
      open={open}
    >
      <summary>
        <span>{title}</span>
        <small>{aside}</small>
      </summary>
      {children}
    </details>
  );
}

export interface CreationContextPanelProps {
  context: CreationContext;
  interactive?: boolean;
  compact?: boolean;
  compactSeed?: string | undefined;
  onAnswerQuestion?: (questionId: string, answer: string) => void;
  onSelectDirection?: (directionId: string) => void;
  allusionRecommendations?: AllusionRecommendation[];
  onPinAllusion?: (recommendation: AllusionRecommendation) => void;
  onRejectAllusion?: (recommendation: AllusionRecommendation) => void;
  onFindMoreAllusions?: () => void;
  onReevaluate?: () => void;
  onOpenAi?: () => void;
  reevaluating?: boolean;
  onSubmitInterpretation?:
    | ((
        text: string,
        targets: ContextUpdateTarget[]
      ) => Promise<boolean>)
    | undefined;
  onContinueQuestions?: (() => void) | undefined;
  onRefreshDirections?: (() => void) | undefined;
  onRegenerateSkeleton?: (() => void) | undefined;
  onCancelEvolution?: (() => void) | undefined;
  contextEvolutionLoading?: boolean;
  contextEvolutionError?: string | null | undefined;
  contextEvolutionNotice?: string | null | undefined;
}

export function CreationContextPanel({
  context,
  interactive = true,
  compact = false,
  compactSeed,
  onAnswerQuestion,
  onSelectDirection,
  allusionRecommendations = [],
  onPinAllusion,
  onRejectAllusion,
  onFindMoreAllusions,
  onReevaluate,
  onOpenAi,
  reevaluating = false,
  onSubmitInterpretation,
  onContinueQuestions,
  onRefreshDirections,
  onRegenerateSkeleton,
  onCancelEvolution,
  contextEvolutionLoading = false,
  contextEvolutionError,
  contextEvolutionNotice
}: CreationContextPanelProps) {
  const [evolutionDialogOpen, setEvolutionDialogOpen] = useState(false);
  const bodyRevision = context.bodyRevision ?? 0;
  const globalAnalysisState = getGlobalAnalysisState(context);
  const seed = compact ? compactSeed : context.seed;
  const AllusionContainer = compact ? "details" : "section";
  const answeredQuestions = context.questions.filter(
    (question) => question.status === "answered"
  ).length;
  const selectedDirection = context.directions.find(
    (direction) => direction.status === "selected"
  );
  const referenceSections = referenceGroups
    .map((group) => ({
      ...group,
      items: context.references.filter(
        (reference) => reference.kind === group.kind
      )
    }))
    .filter((group) => group.items.length > 0);
  const visibleDirections = context.directions.filter(
    (direction) => direction.status !== "rejected"
  );
  const rejectedDirections = context.directions.filter(
    (direction) => direction.status === "rejected"
  );

  function renderDirection(
    direction: CreationContext["directions"][number],
    index: number
  ): ReactNode {
    return (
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
        <span className="context-direction-risk">
          风险：{direction.risk}
        </span>
        <small className="context-direction-origin">
          {directionSourceLabels[direction.origin]}
        </small>
      </button>
    );
  }

  return (
    <section
      className={compact ? "creation-context creation-context--compact" : "creation-context"}
      aria-labelledby="creation-context-title"
    >
      <div className="creation-context-heading">
        {compact ? <h3 id="creation-context-title">创作线索</h3> : <div>
          <p className="eyebrow">创作上下文</p>
          <h2 id="creation-context-title">{stageHeadings[context.stage]}</h2>
        </div>}
        <span className="context-stage">{!compact && "当前阶段 · "}{stageLabels[context.stage]}</span>
      </div>

      {interactive ? (
        <div className="context-sync-status" role="status">
          <span>
            正文第 {bodyRevision} 版 ·{" "}
            {globalAnalysisState === "current"
              ? "全局理解已同步"
              : globalAnalysisState === "stale"
                ? "全局理解需要同步"
                : "尚未生成全局理解"}
          </span>
          {onOpenAi ? (
            <button
              className="text-action"
              onClick={onOpenAi}
              type="button"
            >
              在 AI 助手中查看理解
            </button>
          ) : null}
        </div>
      ) : null}

      {context.derivedStale && onReevaluate ? (
        <div className="context-stale-note" role="status">
          <p>创作简报已修改，现有方向和骨架可能已经过期。</p>
          <button
            className="secondary-action button-reset"
            disabled={reevaluating}
            onClick={onReevaluate}
            type="button"
          >
            {reevaluating ? "正在重新推演…" : "重新推演方向"}
          </button>
        </div>
      ) : null}

      {seed && <blockquote className="creation-seed">“{seed}”</blockquote>}

      {interactive && onSubmitInterpretation ? (
        <div className="context-ai-actions">
          <button
            className="secondary-action button-reset"
            disabled={contextEvolutionLoading}
            onClick={() => setEvolutionDialogOpen(true)}
            type="button"
          >
            补充理解并更新
          </button>
        </div>
      ) : null}
      {contextEvolutionLoading && !evolutionDialogOpen ? (
        <ContextEvolutionLoadingStatus />
      ) : null}
      {contextEvolutionNotice ? (
        <p className="context-evolution-status" role="status" aria-live="polite">
          {contextEvolutionNotice}
        </p>
      ) : null}
      {contextEvolutionError && !evolutionDialogOpen ? (
        <ContextEvolutionErrorStatus message={contextEvolutionError} />
      ) : null}

      <ContextStageDisclosure
        aside={`${answeredQuestions}/${context.questions.length} 已确认`}
        defaultOpen={!compact && context.stage === "seed"}
        key={`questions-${context.stage}`}
        title="方向问题"
      >
        <div className="context-stage-disclosure-body">
          {interactive && onContinueQuestions ? (
            <button
              className="secondary-action button-reset"
              disabled={contextEvolutionLoading}
              onClick={onContinueQuestions}
              type="button"
            >
              {contextEvolutionLoading ? "正在追问…" : "继续追问"}
            </button>
          ) : null}
          {context.questions.map((question) => (
            <section
              className="context-question"
              key={question.id}
              aria-labelledby={`${question.id}-prompt`}
            >
              <p className="context-kicker">
                先确认一个方向 · {questionSourceLabels[question.origin]}
                {question.round && question.round > 1
                  ? ` · 第 ${question.round} 轮追问`
                  : ""}
              </p>
              <h3 id={`${question.id}-prompt`}>{question.prompt}</h3>
              <p>{question.whyItMatters}</p>
              <div
                aria-labelledby={`${question.id}-prompt`}
                className="context-choice-row"
                role="radiogroup"
              >
                {question.options.map((option) => (
                  <label
                    className={`context-choice${question.answer === option ? " is-selected" : ""}`}
                    key={option}
                  >
                    <input
                      checked={question.answer === option}
                      disabled={!interactive}
                      name={question.id}
                      onChange={() => onAnswerQuestion?.(question.id, option)}
                      type="radio"
                    />
                    <span>{option}</span>
                  </label>
                ))}
              </div>
            </section>
          ))}
        </div>
      </ContextStageDisclosure>

      <ContextStageDisclosure
        aside={selectedDirection?.title ?? `${context.directions.length} 条`}
        defaultOpen={
          !compact && !selectedDirection &&
          (context.stage === "seed" || context.stage === "intent")
        }
        key={`directions-${context.stage}-${selectedDirection?.id ?? "none"}`}
        title={selectedDirection ? "已选方向" : "选择创作方向"}
      >
        <div className="context-stage-disclosure-body">
          <section className="context-directions" aria-labelledby="context-directions-title">
            <div className="context-section-heading">
              <div>
                <p className="context-kicker">可以走的路</p>
                <h3 id="context-directions-title">可探索方向</h3>
              </div>
              <span>{visibleDirections.length} 条</span>
            </div>
            {interactive && onRefreshDirections ? (
              <button
                className="secondary-action button-reset"
                disabled={contextEvolutionLoading}
                onClick={onRefreshDirections}
                type="button"
              >
                {contextEvolutionLoading ? "正在更新路线…" : "AI 更新路线"}
              </button>
            ) : null}
            <div className="context-direction-grid">
              {visibleDirections.map((direction) =>
                renderDirection(
                  direction,
                  context.directions.indexOf(direction)
                )
              )}
            </div>
            {rejectedDirections.length > 0 ? (
              <details className="context-rejected-directions">
                <summary>
                  已拒绝方向
                  <small>{rejectedDirections.length} 条</small>
                </summary>
                <div className="context-direction-grid">
                  {rejectedDirections.map((direction) =>
                    renderDirection(
                      direction,
                      context.directions.indexOf(direction)
                    )
                  )}
                </div>
              </details>
            ) : null}
          </section>
        </div>
      </ContextStageDisclosure>

      {context.skeleton.length > 0 ? (
        <section className="context-skeleton" aria-labelledby="context-skeleton-title">
          <div className="context-section-heading">
            <div>
              <p className="context-kicker">结构已经长出来</p>
              <h3 id="context-skeleton-title">骨架预览</h3>
            </div>
            {interactive && onRegenerateSkeleton ? (
              <button
                className="secondary-action button-reset"
                disabled={
                  contextEvolutionLoading || !selectedDirection
                }
                onClick={onRegenerateSkeleton}
                type="button"
              >
                {contextEvolutionLoading ? "正在重算骨架…" : "重新生成骨架"}
              </button>
            ) : null}
          </div>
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

      <InterpretationHistory interpretations={context.interpretations} />

      <AllusionContainer
        className="context-allusion-recommendations"
        aria-labelledby="context-allusions-title"
      >
        {compact ? <summary>
          <span id="context-allusions-title">典故推荐</span>
          <small>{allusionRecommendations.length} 条</small>
        </summary> : <div className="context-section-heading">
          <div>
            <p className="context-kicker">从当前创作上下文找到</p>
            <h3 id="context-allusions-title">典故推荐</h3>
          </div>
          <span>{allusionRecommendations.length} 条</span>
        </div>}
        {allusionRecommendations.length > 0 ? (
          <div className="context-allusion-grid">
            {allusionRecommendations.map((recommendation) => (
              <article
                className="context-allusion-card"
                key={recommendation.allusion.id}
              >
                <div className="context-reference-heading">
                  <h4>{recommendation.allusion.headword}</h4>
                  <span>
                    {recommendation.allusion.status === "verified"
                      ? "有原典"
                      : recommendation.allusion.status === "candidate"
                        ? "待核实"
                        : "AI 联想"}
                  </span>
                </div>
                <p>{recommendation.allusion.summary}</p>
                <small>{recommendation.reason}</small>
                <div className="context-choice-row">
                  <button
                    className="context-choice"
                    disabled={!interactive}
                    onClick={() => onPinAllusion?.(recommendation)}
                    type="button"
                  >
                    固定典故“{recommendation.allusion.headword}”
                  </button>
                  <button
                    className="context-choice"
                    disabled={!interactive}
                    onClick={() => onRejectAllusion?.(recommendation)}
                    type="button"
                  >
                    拒绝典故“{recommendation.allusion.headword}”
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p>暂无足够相关的典故；不会用弱相关结果填充。</p>
        )}
        {onFindMoreAllusions ? (
          <button
            className="secondary-action button-reset"
            disabled={!interactive}
            onClick={onFindMoreAllusions}
            type="button"
          >
            查看更多典故
          </button>
        ) : null}
      </AllusionContainer>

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

      {onSubmitInterpretation ? (
        <ContextEvolutionDialog
          error={contextEvolutionError}
          loading={contextEvolutionLoading}
          onCancel={onCancelEvolution}
          onClose={() => setEvolutionDialogOpen(false)}
          onSubmit={onSubmitInterpretation}
          open={evolutionDialogOpen}
          selectedDirectionId={selectedDirection?.id ?? null}
        />
      ) : null}
    </section>
  );
}
