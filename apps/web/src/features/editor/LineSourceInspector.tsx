import { SOURCE_TIER_LABELS, type PoemProject } from "@zhuoju/poetry-core";

interface LineSourceInspectorProps {
  project: PoemProject;
  lineIndex: number;
}

export function LineSourceInspector({ project, lineIndex }: LineSourceInspectorProps) {
  const line = project.lines[lineIndex];
  if (!line) {
    return null;
  }

  return (
    <section className="line-source-inspector" aria-label="当前句来源">
      <h3>当前句来源与锁定</h3>
      <p>锁定区间：{line.locks.length > 0 ? line.locks.length : "无"}</p>
      {line.spans.length > 0 ? (
        <ul>
          {line.spans.map((span, index) => {
            const source = span.sourceId
              ? project.sourcesUsed.find((item) => item.id === span.sourceId)
              : undefined;
            return (
              <li key={`${span.start}-${span.end}-${index}`}>
                {span.start + 1}–{span.end} 字：{span.origin}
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
