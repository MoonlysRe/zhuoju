import {
  PoemProjectSchema,
  type CreationContext,
  type LineSpan,
  type PoemProject
} from "@zhuoju/poetry-core";

import { hashProject } from "../editor/snapshots.js";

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

interface CloneContext {
  usedIds: Set<string>;
}

function collectIds(project: PoemProject, ids: Set<string>): void {
  ids.add(project.id);
  for (const alternative of project.alternatives ?? []) {
    ids.add(alternative.id);
    ids.add(alternative.lineId);
  }
  for (const source of project.sourcesUsed) {
    ids.add(source.id);
  }
  for (const line of project.lines) {
    ids.add(line.id);
  }
  for (const record of project.adoptedAiRecords) {
    ids.add(record.id);
  }
  for (const snapshot of project.snapshots) {
    ids.add(snapshot.id);
    collectIds(snapshot.project, ids);
  }

  if (project.creationContext) {
    for (const item of [
      ...project.creationContext.questions,
      ...project.creationContext.directions,
      ...project.creationContext.skeleton,
      ...project.creationContext.references
    ]) {
      ids.add(item.id);
    }
  }
}

function nextId(context: CloneContext): string {
  let id = crypto.randomUUID();
  while (context.usedIds.has(id)) {
    id = crypto.randomUUID();
  }
  context.usedIds.add(id);
  return id;
}

function remapId(
  id: string,
  mapping: ReadonlyMap<string, string>,
  label: string
): string {
  const remapped = mapping.get(id);
  if (!remapped) {
    throw new Error(`Cannot clone project: unknown ${label} '${id}'.`);
  }
  return remapped;
}

function cloneSpan(
  span: LineSpan,
  sourceIds: ReadonlyMap<string, string>,
  aiRecordIds: ReadonlyMap<string, string>
): LineSpan {
  return {
    ...span,
    ...(span.sourceId
      ? {
          sourceId: remapId(span.sourceId, sourceIds, "sourceId")
        }
      : {}),
    ...(span.aiRecordId
      ? {
          aiRecordId: remapId(span.aiRecordId, aiRecordIds, "aiRecordId")
        }
      : {})
  };
}

function cloneCreationContext(
  context: CreationContext,
  cloneContext: CloneContext
): CreationContext {
  return {
    ...context,
    questions: context.questions.map((question) => ({
      ...question,
      id: nextId(cloneContext),
      options: [...question.options]
    })),
    directions: context.directions.map((direction) => ({
      ...direction,
      id: nextId(cloneContext),
      materialDirections: [...direction.materialDirections]
    })),
    skeleton: context.skeleton.map((slot) => ({
      ...slot,
      id: nextId(cloneContext)
    })),
    references: context.references.map((reference) => ({
      ...reference,
      id: nextId(cloneContext)
    }))
  };
}

function cloneProject(
  project: PoemProject,
  cloneContext: CloneContext,
  timestamps?: { createdAt: string; updatedAt: string }
): PoemProject {
  const sourceIds = new Map(
    project.sourcesUsed.map((source) => [source.id, nextId(cloneContext)])
  );
  const lineIds = new Map(
    project.lines.map((line) => [line.id, nextId(cloneContext)])
  );
  const aiRecordIds = new Map(
    project.adoptedAiRecords.map((record) => [
      record.id,
      nextId(cloneContext)
    ])
  );

  // A removed line still groups its orphaned alternatives in a copied draft.
  for (const alternative of project.alternatives ?? []) {
    if (!lineIds.has(alternative.lineId)) lineIds.set(alternative.lineId, nextId(cloneContext));
  }
  const snapshots = project.snapshots.map((snapshot) => {
    const clonedSnapshotProject = cloneProject(snapshot.project, cloneContext);
    return {
      ...snapshot,
      id: nextId(cloneContext),
      projectHash: hashProject(clonedSnapshotProject),
      project: clonedSnapshotProject
    };
  });

  return {
    ...project,
    id: nextId(cloneContext),
    brief: {
      ...project.brief,
      rawInputs: [...project.brief.rawInputs],
      mustInclude: [...project.brief.mustInclude],
      forbidden: [...project.brief.forbidden]
    },
    form: project.form ? { ...project.form } : null,
    sourcesUsed: project.sourcesUsed.map((source) => ({
      ...source,
      id: remapId(source.id, sourceIds, "source id"),
      ...(source.variants ? { variants: [...source.variants] } : {})
    })),
    lines: project.lines.map((line) => ({
      ...line,
      id: remapId(line.id, lineIds, "line id"),
      locks: line.locks.map((lock) => ({ ...lock })),
      spans: line.spans.map((span) =>
        cloneSpan(span, sourceIds, aiRecordIds)
      ),
      tonePattern: [...line.tonePattern]
    })),
    adoptedAiRecords: project.adoptedAiRecords.map((record) => ({
      ...record,
      id: remapId(record.id, aiRecordIds, "AI record id"),
      promptSnapshot:
        typeof record.promptSnapshot === "string"
          ? record.promptSnapshot
          : { ...record.promptSnapshot },
      ...(record.evidenceIds
        ? {
            evidenceIds: record.evidenceIds.map((sourceId) =>
              remapId(sourceId, sourceIds, "evidence source id")
            )
          }
        : {}),
      adoptedLineId: remapId(
        record.adoptedLineId,
        lineIds,
        "adopted line id"
      ),
      adoptedRange: cloneSpan(record.adoptedRange, sourceIds, aiRecordIds)
    })),
    ...(project.alternatives ? {
      alternatives: project.alternatives.map(item => ({
        ...item,
        id: nextId(cloneContext),
        lineId: remapId(item.lineId, lineIds, "alternative line"),
        ...(item.ai ? { ai: {
          ...item.ai,
          evidenceIds: item.ai.evidenceIds.map(id => sourceIds.get(id) ?? id)
        } } : {}),
        ...(item.spans ? { spans: item.spans.map(span => ({
          ...span,
          ...(span.sourceId ? { sourceId: sourceIds.get(span.sourceId) ?? span.sourceId } : {}),
          ...(span.aiRecordId ? { aiRecordId: aiRecordIds.get(span.aiRecordId) ?? span.aiRecordId } : {})
        })) } : {})
      }))
    } : {}),
    snapshots,
    ...(project.creationContext
      ? {
          creationContext: cloneCreationContext(
            project.creationContext,
            cloneContext
          )
        }
      : {}),
    createdAt: timestamps?.createdAt ?? project.createdAt,
    updatedAt: timestamps?.updatedAt ?? project.updatedAt
  };
}

export function cloneProjectWithNewIds(
  project: PoemProject,
  now: string
): PoemProject {
  const cloneContext: CloneContext = {
    usedIds: new Set()
  };
  collectIds(project, cloneContext.usedIds);

  return cloneProject(project, cloneContext, {
    createdAt: now,
    updatedAt: now
  });
}
