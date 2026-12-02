import type { Form, PoemProject } from "@zhuoju/poetry-core";

interface ReadOnlyPoemProps {
  project: PoemProject;
}

const originLabels = { user: "手写", ai: "AI 候选", ai_edited: "AI 后改写", original: "换下的原句" };

const formLabels: Record<Form, string> = {
  wujue: "五言绝句",
  qijue: "七言绝句",
  wulv: "五言律诗",
  qilv: "七言律诗"
};

export function ReadOnlyPoem({ project }: ReadOnlyPoemProps) {
  const lines = project.lines.filter((line) => line.text.trim().length > 0);
  const summary =
    project.brief.theme?.trim() ||
    project.brief.scene?.trim() ||
    project.brief.emotion?.trim();

  return (
    <article className="readonly-poem" aria-labelledby="readonly-poem-title">
      <header>
        <p className="eyebrow">
          {project.form ? formLabels[project.form.type] : "无诗体草稿"}
        </p>
        <h2 id="readonly-poem-title">{project.title}</h2>
        {summary ? <p>{summary}</p> : null}
      </header>

      {lines.length > 0 ? (
        <ol className="readonly-poem-lines" aria-label="诗句正文">
          {lines.map((line) => (
            <li key={line.id}>
              <span aria-hidden="true">
                {String(project.lines.indexOf(line) + 1).padStart(2, "0")}
              </span>
              <p>{line.text}</p>
            </li>
          ))}
        </ol>
      ) : (
        <p className="readonly-poem-empty">这份草稿还没有写入诗句。</p>
      )}
      {project.alternatives?.length ? (
        <details className="readonly-alternatives">
          <summary>备选句 · {project.alternatives.length}</summary>
          <ul>
            {project.alternatives.map((item) => {
              const index = project.lines.findIndex((line) => line.id === item.lineId);
              const label = index < 0 ? `原第 ${item.lineIndex + 1} 句` : `第 ${index + 1} 句`;
              return (
                <li key={item.id}>
                  <small>{label} · {originLabels[item.origin]}</small>
                  <p>{item.text}</p>
                </li>
              );
            })}
          </ul>
        </details>
      ) : null}
    </article>
  );
}
