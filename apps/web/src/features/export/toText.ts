import { ORIGIN_LABELS, type PoemProject } from "@zhuoju/poetry-core";

const formLabels = {
  wujue: "五言绝句",
  qijue: "七言绝句",
  wulv: "五言律诗",
  qilv: "七言律诗"
} as const;

export function toText(project: PoemProject): string {
  const lines = [
    `# ${project.title || "未命名诗稿"}`,
    "",
    ...project.lines.map((line) => line.text),
    "",
    "---",
    `诗体：${project.form ? formLabels[project.form.type] : "无诗体草稿"}`,
    `韵书：${project.form?.rhymeBook ?? "未选择"}`,
    `数据版本：${project.dataVersion}`,
    `创作核心：${project.coreVersion}`
  ];

  const origins = new Set(
    project.lines.flatMap((line) => line.spans.map((span) => ORIGIN_LABELS[span.origin]))
  );
  if (origins.size > 0) {
    lines.push(`来源身份：${[...origins].join("、")}`);
  }

  if (project.sourcesUsed.length > 0) {
    lines.push("", "## 来源");
    for (const source of project.sourcesUsed) {
      lines.push(`- ${source.sourceName}：${source.originalText}`);
    }
  }

  return `${lines.join("\n").trim()}\n`;
}
