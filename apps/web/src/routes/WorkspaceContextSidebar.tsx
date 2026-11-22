import type { PoemProject } from "@zhuoju/poetry-core";

import { CreationContextPanel } from "../features/brief/CreationContextPanel.js";
import type { AllusionRecommendation } from "../features/brief/allusionRecommendations.js";
import { isDirectStartContext } from "../features/brief/creationContext.js";
import { getGlobalAnalysisState } from "../features/editor/contextSync.js";

const creationStageLabels = {
  seed: "种子",
  intent: "意图",
  skeleton: "骨架",
  partial: "半稿",
  full: "全篇"
} as const;

interface WorkspaceContextSidebarProps {
  project: PoemProject;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAnswerQuestion: (questionId: string, answer: string) => void;
  onSelectDirection: (directionId: string) => void;
  allusionRecommendations?: AllusionRecommendation[];
  onPinAllusion?: (recommendation: AllusionRecommendation) => void;
  onRejectAllusion?: (recommendation: AllusionRecommendation) => void;
  onFindMoreAllusions?: () => void;
  onOpenAi?: () => void;
}

export function WorkspaceContextSidebar({
  project,
  open,
  onOpenChange,
  onAnswerQuestion,
  onSelectDirection,
  allusionRecommendations = [],
  onPinAllusion,
  onRejectAllusion,
  onFindMoreAllusions,
  onOpenAi
}: WorkspaceContextSidebarProps) {
  if (!project.creationContext) {
    return (
      <section className="workspace-legacy-context" aria-labelledby="legacy-context-title">
        <div>
          <p className="eyebrow">创作上下文</p>
          <h2 id="legacy-context-title">旧项目没有正式创作上下文</h2>
          <p>以下信息从已有创作简报生成，仍可继续写作。</p>
        </div>
        <dl>
          {[
            ["主题", project.brief.theme],
            ["场景", project.brief.scene],
            ["情绪", project.brief.emotion],
            ["节令", project.brief.season]
          ]
            .filter((entry): entry is [string, string] => Boolean(entry[1]))
            .map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
        </dl>
      </section>
    );
  }

  const selectedDirection = project.creationContext.directions.find(
    (direction) => direction.status === "selected"
  );
  const directStart = isDirectStartContext(project.creationContext);
  const analysisState = getGlobalAnalysisState(project.creationContext);
  return (
    <details
      className="workspace-context-disclosure"
      data-testid="workspace-context-disclosure"
      onToggle={(event) => onOpenChange(event.currentTarget.open)}
      open={open}
    >
      <summary data-testid="workspace-context-summary">
        <span>
          <h2>{directStart ? "从第一句开始" : "创作上下文"}</h2>
          <small>
            当前阶段 · {creationStageLabels[project.creationContext.stage]}
            {selectedDirection ? ` · ${selectedDirection.title}` : ""}
            {` · ${project.creationContext.references.length} 条材料`}
            {` · 正文第 ${project.creationContext.bodyRevision ?? 0} 版`}
            {analysisState === "current"
              ? " · 全局理解已同步"
              : analysisState === "stale"
                ? " · 全局理解需同步"
                : " · 尚未生成全局理解"}
          </small>
        </span>
        <span aria-hidden="true">{open ? "收起" : "展开"}</span>
      </summary>
      <div
        className="workspace-context-scroll"
        data-testid="workspace-context-scroll"
        tabIndex={0}
      >
        <CreationContextPanel
          context={project.creationContext}
          interactive
          allusionRecommendations={allusionRecommendations}
          onAnswerQuestion={onAnswerQuestion}
          {...(onFindMoreAllusions
            ? { onFindMoreAllusions }
            : {})}
          {...(onPinAllusion ? { onPinAllusion } : {})}
          {...(onRejectAllusion ? { onRejectAllusion } : {})}
          {...(onOpenAi ? { onOpenAi } : {})}
          onSelectDirection={onSelectDirection}
        />
      </div>
    </details>
  );
}
