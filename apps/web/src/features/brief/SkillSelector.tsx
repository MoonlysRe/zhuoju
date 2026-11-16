import type { SkillLevel } from "@zhuoju/poetry-core";

interface SkillSelectorProps {
  value: SkillLevel;
  onChange: (value: SkillLevel) => void;
  onSkip: () => void;
}

const options: Array<{ value: SkillLevel; label: string; description: string }> = [
  { value: "beginner", label: "入门", description: "显示完整术语、入声和多音字解释。" },
  { value: "intermediate", label: "进阶", description: "保留解释，但默认折叠较长的说明。" },
  { value: "advanced", label: "熟手", description: "优先显示问题、状态和必要来源。" }
];

export function SkillSelector({ value, onChange, onSkip }: SkillSelectorProps) {
  return (
    <fieldset className="skill-selector">
      <legend>你的诗词熟练度</legend>
      <p>只询问一次；它只影响解释密度，不改变格律判定。</p>
      <div className="skill-options">
        {options.map((option) => (
          <label key={option.value} className="skill-option">
            <input
              checked={value === option.value}
              name="skill-level"
              onChange={() => onChange(option.value)}
              type="radio"
              value={option.value}
            />
            <span>
              <strong>{option.label}</strong>
              <small>{option.description}</small>
            </span>
          </label>
        ))}
      </div>
      <button className="text-action" onClick={onSkip} type="button">
        跳过，按入门开始
      </button>
    </fieldset>
  );
}
