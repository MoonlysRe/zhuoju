import type { CreationBrief, Form } from "@zhuoju/poetry-core";

export interface FormSuggestion {
  form: Form | null;
  reason: string;
}

const seasonKeywords = ["春", "夏", "秋", "冬"] as const;

export function splitDraftIntoLines(raw: string): string[] {
  return raw
    .split(/\r?\n|[。！？；;]/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function extractLabeledValue(raw: string, labels: string[]): string | undefined {
  const pattern = new RegExp(`(?:${labels.join("|")})\\s*[:：]\\s*([^。；;\\n]+)`);
  return raw.match(pattern)?.[1]?.trim();
}

function extractList(raw: string, labels: string[]): string[] {
  const value = extractLabeledValue(raw, labels);
  return value
    ? value
        .split(/[、,，]/)
        .map((item) => item.trim())
        .filter(Boolean)
    : [];
}

function deriveTheme(raw: string): string | undefined {
  const firstClause = raw.split(/[。；;！？\n]/)[0]?.trim();
  if (!firstClause) {
    return undefined;
  }

  const candidate = firstClause
    .replace(/^(请|想|要)?写(一首|一篇)?(关于)?/, "")
    .replace(/^(主题|题意)\s*[:：]\s*/, "")
    .trim();
  return candidate || undefined;
}

export function parseBriefLocally(raw: string): CreationBrief {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error("请先输入题意、笔记或已有草稿。");
  }

  const season = seasonKeywords.find((keyword) => trimmed.includes(keyword));
  const emotion = extractLabeledValue(trimmed, ["情绪", "心境"]);
  const theme = deriveTheme(trimmed);

  return {
    rawInputs: [trimmed],
    theme,
    scene: theme,
    emotion,
    season,
    mustInclude: extractList(trimmed, ["必须包含", "要有", "须有"]),
    forbidden: extractList(trimmed, ["禁用", "不要出现", "不得出现"]),
    notes: trimmed
  };
}

export function suggestFormFromDraft(rawLines: string[]): FormSuggestion {
  const lines = rawLines.map((line) => line.trim()).filter(Boolean);
  if (lines.length === 0) {
    return {
      form: null,
      reason: "还没有可识别的诗句，可以先进入无诗体草稿。"
    };
  }

  const lengths = lines.map((line) => Array.from(line).length);
  const firstLength = lengths[0];
  const uniformLength = lengths.every((length) => length === firstLength);

  if (uniformLength && lines.length === 4 && firstLength === 7) {
    return {
      form: "qijue",
      reason: "四句七言，可尝试七言绝句；采纳前仍由你确认韵书和首句是否入韵。"
    };
  }

  if (uniformLength && lines.length === 4 && firstLength === 5) {
    return {
      form: "wujue",
      reason: "四句五言，可尝试五言绝句；采纳前仍由你确认韵书和首句是否入韵。"
    };
  }

  if (uniformLength && lines.length === 8 && firstLength === 7) {
    return {
      form: "qilv",
      reason: "八句七言，可尝试七言律诗；请继续人工检查对仗和意脉。"
    };
  }

  if (uniformLength && lines.length === 8 && firstLength === 5) {
    return {
      form: "wulv",
      reason: "八句五言，可尝试五言律诗；请继续人工检查对仗和意脉。"
    };
  }

  return {
    form: null,
    reason: "当前句数或字长不统一，先保留为无诗体草稿更稳妥。"
  };
}
