import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  FORM_LAYOUTS,
  createBlankProject,
  markExactQuote,
  updateLineText,
  type CreationBrief,
  type CreationContext,
  type ContextUpdateTarget,
  type EvidenceItem,
  type Form,
  type PoemProject,
  type SkillLevel
} from "@zhuoju/poetry-core";

import { getApiData, postApiData } from "../../lib/api/client.js";
import { resolveMaterialDataVersion } from "../../lib/data/materialPack.js";
import { useProjectRepository } from "../../lib/db/ProjectRepositoryContext.js";
import type { ProjectSummary } from "../../lib/db/projectRepository.js";
import {
  addCorpusReferences,
  answerQuestion,
  applyBriefRoutes,
  createSeedContext,
  markCreationContextDerivedStale,
  selectDirection,
  type CorpusReferenceMatch
} from "./creationContext.js";
import {
  applyContextEvolution,
  appendCreationInterpretation,
  buildInterpretationPromptView,
  buildQuestionPromptView,
  recoverInterruptedInterpretations,
  updateInterpretationStatus
} from "./contextEvolution.js";
import {
  contextLinesVersion,
  isUnsupportedContextEvolution,
  requestContextEvolution
} from "./contextEvolutionClient.js";
import {
  type BriefApiData,
  defaultProjectTitle,
  readStoredSkill,
  storeSkill
} from "./creationComposerModel.js";
import {
  clearCreationSession,
  readCreationSession,
  writeCreationSession,
  type CreationSessionAiState,
  type CreationSessionV1
} from "./creationSession.js";
import { planDraftImport, type DraftImportPlan } from "./draftParser.js";
import {
  parseBriefLocally,
  suggestFormFromDraft,
  type FormSuggestion
} from "./localBriefParser.js";

const AI_UNCONFIGURED_NOTICE =
  "AI 尚未配置：以下为本地理解与本地方向；配置后台 Key 后会补充 AI 问题与方向。";

class AiUnconfiguredError extends Error {
  constructor() {
    super("AI_UNCONFIGURED");
    this.name = "AiUnconfiguredError";
  }
}

