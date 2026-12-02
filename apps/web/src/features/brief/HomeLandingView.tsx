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
      <div className="home-hero">
        <div className="home-writing">
          <h1 id="home-title">创作简报</h1>
          <p className="lead">写下眼前的一幕，或贴入已有诗句。</p>
          <label className="composer-input">
            题意、笔记或已有草稿
            <textarea
              onChange={(event) => setRawInput(event.target.value)}
              placeholder="例如：深秋傍晚，独自在江边等船。心中有些怅惘。"
              rows={3}
              value={rawInput}
            />
          </label>
          <details className="composer-guidance">
            <summary>给我一点提示</summary>
            <p>你先看见了什么？试着写下一样东西，再写它在做什么。</p>
          </details>
          {rawInput.trim() && (
            <fieldset className="input-use">
              <legend>这段文字怎么用？</legend>
              <label><input type="radio" name="input-use" checked={composer.directUse === "idea"}
                onChange={() => composer.setInputUse("idea")} />作为题意</label>
              <label><input type="radio" name="input-use" checked={composer.directUse === "verse"}
                onChange={() => composer.setInputUse("verse")} />写入正文</label>
              <p>{composer.directUse === "idea" ? "原话留作题意，正文从空白开始。" :
                composer.verseFits ? `正文预览 · ${composer.directPlan.lines.join(" / ")}` :
                "当前输入与所选诗体不匹配，请调整字数、句数或诗体。"}
              </p>
            </fieldset>
          )}
          <section className="direct-start" aria-label="直接写一首">
            <label>
              直接开始的诗体
              <select
                onChange={(event) => setDirectForm(event.target.value as Form)}
                value={directForm}
              >
                <option value="wujue">五言绝句 · 四句，每句五字</option>
                <option value="qijue">七言绝句 · 四句，每句七字</option>
                <option value="wulv">五言律诗 · 八句，每句五字</option>
                <option value="qilv">七言律诗 · 八句，每句七字</option>
              </select>
            </label>
            <button
              className="primary-action button-reset"
              disabled={startingDirect}
              onClick={() => void startDirectProject()}
              type="button"
            >
              {startingDirect ? "正在新建…" : "直接开始写"}
            </button>
          </section>

          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}

          <button className="text-action" onClick={prepareBrief} type="button">整理为创作简报</button>
        </div>
      </div>

      <section className="recent-projects" aria-labelledby="recent-projects-title">
        <div className="recent-projects-heading">
          <h2 id="recent-projects-title">继续写作</h2>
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

    </section>
  );
}
