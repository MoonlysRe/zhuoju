import type { ReactNode } from "react";
import type {
  ContextUpdateTarget,
  PoemProject
} from "@zhuoju/poetry-core";

import { CreationContextPanel } from "../features/brief/CreationContextPanel.js";
import type { AllusionRecommendation } from "../features/brief/allusionRecommendations.js";
import { isDirectStartContext } from "../features/brief/creationContext.js";
import { formLabels } from "../features/brief/creationComposerModel.js";

interface WorkspaceContextSidebarProps {
  project: PoemProject;
  children: ReactNode;
  onClose: () => void;
  onAnswerQuestion: (questionId: string, answer: string) => void;
  onSelectDirection: (directionId: string) => void;
  allusionRecommendations?: AllusionRecommendation[];
  onPinAllusion?: (recommendation: AllusionRecommendation) => void;
  onRejectAllusion?: (recommendation: AllusionRecommendation) => void;
  onFindMoreAllusions?: () => void;
  onOpenAi?: () => void;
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

export function WorkspaceContextSidebar({
  project,
  children,
  onClose,
  onAnswerQuestion,
  onSelectDirection,
  allusionRecommendations = [],
  onPinAllusion,
  onRejectAllusion,
  onFindMoreAllusions,
  onOpenAi,
  onSubmitInterpretation,
  onContinueQuestions,
  onRefreshDirections,
  onRegenerateSkeleton,
  onCancelEvolution,
  contextEvolutionLoading = false,
  contextEvolutionError,
  contextEvolutionNotice
}: WorkspaceContextSidebarProps) {
  const context = project.creationContext;
  const form = project.form ? formLabels[project.form.type] : "无诗体草稿";
  const seed = context && !isDirectStartContext(context) && !project.brief.rawInputs.some((input) => input.trim())
    ? context.seed
    : undefined;
  return (
    <section
      className="workspace-context-disclosure"
      data-testid="workspace-context-disclosure"
    >
      <header className="workspace-context-heading">
        <div>
          <h2>题意</h2>
          <p>{form}</p>
        </div>
        <button type="button" className="text-action" onClick={onClose}>收起题意</button>
      </header>
      <div
        className="workspace-context-scroll"
        data-testid="workspace-context-scroll"
        tabIndex={0}
      >
        {children}
        {context ? <CreationContextPanel
          compact
          compactSeed={seed}
          contextEvolutionError={contextEvolutionError}
          contextEvolutionLoading={contextEvolutionLoading}
          contextEvolutionNotice={contextEvolutionNotice}
          context={context}
          interactive
          allusionRecommendations={allusionRecommendations}
          onAnswerQuestion={onAnswerQuestion}
          onContinueQuestions={onContinueQuestions}
          onCancelEvolution={onCancelEvolution}
          {...(onFindMoreAllusions
            ? { onFindMoreAllusions }
            : {})}
          {...(onPinAllusion ? { onPinAllusion } : {})}
          {...(onRejectAllusion ? { onRejectAllusion } : {})}
          {...(onOpenAi ? { onOpenAi } : {})}
          onRefreshDirections={onRefreshDirections}
          onRegenerateSkeleton={onRegenerateSkeleton}
          onSelectDirection={onSelectDirection}
          onSubmitInterpretation={onSubmitInterpretation}
        /> : <p className="workspace-context-legacy-note">旧项目没有正式创作上下文，可继续编辑已有题意。</p>}
      </div>
    </section>
  );
}