export function useCreationComposer() {
  const repository = useProjectRepository();
  const briefAiConfigRef = useRef<boolean | null>(null);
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
    useState<CreationContext | null>(
      restoredSession?.creationContext
        ? recoverInterruptedInterpretations(
            restoredSession.creationContext
          )
        : null
    );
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
  const [chosenForm, setDirectForm] = useState<Form | null>(null);
  const [inputUse, setInputUse] = useState<"idea" | "verse" | null>(null);
  const directPlan = planDraftImport(rawInput);
  const directUse = inputUse ?? (directPlan.lines.length && !directPlan.ignoredText.length ? "verse" : "idea");
  const longestForm = directPlan.lines.length > 4;
  const fiveCharacters = directPlan.lines[0]?.length === 5;
  const inferredForm = fiveCharacters ? (longestForm ? "wulv" : "wujue") : (longestForm ? "qilv" : "qijue");
  const directForm = chosenForm ?? (directUse === "verse" ? directPlan.suggestedForm ?? inferredForm : "qijue");
  const layout = FORM_LAYOUTS[directForm];
  const verseFits = directPlan.lines.length > 0 && directPlan.lines.length <= layout.lineCount &&
    directPlan.lines.every((line) => Array.from(line).length === layout.charactersPerLine);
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
  const [contextEvolutionLoading, setContextEvolutionLoading] =
    useState(false);
  const [contextEvolutionError, setContextEvolutionError] =
    useState<string | null>(null);
  const [contextEvolutionNotice, setContextEvolutionNotice] =
    useState<string | null>(null);
  const briefAbortRef = useRef<AbortController | null>(null);
  const contextEvolutionAbortRef = useRef<AbortController | null>(null);
  const latestCreationContextRef = useRef<CreationContext | null>(
    restoredSession?.creationContext
      ? recoverInterruptedInterpretations(
          restoredSession.creationContext
        )
      : null
  );
  const referenceAbortRef = useRef<AbortController | null>(null);
  const briefInteractionRef = useRef(false);
  const briefFieldsEditedRef = useRef(false);
  latestCreationContextRef.current = creationContext;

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
      contextEvolutionAbortRef.current?.abort();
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

  async function loadCorpusReferences(
    lines: string[],
    controller: AbortController,
    now: string
  ): Promise<void> {
    const groups = await Promise.all(
      lines.map(async (lineText) => {
        try {
          const payload = await postApiData<{
            matches?: CorpusReferenceMatch[];
          }>(
            "/v1/similarity",
            { text: lineText, limit: 2 },
            { signal: controller.signal }
          );
          return {
            lineText,
            matches: Array.isArray(payload.matches) ? payload.matches : []
          };
        } catch (referenceError) {
          if (
            controller.signal.aborted ||
            (referenceError instanceof Error &&
              referenceError.name === "AbortError")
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
        const exact = group.matches.find((match) => match.level === "exact");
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

  /**
   * A missing backend key makes /v1/brief answer 503, which only shows up as a
   * red console entry while the UI silently keeps the local brief. Probe the
   * config once and raise a typed error so the view can explain why.
   */
  async function requestBrief(
    payload: { input: string; suggestedForm: null },
    options: { signal: AbortSignal }
  ): Promise<BriefApiData> {
    if (briefAiConfigRef.current === null) {
      try {
        const config = await getApiData<{ configured?: boolean }>(
          "/v1/assistant/config"
        );
        // Only an explicit "not configured" skips the request; an unknown
        // answer must still let /v1/brief report its own state.
        briefAiConfigRef.current = config.configured !== false;
      } catch {
        briefAiConfigRef.current = true;
      }
    }
    if (briefAiConfigRef.current === false) {
      throw new AiUnconfiguredError();
    }
    return postApiData<BriefApiData>("/v1/brief", payload, options);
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

      void requestBrief(
        { input: rawInput.trim(), suggestedForm: null },
        { signal: controller.signal }
      )
        .then((data) => {
          if (data.routes.length !== 3) {
            throw new Error("AI 简报结果格式不正确。");
          }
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
              : { form: data.suggestedForm, reason: data.formReason }
          );
          setCreationContext((current) => {
            if (!current) {
              return current;
            }
            const merged = applyBriefRoutes(
              current,
              data.routes,
              now,
              data.questions ?? []
            );
            return briefFieldsEditedRef.current
              ? markCreationContextDerivedStale(merged, now)
              : merged;
          });
          setSessionAiState("settled");
          setBriefAiNotice(
            briefFieldsEditedRef.current
              ? "AI 已补充初步内容；由于简报已修改，请按当前简报重新推演。"
              : briefInteractionRef.current
                ? "已保留你的选择，并补充 AI 理解、问题和方向。"
                : null
          );
        })
        .catch((requestError: unknown) => {
          if (
            controller.signal.aborted ||
            (requestError instanceof Error &&
              requestError.name === "AbortError")
          ) {
            return;
          }
          setSessionAiState("failed");
          setBriefAiNotice(
            requestError instanceof AiUnconfiguredError
              ? AI_UNCONFIGURED_NOTICE
              : "AI 方向暂时没有更新，本地理解、方向问题和参考骨架仍可使用。"
          );
        })
        .finally(() => {
          if (briefAbortRef.current === controller) {
            briefAbortRef.current = null;
            setBriefAiLoading(false);
          }
        });
    } catch (parseError) {
      setError(
        parseError instanceof Error
          ? parseError.message
          : "无法整理创作简报。"
      );
    }
  }

  function updateBrief(nextBrief: CreationBrief): void {
    briefInteractionRef.current = true;
    briefFieldsEditedRef.current = true;
    setBrief(nextBrief);
    setCreationContext((current) =>
      current
        ? markCreationContextDerivedStale(
            current,
            new Date().toISOString()
          )
        : current
    );
  }

  function sameTargets(
    left: ContextUpdateTarget[],
    right: ContextUpdateTarget[]
  ): boolean {
    return (
      left.length === right.length &&
      left.every((target) => right.includes(target))
    );
  }

  async function evolveCreationContext(
    targets: ContextUpdateTarget[],
    text?: string
  ): Promise<boolean> {
    if (!brief || !creationContext || contextEvolutionLoading) {
      return false;
    }
    const note = text?.trim() ?? "";
    const now = new Date().toISOString();
    let requestId: string = crypto.randomUUID();
    let interpretationId: string | undefined;
    let nextContext = creationContext;

    if (note) {
      const retryable = [...(creationContext.interpretations ?? [])]
        .reverse()
        .find(
          (item) =>
            item.status === "failed" &&
            item.text === note &&
            sameTargets(item.updateTargets, targets)
        );
      if (retryable) {
        requestId = retryable.requestId ?? requestId;
        interpretationId = retryable.id;
        nextContext = updateInterpretationStatus(
          creationContext,
          retryable.id,
          "pending",
          { requestId }
        );
      } else {
        nextContext = appendCreationInterpretation(creationContext, {
          text: note,
          updateTargets: targets,
          ...(targets.length > 0 ? { requestId } : {}),
          now
        });
        interpretationId = nextContext.interpretations?.at(-1)?.id;
      }
      setCreationContext(nextContext);
      latestCreationContextRef.current = nextContext;
    }

    if (targets.length === 0) {
      setContextEvolutionError(null);
      setContextEvolutionNotice("补充理解已保存，未调用 AI。");
      return true;
    }

    setContextEvolutionLoading(true);
    setContextEvolutionError(null);
    setContextEvolutionNotice(null);
    const controller = new AbortController();
    contextEvolutionAbortRef.current = controller;
    const draftLines = includeDraftLines ? (importPlan?.lines ?? []) : [];
    const questionView = buildQuestionPromptView(nextContext);
    const interpretationView =
      buildInterpretationPromptView(nextContext);
    const selectedDirection = nextContext.directions.find(
      (direction) => direction.status === "selected"
    );

    try {
      const response = await requestContextEvolution(
        {
          requestId,
          projectId: null,
          contextRevision: nextContext.revision,
          linesVersion: contextLinesVersion(draftLines),
          targets,
          ...(note ? { note } : {}),
          ...(targets.includes("questions")
            ? { questionMode: "deepen" as const }
            : {}),
          seed: nextContext.seed,
          brief: { ...brief },
          form,
          rhymeBook: null,
          lines: draftLines,
          questionPromptView: questionView.items,
          omittedQuestionCount: questionView.omittedCount,
          directions: nextContext.directions,
          selectedDirectionId: selectedDirection?.id ?? null,
          skeleton: nextContext.skeleton,
          interpretationPromptView: interpretationView.items,
          omittedInterpretationCount: interpretationView.omittedCount
        },
        { signal: controller.signal }
      );
      if (controller.signal.aborted) {
        return false;
      }
      const current = latestCreationContextRef.current;
      if (!current || current.revision !== nextContext.revision) {
        throw new Error("上下文已变化，请重新提交。");
      }
      const updated = applyContextEvolution(
        current,
        { requestId, interpretationId, targets },
        response,
        new Date().toISOString()
      );
      if (updated === current) {
        throw new Error("AI 返回的上下文结果不完整。");
      }
      setCreationContext(updated);
      latestCreationContextRef.current = updated;
      setContextEvolutionNotice("创作上下文已更新。");
      return true;
    } catch (evolutionError) {
      const aborted =
        controller.signal.aborted ||
        (evolutionError instanceof Error &&
          evolutionError.name === "AbortError");
      const current = latestCreationContextRef.current ?? nextContext;
      const failed = interpretationId
        ? updateInterpretationStatus(
            current,
            interpretationId,
            aborted ? "cancelled" : "failed",
            {
              appliedTargets: [],
              error: aborted
                ? "上下文更新已取消。"
                : isUnsupportedContextEvolution(evolutionError)
                  ? "当前后台版本尚未支持上下文演进。"
                  : evolutionError instanceof Error
                    ? evolutionError.message
                    : "上下文更新失败。"
            }
          )
        : current;
      setCreationContext(failed);
      latestCreationContextRef.current = failed;
      setContextEvolutionError(
        aborted
          ? "上下文更新已取消。"
          : isUnsupportedContextEvolution(evolutionError)
            ? "当前后台版本尚未支持上下文演进；补充理解已本地保存。"
            : evolutionError instanceof Error
              ? evolutionError.message
              : "上下文更新失败。"
      );
      return false;
    } finally {
      if (contextEvolutionAbortRef.current === controller) {
        contextEvolutionAbortRef.current = null;
        setContextEvolutionLoading(false);
      }
    }
  }

  async function submitInterpretation(
    text: string,
    targets: ContextUpdateTarget[]
  ): Promise<boolean> {
    briefInteractionRef.current = true;
    return evolveCreationContext(targets, text);
  }

  async function continueCreationQuestions(): Promise<void> {
    briefInteractionRef.current = true;
    await evolveCreationContext(["questions"]);
  }

  async function refreshCreationDirections(): Promise<void> {
    briefInteractionRef.current = true;
    await evolveCreationContext(["directions"]);
  }

  async function regenerateCreationSkeleton(): Promise<void> {
    briefInteractionRef.current = true;
    await evolveCreationContext(["skeleton"]);
  }

  function cancelContextEvolution(): void {
    contextEvolutionAbortRef.current?.abort();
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
        title: defaultProjectTitle(brief),
        skillLevel,
        brief,
        form,
        dataVersion,
        ...(projectContext ? { creationContext: projectContext } : {})
      });

      if (form && canCarryStarterLines) {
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
        const original = project;
        project = {
          ...project,
          lines: importedLines,
          sourcesUsed: [...sourcesById.values()],
          updatedAt: new Date().toISOString()
        };
        await repository.saveProject(project, original);
      }
      clearCreationSession();
      navigate(`/workspace/${project.id}`, { state: { focusFirstEmpty: true } });
    } catch (createError) {
      setError(
        createError instanceof Error
          ? createError.message
          : "本地草稿创建失败，请重试。"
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
      const seed = rawInput.trim();
      if (seed && directUse === "verse" && !verseFits) {
        setError("正文与所选诗体不匹配，请调整诗体或把输入作为题意。");
        return;
      }
      const directBrief = seed ? parseBriefLocally(seed) : null;
      const project = createBlankProject({
        title: directPlan.title ?? (directBrief ? defaultProjectTitle(directBrief) : "未命名诗稿"),
        ...(directBrief ? { brief: directBrief } : {}),
        skillLevel,
        form: directForm,
        dataVersion,
        creationContext: createSeedContext(seed, now)
      });
      if (seed && directUse === "verse") {
        project.lines = project.lines.map((line, index) =>
          directPlan.lines[index] ? updateLineText(line, directPlan.lines[index]!) : line);
      }
      await repository.saveProject(project, null);
      clearCreationSession();
      navigate(`/workspace/${project.id}`, { state: { focusFirstEmpty: true } });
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

  function returnToEdit(): void {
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
    contextEvolutionAbortRef.current?.abort();
    contextEvolutionAbortRef.current = null;
    setContextEvolutionLoading(false);
    setContextEvolutionError(null);
    setContextEvolutionNotice(null);
    setSessionAiState("idle");
    setBriefAiNotice(null);
    clearCreationSession();
  }

  function answerCreationQuestion(questionId: string, answer: string): void {
    briefInteractionRef.current = true;
    setCreationContext((current) =>
      current
        ? answerQuestion(current, questionId, answer, new Date().toISOString())
        : current
    );
  }

  function selectCreationDirection(directionId: string): void {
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
  }

  return {
    rawInput,
    setRawInput: (value: string) => { setRawInput(value); setInputUse(null); },
    directPlan,
    directUse,
    setInputUse,
    verseFits,
    brief,
    creationContext,
    form,
    skillLevel,
    showSkillChooser,
    suggestion,
    error,
    creating,
    startingDirect,
    directForm,
    setDirectForm,
    importPlan,
    includeDraftLines,
    setIncludeDraftLines,
    recentProjects,
    recentState,
    briefAiLoading,
    briefAiNotice,
    chooseSkill,
    prepareBrief,
    updateBrief,
    submitInterpretation,
    continueCreationQuestions,
    refreshCreationDirections,
    regenerateCreationSkeleton,
    cancelContextEvolution,
    contextEvolutionLoading,
    contextEvolutionError,
    contextEvolutionNotice,
    chooseForm,
    createProject,
    startDirectProject,
    returnToEdit,
    answerCreationQuestion,
    selectCreationDirection
  };
}

export type CreationComposerController = ReturnType<typeof useCreationComposer>;
