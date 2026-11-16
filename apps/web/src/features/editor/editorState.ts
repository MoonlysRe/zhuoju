export function characterLength(value: string): number {
  return Array.from(value).length;
}

export function sanitizeLineText(value: string, maximumCharacters: number): string {
  const withoutLayoutWhitespace = value.replace(/\s+/g, "");
  return Array.from(withoutLayoutWhitespace).slice(0, maximumCharacters).join("");
}

export function splitPastedLines(value: string): string[] {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}
