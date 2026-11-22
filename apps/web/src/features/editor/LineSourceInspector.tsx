import { SOURCE_TIER_LABELS, type PoemProject } from "@zhuoju/poetry-core";

interface LineSourceInspectorProps {
  project: PoemProject;
  lineIndex: number;
}

const originLabels = {
  user: "用户原创",
  exact_quote: "明示集句",
  adaptation: "化用",
  ai: "AI 草稿",
  ai_edited: "AI 后改写"
} as const;

export function LineSourceInspector({ project, lineIndex }: LineSourceInspectorProps) {
  const line = project.lines[lineIndex];
  if (!line) {
    return null;
  }

  return (
    <section className="line-source-inspector" aria-label="当前句来源">
      <h3>当前句来源与锁定</h3>
      {line.locks.length > 0 ? (
        <ul className="source-lock-list">
          {line.locks.map((lock, index) => {
            const text = Array.from(line.text)
              .slice(lock.start, lock.end)
              .join("");
            return (
              <li key={`${lock.start}-${lock.end}-${lock.level}-${index}`}>
                {lock.start + 1}–{lock.end} 字「{text}」已锁定
              </li>
            );
          })}
        </ul>
      ) : (
        <p>当前句没有锁定范围。</p>
      )}
      {line.spans.length > 0 ? (
        <ul>
          {line.spans.map((span, index) => {
            const source = span.sourceId
              ? project.sourcesUsed.find((item) => item.id === span.sourceId)
              : undefined;
            return (
              <li key={`${span.start}-${span.end}-${index}`}>
                {span.start + 1}–{span.end} 字：{originLabels[span.origin]}
                {source ? ` · ${SOURCE_TIER_LABELS[source.sourceTier]} · ${source.sourceName}` : ""}
              </li>
            );
          })}
        </ul>
      ) : (
        <p>当前句没有已采用的出处区间。</p>
      )}
    </section>
  );
}
