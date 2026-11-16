import { useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  FORM_LAYOUTS,
  updateLineText,
  type CreationBrief,
  type Form,
  type PoemProject,
  type SkillLevel
} from "@zhuoju/poetry-core";

import { useProjectRepository } from "../../lib/db/ProjectRepositoryContext.js";
import { splitDraft } from "../editor/draftImport.js";
import { BriefEditor } from "./BriefEditor.js";
import { SkillSelector } from "./SkillSelector.js";
import {
  parseBriefLocally,
  splitDraftIntoLines,
  suggestFormFromDraft,
  type FormSuggestion
} from "./localBriefParser.js";

const SKILL_STORAGE_KEY = "zhuoju.skillLevel";

const formSuggestionLabels: Record<Form, string> = {
  wujue: "采用五绝建议",
  qijue: "采用七绝建议",
  wulv: "采用五律建议",
  qilv: "采用七律建议"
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
  const [rawInput, setRawInput] = useState("");
  const [brief, setBrief] = useState<CreationBrief | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [skillLevel, setSkillLevel] = useState<SkillLevel>(
    () => readStoredSkill() ?? "beginner"
  );
  const [showSkillChooser, setShowSkillChooser] = useState(
    () => readStoredSkill() === null
  );
  const [suggestion, setSuggestion] = useState<FormSuggestion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  function chooseSkill(value: SkillLevel): void {
    setSkillLevel(value);
    setShowSkillChooser(false);
    storeSkill(value);
  }

  function prepareBrief(): void {
    try {
      const nextBrief = parseBriefLocally(rawInput);
      setBrief(nextBrief);
      setSuggestion(suggestFormFromDraft(splitDraftIntoLines(rawInput)));
      setForm(null);
      setError(null);
    } catch (parseError) {
      setError(parseError instanceof Error ? parseError.message : "无法整理创作简报。");
    }
  }

  async function createProject(): Promise<void> {
    if (!brief) {
      return;
    }

    setCreating(true);
    setError(null);
    storeSkill(skillLevel);

    try {
      let project: PoemProject = await repository.createProject({
        title: brief.theme?.trim() || "未命名诗稿",
        skillLevel,
        brief,
        form
      });

      if (form) {
        const layout = FORM_LAYOUTS[form];
        const draftLines = splitDraft(rawInput);
        const canCarryStarterLines =
          draftLines.length > 0 &&
          draftLines.length <= layout.lineCount &&
          draftLines.every(
            (line) => Array.from(line).length <= layout.charactersPerLine
          );
        if (canCarryStarterLines) {
          const importedLines = project.lines.map((line, index) =>
            updateLineText(line, draftLines[index] ?? "")
          );
          project = {
            ...project,
            lines: importedLines,
            updatedAt: new Date().toISOString()
          };
          await repository.saveProject(project);
        }
      }
      navigate(`/workspace/${project.id}`);
    } catch (createError) {
      setError(
        createError instanceof Error ? createError.message : "本地草稿创建失败，请重试。"
      );
    } finally {
      setCreating(false);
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

        <BriefEditor
          brief={brief}
          form={form}
          onChange={setBrief}
          onFormChange={setForm}
          showFormControls
        />

        {suggestion ? (
          <div className="suggestion-box" role="status">
            <p>{suggestion.reason}</p>
            {suggestion.form ? (
              <button
                className="secondary-action"
                onClick={() => setForm(suggestion.form)}
                type="button"
              >
                {formSuggestionLabels[suggestion.form]}
              </button>
            ) : null}
          </div>
        ) : null}

        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}

        <div className="composer-actions">
          <button
            className="primary-action button-reset"
            disabled={creating}
            onClick={() => void createProject()}
            type="button"
          >
            {creating ? "正在创建本地草稿…" : "确认并进入工作台"}
          </button>
          <button
            className="secondary-action button-reset"
            onClick={() => {
              setBrief(null);
              setSuggestion(null);
              setError(null);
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
