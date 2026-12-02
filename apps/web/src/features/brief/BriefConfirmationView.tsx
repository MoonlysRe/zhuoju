import { BriefEditor } from "./BriefEditor.js";
import { CreationContextPanel } from "./CreationContextPanel.js";
import { DraftImportPreview } from "./DraftImportPreview.js";
import { SkillSelector } from "./SkillSelector.js";
import { formSuggestionLabels, formSuggestionPrimaryAction } from "./creationComposerModel.js";
import type { CreationComposerController } from "./useCreationComposer.js";

interface BriefConfirmationViewProps {
  composer: CreationComposerController;
}

export function BriefConfirmationView({
  composer
}: BriefConfirmationViewProps) {
  const {
    brief,
    creationContext,
    form,
    skillLevel,
    showSkillChooser,
    suggestion,
    error,
    creating,
    importPlan,
    includeDraftLines,
    setIncludeDraftLines,
    briefAiLoading,
    briefAiNotice,
    contextEvolutionLoading,
    contextEvolutionError,
    contextEvolutionNotice,
    chooseSkill,
    updateBrief,
    submitInterpretation,
    continueCreationQuestions,
    refreshCreationDirections,
    regenerateCreationSkeleton,
    cancelContextEvolution,
    chooseForm,
    createProject,
    returnToEdit,
    answerCreationQuestion,
    selectCreationDirection
  } = composer;

  if (!brief) {
    return null;
  }

  const contextNeedsRefresh = creationContext?.derivedStale === true;
  const suggestedForm = form ? null : suggestion?.form ?? null;
  const suggestedFormAction = suggestedForm
    ? formSuggestionPrimaryAction(suggestedForm)
    : null;

  function handlePrimaryAction(): void {
    if (contextNeedsRefresh) {
      void refreshCreationDirections();
      return;
    }
    if (!form && suggestedForm) {
      chooseForm(suggestedForm);
      return;
    }
    void createProject();
  }

  return (
    <section className="page-stack composer" aria-labelledby="brief-confirmation-title">
      <p className="eyebrow">第一轮整理</p>
      <h1 id="brief-confirmation-title">确认创作简报</h1>
      <p className="lead">
        这些信息都可以继续修改。诗体只是建议，不会在未经确认时自动锁定。
      </p>

      {showSkillChooser ? (
        <SkillSelector
          value={skillLevel}
          onChange={chooseSkill}
          onSkip={() => chooseSkill("beginner")}
        />
      ) : null}

      {creationContext ? (
        <CreationContextPanel
          context={creationContext}
          contextEvolutionError={contextEvolutionError}
          contextEvolutionLoading={contextEvolutionLoading}
          contextEvolutionNotice={contextEvolutionNotice}
          onCancelEvolution={cancelContextEvolution}
          onAnswerQuestion={answerCreationQuestion}
          onContinueQuestions={() => void continueCreationQuestions()}
          onRefreshDirections={() => void refreshCreationDirections()}
          onRegenerateSkeleton={() => void regenerateCreationSkeleton()}
          onReevaluate={() => void refreshCreationDirections()}
          onSelectDirection={selectCreationDirection}
          onSubmitInterpretation={submitInterpretation}
          reevaluating={contextEvolutionLoading}
        />
      ) : null}

      {briefAiLoading ? (
        <p className="brief-ai-status" role="status">
          正在补充 AI 理解与方向…
        </p>
      ) : briefAiNotice ? (
        <p className="brief-ai-status" role="status">
          {briefAiNotice}
        </p>
      ) : null}

      {suggestion ? (
        <div className="suggestion-box" role="status">
          <p>{suggestion.reason}</p>
          {suggestion.form ? (
            <small>建议诗体：{formSuggestionLabels[suggestion.form].slice(2, -2)}</small>
          ) : null}
        </div>
      ) : null}

      <details className="brief-fields-disclosure">
        <summary>编辑简报字段</summary>
        <BriefEditor
          brief={brief}
          form={form}
          onChange={updateBrief}
          onFormChange={chooseForm}
          showFormControls
        />
      </details>

      {importPlan &&
      (importPlan.lines.length > 0 ||
        importPlan.warnings.length > 0 ||
        importPlan.suggestedForm !== null) ? (
        <DraftImportPreview
          form={form}
          importPlan={importPlan}
          includeDraftLines={includeDraftLines}
          onIncludeDraftLinesChange={setIncludeDraftLines}
        />
      ) : null}

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}

      <div className="composer-actions">
        <button
          className="primary-action button-reset"
          disabled={
            creating ||
            briefAiLoading ||
            (includeDraftLines &&
              Boolean(importPlan?.lines.length) &&
              !form &&
              !suggestedForm)
          }
          onClick={handlePrimaryAction}
          type="button"
        >
          {creating
            ? "正在创建本地草稿…"
            : contextNeedsRefresh
              ? contextEvolutionLoading
                ? "正在重新推演…"
                : "先重新推演方向"
              : form
              ? "确认并进入工作台"
              : suggestedFormAction
                ? suggestedFormAction
              : includeDraftLines && Boolean(importPlan?.lines.length)
                ? "保存简报并选择诗体"
                : "进入无诗体草稿"}
        </button>
        {!form && suggestedForm && !contextNeedsRefresh ? (
          <button
            className="secondary-action button-reset"
            onClick={() => void createProject()}
            type="button"
          >
            进入无诗体草稿
          </button>
        ) : null}
        <button
          className="secondary-action button-reset"
          onClick={returnToEdit}
          type="button"
        >
          返回修改
        </button>
      </div>
    </section>
  );
}
