import type { Form } from "@zhuoju/poetry-core";

export function splitDraft(raw: string): string[] {
  return raw
    .split(/\r?\n|[。！？；;]/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export function inferForm(lines: string[]): Form | null {
  const normalized = lines.map((line) => line.trim()).filter(Boolean);
  if (normalized.length === 0) {
    return null;
  }

  const lengths = normalized.map((line) => Array.from(line).length);
  const length = lengths[0];
  if (!lengths.every((candidate) => candidate === length)) {
    return null;
  }

  if (normalized.length === 4 && length === 5) {
    return "wujue";
  }
  if (normalized.length === 4 && length === 7) {
    return "qijue";
  }
  if (normalized.length === 8 && length === 5) {
    return "wulv";
  }
  if (normalized.length === 8 && length === 7) {
    return "qilv";
  }

  return null;
}
