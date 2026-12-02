import { advanceCreationStage, FORM_LAYOUTS, updateLineText, type LineAlternative, type PoemProject } from "@zhuoju/poetry-core";
import { adoptAiText } from "../ai/aiController.js";

export function adoptAlternative(project: PoemProject, alt: LineAlternative, index: number, confirmed: boolean): PoemProject {
  const line = project.lines[index];
  if (!line || !project.form || !alt.text.trim()) throw new Error("请选择目标句并写入文字。");
  if (alt.text.length > FORM_LAYOUTS[project.form.type].charactersPerLine) throw new Error("备选超过当前诗体的字数。");
  const changed = line.id !== alt.lineId || line.text !== alt.baseText;
  if (changed && !confirmed) throw new Error("原句已变化，请重新确认目标。");
  if (line.locks.some(lock => line.text.slice(lock.start, lock.end) !== alt.text.slice(lock.start, lock.end))) {
    throw new Error("该写法会改动已锁定的字。请先调整备选或解除锁定。");
  }
  if (line.text === alt.text) return project;
  const now = new Date().toISOString();
  let next: PoemProject;
  if (alt.ai) {
    // For a changed base, applying an old partial AI edit across new text would misattribute the untouched characters.
    if (alt.range && changed) throw new Error("原句已变化，请按当前选区重新试读 AI 候选。");
    const range = alt.range;
    next = adoptAiText(project, { ...alt.ai, lineIndex: index,
      mode: alt.origin === "ai_edited" ? "rewrite" : "adopt",
      ...(range ? { start: range.start, end: range.end } : {}),
      text: range ? alt.text.slice(range.start, alt.text.length - (line.text.length - range.end)) : alt.text,
      now }).project;
  } else {
    const edited = updateLineText(line, alt.text);
    const updated = alt.spans ? { ...edited, spans: alt.spans } : edited;
    next = { ...project, updatedAt: now, lines: project.lines.map((old, i) => i === index ? updated : old) };
  }
  return preserveReplacedLine(project, next, index, now);
}

export function preserveReplacedLine(project: PoemProject, next: PoemProject, index: number, now: string): PoemProject {
  const line = project.lines[index]!;
  const alternatives = [...(project.alternatives ?? [])];
  if (line.text && !alternatives.some(item => item.lineId === line.id && item.text === line.text && item.origin === "original" &&
    JSON.stringify(item.spans) === JSON.stringify(line.spans))) {
    alternatives.push({ id: crypto.randomUUID(), origin: "original", lineId: line.id, lineIndex: index, baseText: next.lines[index]!.text,
      text: line.text, spans: line.spans, createdAt: now, updatedAt: now });
  }
  return advanceCreationStage({ ...next, alternatives }, now);
}
