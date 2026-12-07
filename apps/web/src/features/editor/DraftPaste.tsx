import { useState } from "react";

import { FORM_LAYOUTS, type PoemProject } from "@zhuoju/poetry-core";

import { planDraftImport } from "../brief/draftParser";
import type { LineTextChange } from "./PoemGrid";

export function DraftPaste({
  project, onImport, initiallyOpen = false
}: { project: PoemProject; onImport: (changes: LineTextChange[]) => void; initiallyOpen?: boolean }) {
  const [text, setText] = useState("");
  const [message, setMessage] = useState("");
  const layout = project.form ? FORM_LAYOUTS[project.form.type] : undefined;
  const lines = planDraftImport(text).lines;
  const openLines = project.lines.filter((line) => !line.text && line.locks.length === 0);
  const fits = Boolean(layout && lines.length > 0 && lines.length <= openLines.length &&
    lines.every((line) => Array.from(line).length === layout.charactersPerLine));

  return (
    <details className="draft-paste" open={initiallyOpen}>
      <summary>贴入已有诗句</summary>
      <label>
        已有诗句
        <textarea rows={3} value={text} onChange={(event) => {
          setText(event.target.value);
          setMessage("");
        }} />
      </label>
      {text.trim() && (fits ? (
        <p>将写入空白句位 · {lines.join(" / ")}</p>
      ) : <p>请核对诗体字数和空白句位。你也可以在诗体工具里预览改体。</p>)}
      <button type="button" className="secondary-action button-reset" disabled={!fits} onClick={() => {
        onImport(lines.map((line, index) => ({ lineId: openLines[index]!.id, text: line })));
        setText("");
        setMessage("已贴入草稿。");
      }}>写入空白句位</button>
      {message && <p role="status">{message}</p>}
    </details>
  );
}
