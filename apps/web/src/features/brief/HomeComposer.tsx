import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import {
  FORM_LAYOUTS,
  markExactQuote,
  updateLineText,
  type CreationBrief,
  type CreationContext,
  type EvidenceItem,
  type Form,
  type PoemProject,
  type SkillLevel
} from "@zhuoju/poetry-core";

import { useProjectRepository } from "../../lib/db/ProjectRepositoryContext.js";
import type { ProjectSummary } from "../../lib/db/projectRepository.js";
import { resolveMaterialDataVersion } from "../../lib/data/materialPack.js";
import { BriefEditor } from "./BriefEditor.js";
import { CreationContextPanel } from "./CreationContextPanel.js";
import {
  addCorpusReferences,
  answerQuestion,
  applyBriefRoutes,
  createSeedContext,
  selectDirection,
  type BriefRouteLike,
  type BriefQuestionLike,
  type CorpusReferenceMatch
} from "./creationContext.js";
import {
  clearCreationSession,
  readCreationSession,
  writeCreationSession,
  type CreationSessionAiState,
  type CreationSessionV1
} from "./creationSession.js";
import { planDraftImport, type DraftImportPlan } from "./draftParser.js";
import { SkillSelector } from "./SkillSelector.js";
import {
  parseBriefLocally,
  suggestFormFromDraft,
  type FormSuggestion
} from "./localBriefParser.js";

const SKILL_STORAGE_KEY = "zhuoju.skillLevel";

interface BriefApiData {
  brief: CreationBrief;
  suggestedForm: Form | null;
  formReason: string;
  questions?: BriefQuestionLike[];
  routes: BriefRouteLike[];
  evidenceIds: string[];
}

const formSuggestionLabels: Record<Form, string> = {
  wujue: "采用五绝建议",
  qijue: "采用七绝建议",
  wulv: "采用五律建议",
  qilv: "采用七律建议"
};

const formLabels: Record<Form, string> = {
  wujue: "五言绝句",
  qijue: "七言绝句",
  wulv: "五言律诗",
  qilv: "七言律诗"
};

function readStoredSkill(): SkillLevel | null {
  try {
    const value = localStorage.getItem(SKILL_STORAGE_KEY);
    return value === "beginner" || value === "intermediate" || value === "advanced"
      ? value
      : null;
  } catch {
    return null;
  }
}

function storeSkill(value: SkillLevel): void {
  try {
    localStorage.setItem(SKILL_STORAGE_KEY, value);
  } catch {
    // A blocked storage API should not prevent creating an in-memory flow.
  }
}

