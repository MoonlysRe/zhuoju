import { characterRhymeGroups, type MeterCharacter, type MeterIssue, type RhymeBook } from "@zhuoju/poetry-core";

interface CharacterInspectorProps {
  character?: MeterCharacter | undefined;
  issues: MeterIssue[];
  position?: { lineIndex: number; charIndex: number } | undefined;
  rhymeBook: RhymeBook;
  inferredRhymeGroup?: string | undefined;
  onTrial?: ((lineIndex: number) => void) | undefined;
}

const toneLabels = {
  ping: "平",
  ze: "仄",
  uncertain: "需人工判断",
  free: "自由"
} as const;

export function CharacterInspector({
  character, issues, position, rhymeBook, inferredRhymeGroup, onTrial
}: CharacterInspectorProps) {
  if (!character) {
    return (
      <p className="character-inspector-empty">
        在诗句中将光标移到某个字，即可查看音韵信息和不确定项。
      </p>
    );
  }

  const relatedIssues = issues.filter((issue) =>
    issue.char === character.char && (!position ||
      (issue.lineIndex === position.lineIndex && issue.charIndex === position.charIndex))
  );
  const groups = characterRhymeGroups(character.char, rhymeBook);

  return (
    <section className="character-inspector" aria-label="逐字音韵面板">
      <p className="character-inspector-title">当前字：{character.char}</p>
      {position && <p>第 {position.lineIndex + 1} 句第 {position.charIndex + 1} 字</p>}
      <details open>
        <summary>音韵释义</summary>
        <p>
          实际平仄：{toneLabels[character.tone]}；格律期望：
          {toneLabels[character.expected]}；{character.isRhyme ? "此处是韵脚。" : "此处不是韵脚。"}
        </p>
        <p>字的韵部：{groups.length ? groups.join("、") : "暂无可确认的韵部"}</p>
        {character.isRhyme && inferredRhymeGroup && <p>全诗所押：{inferredRhymeGroup}</p>}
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
      {position && onTrial && <button type="button" className="text-action meter-locate"
        onClick={() => onTrial(position.lineIndex)}>试写第 {position.lineIndex + 1} 句</button>}
      <details>
        <summary>来源用例</summary>
        <p>当前版本未绑定可靠的逐字释义来源，不做推测或补造古籍例证。</p>
      </details>
    </section>
  );
}
