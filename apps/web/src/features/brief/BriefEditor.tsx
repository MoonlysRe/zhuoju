import type { CreationBrief, Form } from "@zhuoju/poetry-core";

interface BriefEditorProps {
  brief: CreationBrief;
  onChange: (brief: CreationBrief) => void;
  form: Form | null;
  onFormChange?: (form: Form | null) => void;
  showFormControls?: boolean;
}

const formOptions: Array<{ value: Form; label: string }> = [
  { value: "wujue", label: "五言绝句" },
  { value: "qijue", label: "七言绝句" },
  { value: "wulv", label: "五言律诗" },
  { value: "qilv", label: "七言律诗" }
];

function listValue(items: string[]): string {
  return items.join("、");
}

function itemsFromList(value: string): string[] {
  return value
    .split(/[、,，]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function BriefEditor({
  brief,
  onChange,
  form,
  onFormChange,
  showFormControls = false
}: BriefEditorProps) {
  function update<Key extends keyof CreationBrief>(key: Key, value: CreationBrief[Key]): void {
    onChange({
      ...brief,
      [key]: value
    });
  }

  return (
    <div className="brief-editor">
      <label>
        原始输入
        <textarea
          aria-label="原始输入"
          readOnly
          rows={4}
          value={brief.rawInputs.join("\n")}
        />
      </label>

      <div className="field-grid">
        <label>
          主题
          <input
            value={brief.theme ?? ""}
            onChange={(event) => update("theme", event.target.value)}
          />
        </label>
        {showFormControls && onFormChange ? (
          <label>
            诗体
            <select
              value={form ?? ""}
              onChange={(event) =>
                onFormChange((event.target.value || null) as Form | null)
              }
            >
              <option value="">暂不选择诗体</option>
              {formOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p className="field-readout">
            当前诗体：
            {form
              ? formOptions.find((option) => option.value === form)?.label
              : "无诗体草稿"}
          </p>
        )}
      </div>

      <details className="brief-editor-disclosure">
        <summary>补充场景与情绪</summary>
        <div className="field-grid">
          <label>
            场景
            <input
              value={brief.scene ?? ""}
              onChange={(event) => update("scene", event.target.value)}
            />
          </label>
          <label>
            情绪
            <input
              value={brief.emotion ?? ""}
              onChange={(event) => update("emotion", event.target.value)}
            />
          </label>
          <label>
            受众/场合
            <input
              value={brief.audience ?? ""}
              onChange={(event) => update("audience", event.target.value)}
            />
          </label>
          <label>
            节令
            <input
              value={brief.season ?? ""}
              onChange={(event) => update("season", event.target.value)}
            />
          </label>
        </div>
      </details>

      <details className="brief-editor-disclosure">
        <summary>高级限制与备注</summary>
        <label>
          必含词
          <input
            value={listValue(brief.mustInclude)}
            onChange={(event) =>
              update("mustInclude", itemsFromList(event.target.value))
            }
          />
        </label>
        <label>
          禁用词
          <input
            value={listValue(brief.forbidden)}
            onChange={(event) =>
              update("forbidden", itemsFromList(event.target.value))
            }
          />
        </label>
        <label>
          备注
          <textarea
            rows={3}
            value={brief.notes}
            onChange={(event) => update("notes", event.target.value)}
          />
        </label>
      </details>
    </div>
  );
}