export function HomeComposer() {
  const repository = useProjectRepository();
  const navigate = useNavigate();
  const restoredSessionRef = useRef<CreationSessionV1 | null | undefined>(
    undefined
  );
  if (restoredSessionRef.current === undefined) {
    restoredSessionRef.current = readCreationSession();
  }
  const restoredSession = restoredSessionRef.current;
  const [rawInput, setRawInput] = useState(restoredSession?.rawInput ?? "");
  const [brief, setBrief] = useState<CreationBrief | null>(
    restoredSession?.brief ?? null
  );
  const [creationContext, setCreationContext] =
    useState<CreationContext | null>(restoredSession?.creationContext ?? null);
  const [form, setForm] = useState<Form | null>(restoredSession?.form ?? null);
  const [skillLevel, setSkillLevel] = useState<SkillLevel>(
    () => restoredSession?.skillLevel ?? readStoredSkill() ?? "beginner"
  );
  const [showSkillChooser, setShowSkillChooser] = useState(
    () => readStoredSkill() === null
  );
  const [suggestion, setSuggestion] = useState<FormSuggestion | null>(
    restoredSession?.suggestion ?? null
  );
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [startingDirect, setStartingDirect] = useState(false);
  const [directForm, setDirectForm] = useState<Form>("qijue");
  const [importPlan, setImportPlan] = useState<DraftImportPlan | null>(
    restoredSession?.importPlan ?? null
  );
  const [includeDraftLines, setIncludeDraftLines] = useState(
    restoredSession?.includeDraftLines ?? true
  );
  const [exactImportSources, setExactImportSources] = useState<
    Record<string, CorpusReferenceMatch["source"]>
  >(restoredSession?.exactImportSources ?? {});
  const [recentProjects, setRecentProjects] = useState<ProjectSummary[]>([]);
  const [recentState, setRecentState] = useState<
    "loading" | "ready" | "error"
  >("loading");
  const [briefAiLoading, setBriefAiLoading] = useState(false);
  const [sessionAiState, setSessionAiState] =
    useState<CreationSessionAiState>(
      restoredSession?.aiState === "loading"
        ? "failed"
        : restoredSession?.aiState ?? "idle"
    );
  const [briefAiNotice, setBriefAiNotice] = useState<string | null>(
    restoredSession?.aiState === "loading"
      ? "上次 AI 补充未完成，已恢复本地简报；你可以继续选择，或稍后重新整理。"
      : restoredSession?.aiNotice ?? null
  );
  const briefAbortRef = useRef<AbortController | null>(null);
  const referenceAbortRef = useRef<AbortController | null>(null);
  const briefInteractionRef = useRef(false);
  const briefFieldsEditedRef = useRef(false);

  useEffect(() => {
    let active = true;
    setRecentState("loading");
    repository
      .listProjects()
      .then((summaries) => {
        if (!active) {
          return;
        }
        setRecentProjects(summaries.slice(0, 3));
        setRecentState("ready");
      })
      .catch(() => {
        if (active) {
          setRecentState("error");
        }
      });
    return () => {
      active = false;
    };
  }, [repository]);

  useEffect(
    () => () => {
      briefAbortRef.current?.abort();
      referenceAbortRef.current?.abort();
    },
    []
  );

  useEffect(() => {
    const hasRecoverableState =
      rawInput.trim().length > 0 ||
      brief !== null ||
      creationContext !== null;
    if (!hasRecoverableState) {
      clearCreationSession();
      return;
    }
    writeCreationSession({
      schemaVersion: 1,
      savedAt: new Date().toISOString(),
      rawInput,
      brief,
      creationContext,
      form,
      skillLevel,
      suggestion,
      importPlan,
      includeDraftLines,
      exactImportSources,
      aiState: sessionAiState,
      aiNotice: briefAiNotice
    });
  }, [
    brief,
    briefAiNotice,
    creationContext,
    exactImportSources,
    form,
    importPlan,
    includeDraftLines,
    rawInput,
    sessionAiState,
    skillLevel,
    suggestion
  ]);

  function chooseSkill(value: SkillLevel): void {
    setSkillLevel(value);
    setShowSkillChooser(false);
    storeSkill(value);
  }

  function prepareBrief(): void {
    try {
      const nextBrief = parseBriefLocally(rawInput);
      const nextImportPlan = planDraftImport(rawInput);
      const now = new Date().toISOString();
      const nextContext = createSeedContext(rawInput, now);
      const nextSuggestion = suggestFormFromDraft(nextImportPlan.lines);
      briefAbortRef.current?.abort();
      referenceAbortRef.current?.abort();
      const controller = new AbortController();
      briefAbortRef.current = controller;
      const referenceController =
        nextImportPlan.lines.length > 0 ? new AbortController() : null;
      referenceAbortRef.current = referenceController;
      briefInteractionRef.current = false;
      briefFieldsEditedRef.current = false;
      setBrief(nextBrief);
      setCreationContext(nextContext);
      setImportPlan(nextImportPlan);
      setExactImportSources({});
      setIncludeDraftLines(nextImportPlan.lines.length > 0);
      setSuggestion(nextSuggestion);
      setForm(null);
      setError(null);
      setBriefAiLoading(true);
      setSessionAiState("loading");
      setBriefAiNotice(null);

      if (referenceController) {
        void loadCorpusReferences(
          nextImportPlan.lines,
          referenceController,
          now
        );
      }

      void fetch("/v1/brief", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ input: rawInput.trim(), suggestedForm: null }),
        signal: controller.signal
      })
        .then(async (response) => {
          if (!response.ok) {
            throw new Error(`AI 简报请求失败（${response.status}）。`);
          }
          const payload = (await response.json()) as { data?: BriefApiData };
          if (!payload.data || payload.data.routes.length !== 3) {
            throw new Error("AI 简报结果格式不正确。");
          }
          return payload.data;
        })
        .then((data) => {
          if (controller.signal.aborted) {
            return;
          }
          if (!briefFieldsEditedRef.current) {
            setBrief({
              rawInputs: [rawInput.trim()],
              theme: data.brief.theme ?? undefined,
              scene: data.brief.scene ?? undefined,
              emotion: data.brief.emotion ?? undefined,
              audience: data.brief.audience ?? undefined,
              season: data.brief.season ?? undefined,
              mustInclude: [...(data.brief.mustInclude ?? [])],
              forbidden: [...(data.brief.forbidden ?? [])],
              notes: data.brief.notes ?? ""
            });
          }
          setSuggestion(
            nextSuggestion.form
              ? nextSuggestion
              : {
                  form: data.suggestedForm,
                  reason: data.formReason
                }
          );
          setCreationContext((current) =>
            current
              ? applyBriefRoutes(
                  current,
                  data.routes,
                  now,
                  data.questions ?? []
                )
              : current
          );
          setSessionAiState("settled");
          setBriefAiNotice(
            briefInteractionRef.current
              ? "已保留你的选择，并补充 AI 理解、问题和方向。"
              : null
          );
        })
        .catch((requestError: unknown) => {
          if (
            controller.signal.aborted ||
            (requestError instanceof Error && requestError.name === "AbortError")
          ) {
            return;
          }
          setSessionAiState("failed");
          setBriefAiNotice(
            "AI 方向暂时没有更新，本地理解、方向问题和参考骨架仍可使用。"
          );
        })
        .finally(() => {
          if (briefAbortRef.current === controller) {
            briefAbortRef.current = null;
            setBriefAiLoading(false);
          }
        });
    } catch (parseError) {
      setError(parseError instanceof Error ? parseError.message : "无法整理创作简报。");
    }
  }

  function updateBrief(nextBrief: CreationBrief): void {
    briefInteractionRef.current = true;
    briefFieldsEditedRef.current = true;
    setBrief(nextBrief);
  }

  async function loadCorpusReferences(
    lines: string[],
    controller: AbortController,
    now: string
  ): Promise<void> {
    const groups = await Promise.all(
      lines.map(async (lineText) => {
        try {
          const response = await fetch("/v1/similarity", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: lineText, limit: 2 }),
            signal: controller.signal
          });
          if (!response.ok) {
            return { lineText, matches: [] as CorpusReferenceMatch[] };
          }
          const payload = (await response.json()) as {
            data?: { matches?: CorpusReferenceMatch[] };
          };
          return {
            lineText,
            matches: Array.isArray(payload.data?.matches)
              ? payload.data.matches
              : []
          };
        } catch (referenceError) {
          if (
            controller.signal.aborted ||
            (referenceError instanceof Error && referenceError.name === "AbortError")
          ) {
            return { lineText, matches: [] as CorpusReferenceMatch[] };
          }
          return { lineText, matches: [] as CorpusReferenceMatch[] };
        }
      })
    );
    if (controller.signal.aborted) {
      return;
    }
    setCreationContext((current) =>
      groups.reduce(
        (context, group) =>
          context
            ? addCorpusReferences(context, group.lineText, group.matches, now)
            : context,
        current
      )
    );
    setExactImportSources((current) => {
      const next = { ...current };
      for (const group of groups) {
        const exact = group.matches.find(
          (match) => match.level === "exact"
        );
        if (exact) {
          next[group.lineText] = exact.source;
        }
      }
      return next;
    });
    if (referenceAbortRef.current === controller) {
      referenceAbortRef.current = null;
    }
  }

  function chooseForm(nextForm: Form | null): void {
    setForm(nextForm);
    if (!nextForm) {
      return;
    }
    setCreationContext((current) => {
      const selected = current?.directions.find(
        (direction) => direction.status === "selected"
      );
      return current && selected
        ? selectDirection(
            current,
            selected.id,
            nextForm,
            new Date().toISOString()
          )
        : current;
    });
  }

  async function createProject(): Promise<void> {
    if (!brief) {
      return;
    }

    setCreating(true);
    setError(null);
    storeSkill(skillLevel);

    try {
      const draftLines = includeDraftLines ? (importPlan?.lines ?? []) : [];
      const canCarryStarterLines =
        Boolean(form) &&
        draftLines.length > 0 &&
        draftLines.length <= FORM_LAYOUTS[form!].lineCount &&
        draftLines.every(
          (line) =>
            Array.from(line).length <=
            FORM_LAYOUTS[form!].charactersPerLine
        );
      const importsCompleteForm =
        Boolean(form) &&
        draftLines.length === FORM_LAYOUTS[form!].lineCount &&
        draftLines.every(
          (line) =>
            Array.from(line).length ===
            FORM_LAYOUTS[form!].charactersPerLine
        );
      const now = new Date().toISOString();
      const dataVersion = await resolveMaterialDataVersion();
      const selectedDirection = creationContext?.directions.find(
        (direction) => direction.status === "selected"
      );
      let projectContext =
        creationContext && form && selectedDirection
          ? selectDirection(creationContext, selectedDirection.id, form, now)
          : creationContext;
      if (projectContext && !form) {
        projectContext = {
          ...projectContext,
          stage: "intent",
          skeleton: [],
          revision: projectContext.revision + 1,
          updatedAt: now
        };
      }
      if (projectContext && canCarryStarterLines) {
        projectContext = {
          ...projectContext,
          stage: importsCompleteForm ? "full" : "partial",
          revision: projectContext.revision + 1,
          updatedAt: now
        };
      }

      let project: PoemProject = await repository.createProject({
        title: brief.theme?.trim() || "未命名诗稿",
        skillLevel,
        brief,
        form,
        dataVersion,
        ...(projectContext ? { creationContext: projectContext } : {})
      });

      if (form) {
        if (canCarryStarterLines) {
          const sourcesById = new Map<string, EvidenceItem>();
          const importedLines = project.lines.map((line, index) => {
            const lineText = draftLines[index] ?? "";
            let imported = updateLineText(line, lineText);
            const source = exactImportSources[lineText];
            if (source && lineText) {
              imported = markExactQuote(
                imported,
                { start: 0, end: lineText.length },
                source.id
              );
              sourcesById.set(source.id, {
                id: source.id,
                originalText: source.lineText,
                sourceName: source.sourceName,
                sourceUrl: source.sourceUrl ?? undefined,
                sourceTier: "secondary",
                retrievedAt: now,
                isAiSummary: false,
                explanation: `${source.dynasty}${source.author}《${source.title}》`
              });
            }
            return imported;
          });
          project = {
            ...project,
            lines: importedLines,
            sourcesUsed: [...sourcesById.values()],
            updatedAt: new Date().toISOString()
          };
          await repository.saveProject(project);
        }
      }
      clearCreationSession();
      navigate(`/workspace/${project.id}`);
    } catch (createError) {
      setError(
        createError instanceof Error ? createError.message : "本地草稿创建失败，请重试。"
      );
    } finally {
      setCreating(false);
    }
  }

  async function startDirectProject(): Promise<void> {
    setStartingDirect(true);
    setError(null);
    storeSkill(skillLevel);
    try {
      const now = new Date().toISOString();
      const dataVersion = await resolveMaterialDataVersion();
      const project = await repository.createProject({
        title: "未命名诗稿",
        skillLevel,
        form: directForm,
        dataVersion,
        creationContext: createSeedContext("", now)
      });
      clearCreationSession();
      navigate(`/workspace/${project.id}`);
    } catch (createError) {
      setError(
        createError instanceof Error
          ? createError.message
          : "无法新建诗稿，请重试。"
      );
    } finally {
      setStartingDirect(false);
    }
  }

  if (brief) {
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
            onAnswerQuestion={(questionId, answer) => {
              briefInteractionRef.current = true;
              setCreationContext((current) =>
                current
                  ? answerQuestion(
                      current,
                      questionId,
                      answer,
                      new Date().toISOString()
                    )
                  : current
              );
            }}
            onSelectDirection={(directionId) => {
              briefInteractionRef.current = true;
              setCreationContext((current) =>
                current
                  ? selectDirection(
                      current,
                      directionId,
                      form ?? suggestion?.form ?? null,
                      new Date().toISOString()
                    )
                  : current
              );
            }}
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
              <button
                className="secondary-action"
                onClick={() => chooseForm(suggestion.form)}
                type="button"
              >
                {formSuggestionLabels[suggestion.form]}
              </button>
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
          <section
            className="draft-import-preview"
            aria-labelledby="draft-import-preview-title"
          >
            <div className="draft-import-heading">
              <div>
                <p className="eyebrow">本地规则预读</p>
                <h2 id="draft-import-preview-title">正文导入预览</h2>
              </div>
              <span>
                {importPlan.suggestedForm
                  ? formLabels[importPlan.suggestedForm]
                  : "未识别标准诗体"}
              </span>
            </div>

            {importPlan.lines.length > 0 ? (
              <>
                <fieldset>
                  <legend>正文处理</legend>
                  <label>
                    <input
                      checked={includeDraftLines}
                      name="draft-import-mode"
                      onChange={() => setIncludeDraftLines(true)}
                      type="radio"
                    />
                    导入这 {importPlan.lines.length} 句
                  </label>
                  <label>
                    <input
                      checked={!includeDraftLines}
                      name="draft-import-mode"
                      onChange={() => setIncludeDraftLines(false)}
                      type="radio"
                    />
                    只保留简报
                  </label>
                </fieldset>
                <ol className="draft-import-lines">
                  {importPlan.lines.map((line, index) => (
                    <li key={`${index}-${line}`}>
                      <span>第 {index + 1} 句</span>
                      <strong>{line}</strong>
                    </li>
                  ))}
                </ol>
                {includeDraftLines && !form ? (
                  <p className="form-error">
                    先选择诗体，或改为只保留简报，才能创建草稿。
                  </p>
                ) : null}
              </>
            ) : (
              <p>没有识别到完整的五言或七言诗句。</p>
            )}

            {importPlan.warnings.map((warning) => (
              <p className="form-error" key={warning} role="alert">
                {warning}
              </p>
            ))}

            {importPlan.ignoredText.length > 0 ? (
              <details>
                <summary>
                  未导入 {importPlan.ignoredText.length} 段指令或说明
                </summary>
                <ul>
                  {importPlan.ignoredText.map((text, index) => (
                    <li key={`${index}-${text}`}>{text}</li>
                  ))}
                </ul>
              </details>
            ) : null}
          </section>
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
              (includeDraftLines && Boolean(importPlan?.lines.length) && !form)
            }
            onClick={() => void createProject()}
            type="button"
          >
            {creating
              ? "正在创建本地草稿…"
              : form
                ? "确认并进入工作台"
                : includeDraftLines && Boolean(importPlan?.lines.length)
                  ? "保存简报并选择诗体"
                  : "进入无诗体草稿"}
          </button>
          <button
            className="secondary-action button-reset"
            onClick={() => {
              setBrief(null);
              briefAbortRef.current?.abort();
              briefAbortRef.current = null;
              referenceAbortRef.current?.abort();
              referenceAbortRef.current = null;
              briefInteractionRef.current = false;
              briefFieldsEditedRef.current = false;
              setCreationContext(null);
              setSuggestion(null);
              setImportPlan(null);
              setExactImportSources({});
              setIncludeDraftLines(true);
              setError(null);
              setBriefAiLoading(false);
              setSessionAiState("idle");
              setBriefAiNotice(null);
              clearCreationSession();
            }}
            type="button"
          >
            返回修改
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="page-stack composer" aria-labelledby="home-title">
      <p className="eyebrow">中国古典诗词创作工作台</p>
      <h1 id="home-title">琢句</h1>
      <p className="lead">
        写下一个念头、一处场景、一句诗，或整首草稿。下一步会先生成可编辑简报，不会直接替你写诗。
      </p>

      <section className="direct-start" aria-labelledby="direct-start-title">
        <div>
          <p className="eyebrow">快速开始</p>
          <h2 id="direct-start-title">直接写一首</h2>
          <p>已经有第一句，或只想先占一个空白稿位时使用。</p>
        </div>
        <label>
          直接开始的诗体
          <select
            onChange={(event) => setDirectForm(event.target.value as Form)}
            value={directForm}
          >
            <option value="wujue">五言绝句</option>
            <option value="qijue">七言绝句</option>
            <option value="wulv">五言律诗</option>
            <option value="qilv">七言律诗</option>
          </select>
        </label>
        <button
          className="secondary-action button-reset"
          disabled={startingDirect}
          onClick={() => void startDirectProject()}
          type="button"
        >
          {startingDirect ? "正在新建…" : "直接开始写"}
        </button>
      </section>

      <section className="recent-projects" aria-labelledby="recent-projects-title">
        <div className="recent-projects-heading">
          <div>
            <p className="eyebrow">本地草稿</p>
            <h2 id="recent-projects-title">继续写作</h2>
          </div>
          <Link className="text-action" to="/drafts">
            查看全部
          </Link>
        </div>
        {recentState === "loading" ? (
          <p role="status">正在读取最近修改的诗稿…</p>
        ) : recentState === "error" ? (
          <p role="status">暂时无法读取最近草稿，仍可新建一首。</p>
        ) : recentProjects.length === 0 ? (
          <p className="recent-projects-empty">
            这里会显示最近修改的诗稿。先写下一首吧。
          </p>
        ) : (
          <div className="recent-project-list">
            {recentProjects.map((project, index) => (
              <Link
                aria-label={`继续写作《${project.title || "未命名诗稿"}》`}
                className={`recent-project-card${index === 0 ? " is-latest" : ""}`}
                key={project.id}
                to={`/workspace/${project.id}`}
              >
                <strong>{project.title || "未命名诗稿"}</strong>
                <span>
                  {project.formType
                    ? formLabels[project.formType]
                    : "无诗体草稿"}
                  {" · "}
                  {project.lineCount} 句
                </span>
                <time dateTime={project.updatedAt}>
                  {new Intl.DateTimeFormat("zh-CN", {
                    month: "numeric",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit"
                  }).format(new Date(project.updatedAt))}
                </time>
              </Link>
            ))}
          </div>
        )}
      </section>

      {showSkillChooser ? (
        <SkillSelector
          value={skillLevel}
          onChange={chooseSkill}
          onSkip={() => chooseSkill("beginner")}
        />
      ) : null}

      <label className="composer-input">
        题意、笔记或已有草稿
        <textarea
          onChange={(event) => setRawInput(event.target.value)}
          placeholder="例如：深秋傍晚，独自在江边等船。心中有些怅惘。"
          rows={8}
          value={rawInput}
        />
      </label>
      <p className="composer-guidance">
        只有一个词、一个意境、一段白话，或粘贴整首初稿时，从这里开始；系统会先判断它是种子、意图还是正文。
      </p>

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}

      <div className="composer-actions">
        <button className="primary-action button-reset" onClick={prepareBrief} type="button">
          整理为创作简报
        </button>
      </div>
    </section>
  );
}
