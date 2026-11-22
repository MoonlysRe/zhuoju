import {
  ORIGIN_LABELS,
  SOURCE_TIER_LABELS,
  type LineOrigin,
  type PoemProject,
  type SourceTier
} from "@zhuoju/poetry-core";

const formLabels = {
  wujue: "五言绝句",
  qijue: "七言绝句",
  wulv: "五言律诗",
  qilv: "七言律诗"
} as const;

export interface SourceArchiveEntry {
  kind: "source" | "ai";
  lineNumber: number;
  start: number;
  end: number;
  origin: LineOrigin;
  author: string;
  title: string;
  dynasty: string;
  sourceName: string;
  sourceTier: SourceTier;
  sourceUrl?: string;
  retrievedAt?: string;
  originalText: string;
  dataVersion: string;
  sourceId?: string;
  aiRecordId?: string;
}

const knownDynasties = [
  "南北朝",
  "五代十国",
  "十六国",
  "先秦",
  "西汉",
  "东汉",
  "三国",
  "西晋",
  "东晋",
  "北宋",
  "南宋",
  "隋",
  "唐",
  "五代",
  "宋",
  "辽",
  "金",
  "元",
  "明",
  "清",
  "近代",
  "现代"
].sort((left, right) => right.length - left.length);

function sourceMetadata(explanation?: string): {
  author: string;
  title: string;
  dynasty: string;
} {
  const value = explanation?.trim() ?? "";
  const match = /^(.*?)《([^》]+)》$/.exec(value);
  const prefix = match?.[1]?.trim() ?? "";
  const title = match?.[2]?.trim() || "篇名待核";
  const segments = prefix
    .split(/[·｜|]/)
    .map((segment) => segment.trim())
    .filter(Boolean);

  if (segments.length >= 2) {
    return {
      dynasty: segments[0] || "朝代待核",
      author: segments[1] || "未署作者",
      title
    };
  }

  const dynasty = knownDynasties.find((candidate) =>
    prefix.startsWith(candidate)
  );
  if (dynasty) {
    return {
      dynasty,
      author: prefix.slice(dynasty.length).trim() || "未署作者",
      title
    };
  }

  return {
    dynasty: "朝代待核",
    author: prefix || "未署作者",
    title
  };
}

export function buildSourceArchive(project: PoemProject): SourceArchiveEntry[] {
  const sourcesById = new Map(
    project.sourcesUsed.map((source) => [source.id, source])
  );
  const aiRecordsById = new Map(
    project.adoptedAiRecords.map((record) => [record.id, record])
  );
  const entries: SourceArchiveEntry[] = [];

  for (const [lineIndex, line] of project.lines.entries()) {
    for (const span of line.spans) {
      if (span.sourceId) {
        const source = sourcesById.get(span.sourceId);
        if (source) {
          entries.push({
            kind: "source",
            lineNumber: lineIndex + 1,
            start: span.start,
            end: span.end,
            origin: span.origin,
            ...sourceMetadata(source.explanation),
            sourceName: source.sourceName,
            sourceTier: source.sourceTier,
            ...(source.sourceUrl ? { sourceUrl: source.sourceUrl } : {}),
            ...(source.retrievedAt ? { retrievedAt: source.retrievedAt } : {}),
            originalText:
              span.origin === "adaptation"
                ? span.originalText ?? source.originalText
                : source.originalText,
            dataVersion: project.dataVersion,
            sourceId: source.id
          });
        }
      }

      if (span.aiRecordId) {
        const record = aiRecordsById.get(span.aiRecordId);
        if (record) {
          entries.push({
            kind: "ai",
            lineNumber: lineIndex + 1,
            start: span.start,
            end: span.end,
            origin: span.origin,
            author: record.provider,
            title: record.model,
            dynasty: "AI 辅助（非历史来源）",
            sourceName: "AI 生成记录",
            sourceTier: "ai_association",
            retrievedAt: record.generatedAt,
            originalText: record.adoptedText,
            dataVersion: project.dataVersion,
            aiRecordId: record.id
          });
        }
      }
    }
  }

  return entries;
}

export function formatSourceArchiveRange(
  entry: Pick<SourceArchiveEntry, "start" | "end">
): string {
  return `${entry.start + 1}–${entry.end}`;
}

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

  const archive = buildSourceArchive(project);
  if (archive.length > 0) {
    lines.push("", "## 逐句来源档案");
    for (const [index, entry] of archive.entries()) {
      lines.push(
        "",
        `${index + 1}. 第 ${entry.lineNumber} 句 · ${ORIGIN_LABELS[entry.origin]}`,
        `   字符范围：${formatSourceArchiveRange(entry)}`,
        `   作者篇名朝代：${entry.dynasty} · ${entry.author} · 《${entry.title}》`,
        `   来源：${entry.sourceName} · ${SOURCE_TIER_LABELS[entry.sourceTier]}`,
        `   URL：${entry.sourceUrl ?? "未登记"}`,
        `   检索时间：${entry.retrievedAt ?? "未登记"}`,
        `   原文：${entry.originalText}`,
        `   数据版本：${entry.dataVersion}`
      );
    }
  } else {
    lines.push("", "未登记逐句来源。");
  }

  return `${lines.join("\n").trim()}\n`;
}
