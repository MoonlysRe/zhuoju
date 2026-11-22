import { Link } from "react-router-dom";

import type { Form } from "@zhuoju/poetry-core";

import { SkillSelector } from "./SkillSelector.js";
import { formLabels } from "./creationComposerModel.js";
import type { CreationComposerController } from "./useCreationComposer.js";

interface HomeLandingViewProps {
  composer: CreationComposerController;
}

export function HomeLandingView({ composer }: HomeLandingViewProps) {
  const {
    rawInput,
    setRawInput,
    skillLevel,
    showSkillChooser,
    error,
    startingDirect,
    directForm,
    setDirectForm,
    recentProjects,
    recentState,
    chooseSkill,
    prepareBrief,
    startDirectProject
  } = composer;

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
        <button
          className="primary-action button-reset"
          onClick={prepareBrief}
          type="button"
        >
          整理为创作简报
        </button>
      </div>
    </section>
  );
}
