import { PoemProjectSchema, type PoemProject } from "@zhuoju/poetry-core";

export interface ProjectImportIssue {
  path: string;
  message: string;
}

export class ProjectImportError extends Error {
  readonly issues: ProjectImportIssue[];

  constructor(message: string, issues: ProjectImportIssue[]) {
    super(message);
    this.name = "ProjectImportError";
    this.issues = issues;
  }
}

export function recoverProjectFromRaw(value: unknown): PoemProject {
  const result = PoemProjectSchema.safeParse(value);
  if (!result.success) {
    throw new ProjectImportError(
      "导入项目不符合当前数据契约。",
      result.error.issues.map((issue) => ({
        path: issue.path.map(String).join("."),
        message: issue.message
      }))
    );
  }
  return result.data;
}

export function importProjectJson(raw: string): PoemProject {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new ProjectImportError("导入内容不是有效 JSON。", [
      {
        path: "$",
        message: "JSON 语法错误"
      }
    ]);
  }
  return recoverProjectFromRaw(value);
}
