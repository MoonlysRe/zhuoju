import { PoemProjectSchema, type PoemProject } from "@zhuoju/poetry-core";

export function toProjectJson(project: PoemProject): string {
  const validated = PoemProjectSchema.parse(project);
  return `${JSON.stringify(validated, null, 2)}\n`;
}
