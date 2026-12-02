import type {
  ConstraintReport,
  IssueState,
  MeterCharacter,
  MeterIssueCategory
} from "@zhuoju/poetry-core";

import { CharacterInspector } from "./CharacterInspector.js";

interface MeterPanelProps {
  report: ConstraintReport;
  selectedCharacter?: MeterCharacter | undefined;
  selectedPosition?: { lineIndex: number; charIndex: number } | undefined;
  onLocate?: (lineIndex: number, charIndex?: number) => void;
  onTrial?: (lineIndex: number) => void;
  emptyDraft?: boolean;
}

const categoryLabels: Record<MeterIssueCategory, string> = {
  lineLength: "句数/字数",
  tone: "平仄",
  rhyme: "押韵",
  coupling: "粘对",
  polyphone: "多音字",
  unsupported: "未支持"
};

const stateLabels: Record<IssueState, string> = {
  ok: "正常",
  warning: "警告",
  uncertain: "需人工判断"
};

const rhymeBookLabels = { pingshui: "平水韵", xinyun: "中华新韵", tongyun: "中华通韵" } as const;

export function MeterPanel({
  report,
  selectedCharacter,
  selectedPosition,
  onLocate,
  onTrial,
  emptyDraft = false
}: MeterPanelProps) {
  return (
    <section className="meter-panel" aria-labelledby="meter-title">
      <div className="meter-heading">
        <div>
          <p className="eyebrow">确定性规则</p>
          <h2 id="meter-title">格律与韵书</h2>
        </div>
        <span
          className={`issue-state ${
            emptyDraft ? "state-empty" : `state-${report.overallState}`
          }`}
        >
          {emptyDraft ? "尚未开始" : stateLabels[report.overallState]}
        </span>
      </div>

      <p className="meter-summary">
        韵书：{rhymeBookLabels[report.rhymeBook]}
        {report.inferredRhymeGroup ? ` · 推断韵部：${report.inferredRhymeGroup}` : ""}
      </p>

      {emptyDraft ? (
        <p className="meter-empty-guide">
          诗稿尚未开始。写入第一句后再检查格律，当前不会为空白句位报错。
        </p>
      ) : report.issues.length === 0 ? (
        <p className="meter-clear">当前规则未发现问题。</p>
      ) : (
        <ul className="meter-issues">
          {report.issues.map((issue, index) => {
            const { lineIndex, charIndex } = issue;
            const position = lineIndex === undefined ? "" : `第 ${lineIndex + 1} 句` +
              (charIndex === undefined ? "" : `第 ${charIndex + 1} 字`);
            return (
              <li key={`${issue.id}-${index}`} className={`issue-state state-${issue.state}`}>
                <strong>{categoryLabels[issue.category]}</strong>
                <span>{issue.message}</span>
                <small>{stateLabels[issue.state]}</small>
                {lineIndex !== undefined && onLocate && (
                  <button type="button" className="text-action meter-locate"
                    aria-label={`定位${position}${issue.char ? `“${issue.char}”` : ""} · ${categoryLabels[issue.category]}`}
                    onClick={() => onLocate(lineIndex, charIndex)}>定位{position}</button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <p className="meter-note">格律提示只辅助判断，不会阻止保存或导出。</p>
      <CharacterInspector character={selectedCharacter} issues={report.issues} position={selectedPosition}
        rhymeBook={report.rhymeBook} inferredRhymeGroup={report.inferredRhymeGroup} onTrial={onTrial} />
    </section>
  );
}
