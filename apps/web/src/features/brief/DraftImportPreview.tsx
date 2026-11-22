import type { Form } from "@zhuoju/poetry-core";

import type { DraftImportPlan } from "./draftParser.js";
import { formLabels } from "./creationComposerModel.js";

interface DraftImportPreviewProps {
  importPlan: DraftImportPlan;
  includeDraftLines: boolean;
  form: Form | null;
  onIncludeDraftLinesChange: (value: boolean) => void;
}

export function DraftImportPreview({
  importPlan,
  includeDraftLines,
  form,
  onIncludeDraftLinesChange
}: DraftImportPreviewProps) {
  return (
    <section
      className="draft-import-preview"
      aria-labelledby="draft-import-preview-title"
    >
      <div className="draft-import-heading">
        <div>
          <p className="eyebrow">本地规则预读</p>
          <h2 id="draft-import-preview-title">正文导入预览</h2>
        </div>
        <span>
          {importPlan.suggestedForm
            ? formLabels[importPlan.suggestedForm]
            : "未识别标准诗体"}
        </span>
      </div>

      {importPlan.lines.length > 0 ? (
        <>
          <fieldset>
            <legend>正文处理</legend>
            <label>
              <input
                checked={includeDraftLines}
                name="draft-import-mode"
                onChange={() => onIncludeDraftLinesChange(true)}
                type="radio"
              />
              导入这 {importPlan.lines.length} 句
            </label>
            <label>
              <input
                checked={!includeDraftLines}
                name="draft-import-mode"
                onChange={() => onIncludeDraftLinesChange(false)}
                type="radio"
              />
              只保留简报
            </label>
          </fieldset>
          <ol className="draft-import-lines">
            {importPlan.lines.map((line, index) => (
              <li key={`${index}-${line}`}>
                <span>第 {index + 1} 句</span>
                <strong>{line}</strong>
              </li>
            ))}
          </ol>
          {includeDraftLines && !form ? (
            <p className="form-error">
              先选择诗体，或改为只保留简报，才能创建草稿。
            </p>
          ) : null}
        </>
      ) : (
        <p>没有识别到完整的五言或七言诗句。</p>
      )}

      {importPlan.warnings.map((warning) => (
        <p className="form-error" key={warning} role="alert">
          {warning}
        </p>
      ))}

      {importPlan.ignoredText.length > 0 ? (
        <details>
          <summary>
            未导入 {importPlan.ignoredText.length} 段指令或说明
          </summary>
          <ul>
            {importPlan.ignoredText.map((text, index) => (
              <li key={`${index}-${text}`}>{text}</li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}
