import type { Form } from "@zhuoju/poetry-core";

export interface DraftImportPlan {
  title?: string;
  lines: string[];
  ignoredText: string[];
  suggestedForm: Form | null;
  warnings: string[];
}

const formInstructions: Array<[RegExp, Form]> = [
  [/五言绝句|五绝/u, "wujue"],
  [/七言绝句|七绝/u, "qijue"],
  [/五言律诗|五律/u, "wulv"],
  [/七言律诗|七律/u, "qilv"]
];

function characterCount(value: string): number {
  return Array.from(value).length;
}

function normalizeSegment(value: string): string {
  return value
    .trim()
    .replace(/^(?:\d+[.、]|[一二三四五六七八九十]+、)\s*/u, "")
    .trim();
}

function splitSegments(value: string): string[] {
  return value
    .split(/\r?\n|[，,。！!？?；;]/u)
    .map(normalizeSegment)
    .filter(Boolean);
}

function isInstruction(value: string): boolean {
  return (
    /^(?:请|想|要)?写(?:一首|一篇)/u.test(value) ||
    /^(?:请|想|要).{0,8}(?:写成|写为|用).{0,6}(?:五绝|七绝|五律|七律|五言|七言)/u.test(
      value
    ) ||
    formInstructions.some(([pattern]) => pattern.test(value))
  );
}

function isNote(value: string): boolean {
  return (
    /^(?:注|说明|备注|提示)\s*[:：]/u.test(value) ||
    /^(?:情绪|心境|场景|节令|必含词|必须包含|要有|须有|禁用|不要出现|不得出现|主题|题意)\s*[:：]/u.test(
      value
    )
  );
}

function detectExplicitForm(value: string): Form | null {
  for (const [pattern, form] of formInstructions) {
    if (pattern.test(value)) {
      return form;
    }
  }
  return null;
}

function inferForm(lines: string[]): Form | null {
  if (lines.length === 0) {
    return null;
  }
  const lengths = lines.map(characterCount);
  const firstLength = lengths[0];
  if (!lengths.every((length) => length === firstLength)) {
    return null;
  }
  if (lines.length === 4 && firstLength === 5) {
    return "wujue";
  }
  if (lines.length === 4 && firstLength === 7) {
    return "qijue";
  }
  if (lines.length === 8 && firstLength === 5) {
    return "wulv";
  }
  if (lines.length === 8 && firstLength === 7) {
    return "qilv";
  }
  return null;
}

function findTitle(raw: string): { title?: string; content: string } {
  const rawLines = raw.split(/\r?\n/u).map((line) => line.trim());
  if (rawLines.length < 2) {
    return { content: raw };
  }

  const candidate = normalizeSegment(rawLines[0] ?? "");
  const remainder = rawLines.slice(1).join("\n");
  const remainingPoemLines = splitSegments(remainder).filter((segment) => {
    const length = characterCount(segment);
    return !isInstruction(segment) && (length === 5 || length === 7);
  });
  const candidateHasClausePunctuation = /[，,。！!？?；;]/u.test(rawLines[0] ?? "");
  const candidateLength = characterCount(candidate);
  const looksLikeTitle =
    candidate.length > 0 &&
    candidateLength !== 5 &&
    candidateLength !== 7 &&
    !isInstruction(candidate) &&
    !candidateHasClausePunctuation &&
    remainingPoemLines.length >= 2;

  return looksLikeTitle
    ? { title: candidate, content: remainder }
    : { content: raw };
}

export function planDraftImport(raw: string): DraftImportPlan {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      lines: [],
      ignoredText: [],
      suggestedForm: null,
      warnings: []
    };
  }

  const explicitForm = detectExplicitForm(trimmed);
  const { title, content } = findTitle(trimmed);
  const lines: string[] = [];
  const ignoredText: string[] = [];
  const warnings: string[] = [];
  const segments = splitSegments(content);

  for (const segment of segments) {
    const length = characterCount(segment);
    if (!isInstruction(segment) && !isNote(segment) && (length === 5 || length === 7)) {
      lines.push(segment);
    } else {
      ignoredText.push(segment);
    }
  }

  const nonInstructionIgnored = ignoredText.filter(
    (segment) => !isInstruction(segment) && !isNote(segment)
  );
  const proseSeedOnly =
    lines.length === 0 &&
    explicitForm === null &&
    (segments.length > 1 ||
      nonInstructionIgnored.every((segment) => characterCount(segment) <= 7));
  const hasVerseLikeUnrecognizedText = nonInstructionIgnored.some(
    (segment) => characterCount(segment) > 7
  );
  if (
    !proseSeedOnly &&
    nonInstructionIgnored.length > 0 &&
    (lines.length > 0 || hasVerseLikeUnrecognizedText)
  ) {
    warnings.push(
      `有 ${nonInstructionIgnored.length} 段内容不是五言或七言完整诗句，未导入正文。`
    );
  }

  const inferredForm = inferForm(lines);
  const suggestedForm = explicitForm ?? inferredForm;
  if (explicitForm && lines.length > 0 && inferredForm !== explicitForm) {
    warnings.push(
      "已识别到的句数或字长与指定诗体不完全一致，请先核对导入预览。"
    );
  }
  if (!explicitForm && lines.length > 0 && !inferredForm) {
    warnings.push(
      "已识别到诗句，但句数或字长暂不能组成标准近体诗；可只保留简报或手动调整。"
    );
  }

  return {
    ...(title ? { title } : {}),
    lines,
    ignoredText: proseSeedOnly
      ? ignoredText.filter(
          (segment) => isInstruction(segment) || isNote(segment)
        )
      : ignoredText,
    suggestedForm,
    warnings
  };
}
