import type { MeterCharacter, MeterIssue } from "@zhuoju/poetry-core";

interface CharacterInspectorProps {
  character?: MeterCharacter | undefined;
  issues: MeterIssue[];
}

const toneLabels = {
  ping: "平",
  ze: "仄",
  uncertain: "需人工判断",
  free: "自由"
} as const;

export function CharacterInspector({ character, issues }: CharacterInspectorProps) {
  if (!character) {
    return (
      <p className="character-inspector-empty">
        在诗句中将光标移到某个字，即可查看音韵信息和不确定项。
      </p>
    );
  }

  const relatedIssues = issues.filter((issue) => issue.char === character.char);

  return (
    <section className="character-inspector" aria-label="逐字音韵面板">
      <p className="character-inspector-title">当前字：{character.char}</p>
      <details open>
        <summary>音韵释义</summary>
        <p>
          实际平仄：{toneLabels[character.tone]}；格律期望：
          {toneLabels[character.expected]}；{character.isRhyme ? "此处是韵脚。" : "此处不是韵脚。"}
        </p>
      </details>
      <details>
        <summary>多读与入声</summary>
        {relatedIssues.length > 0 ? (
          <ul>
            {relatedIssues.map((issue) => (
              <li key={issue.id}>{issue.message}</li>
            ))}
          </ul>
        ) : (
          <p>当前规则没有给出额外的多读或入声提示。</p>
        )}
      </details>
      <details>
        <summary>来源用例</summary>
        <p>当前版本未绑定可靠的逐字释义来源，不做推测或补造古籍例证。</p>
      </details>
    </section>
  );
}
