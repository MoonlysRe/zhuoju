import {
  PoemProjectSchema,
  LineAlternativeSchema,
  type LineAlternative,
  createBlankProject,
  type Form,
  type PoemProject
} from "@zhuoju/poetry-core";

import {
  ZhuojuDatabase,
  type StoredProjectSnapshot,
  type StoredTrashedProject
} from "./database.js";
import { ProjectRepositoryError } from "./errors.js";
import { originalBriefInputs } from "../../features/brief/creationContext.js";

export interface ProjectSummary {
  id: string;
  title: string;
  status: PoemProject["status"];
  formType: Form | null;
  lineCount: number;
  excerpt: string;
  searchTexts?: string[];
  hasBody: boolean;
  updatedAt: string;
}

export interface DeletedProjectSummary extends ProjectSummary {
  deletedAt: string;
}

function toOperationError(error: unknown): ProjectRepositoryError {
  if (error instanceof ProjectRepositoryError) {
    return error;
  }

  return new ProjectRepositoryError(
    "DATABASE_OPERATION_FAILED",
    "Local project storage operation failed.",
    { cause: error }
  );
}

function parseStoredProject(value: PoemProject & { storageRevision?: string }, projectId: string): PoemProject {
  const data = { ...value };
  delete data.storageRevision;
  const result = PoemProjectSchema.safeParse(data);
  if (!result.success) {
    throw new ProjectRepositoryError(
      "CORRUPT_PROJECT",
      `Stored project '${projectId}' is corrupt or incompatible.`,
      {
        projectId,
        cause: result.error
      }
    );
  }

  return result.data;
}

function fromStoredAlternative(row: LineAlternative & { projectId: string }): LineAlternative {
  const { projectId, ...alternative } = row;
  if (!projectId) throw new ProjectRepositoryError("CORRUPT_PROJECT", "备选缺少所属草稿。");
  return LineAlternativeSchema.parse(alternative);
}

function toStoredSnapshot(projectId: string, snapshot: PoemProject["snapshots"][number]) {
  return {
    id: snapshot.id,
    projectId,
    createdAt: snapshot.createdAt,
    snapshot
  } satisfies StoredProjectSnapshot;
}

export class ProjectRepository {
  // Revision tokens belong to local storage, outside the exported poem schema.
  private readonly revisions = new WeakMap<PoemProject, string>();

  constructor(private readonly database: ZhuojuDatabase) {}

  async createProject(
    input: Parameters<typeof createBlankProject>[0] = {}
  ): Promise<PoemProject> {
    const project = createBlankProject(input);
    await this.saveProject(project, null);
    return project;
  }

  async getProject(id: string): Promise<PoemProject | null> {
    try {
      return await this.database.transaction("r", this.database.projects, this.database.alternatives, async () => {
        const stored = await this.database.projects.get(id);
        if (!stored) return null;
        const project = parseStoredProject(stored, id);
        const alternatives = await this.listAlternatives(id);
        if (alternatives.length) project.alternatives = alternatives;
        this.revisions.set(project, stored.storageRevision ?? "legacy");
        return project;
      });
    } catch (error) {
      throw toOperationError(error);
    }
  }

  async listAlternatives(projectId: string): Promise<LineAlternative[]> {
    const rows = await this.database.alternatives.where("projectId").equals(projectId).toArray();
    return rows.map(fromStoredAlternative);
  }

  async putAlternative(projectId: string, input: LineAlternative, expected: LineAlternative | null): Promise<LineAlternative> {
    const next = LineAlternativeSchema.parse(input);
    return this.database.transaction("rw", this.database.projects, this.database.alternatives, async () => {
      if (!await this.database.projects.get(projectId)) {
        throw new ProjectRepositoryError("SAVE_CONFLICT", "草稿已移除，无法写入备选。");
      }
      const stored = await this.database.alternatives.get([projectId, next.id]);
      const current = stored && fromStoredAlternative(stored);
      if (JSON.stringify(current) === JSON.stringify(next)) return next;
      if (JSON.stringify(current ?? null) !== JSON.stringify(expected && LineAlternativeSchema.parse(expected))) {
        next.id = crypto.randomUUID();
      }
      await this.database.alternatives.put({ ...next, projectId });
      return next;
    });
  }

  async deleteAlternative(projectId: string, expected: LineAlternative): Promise<void> {
    await this.database.transaction("rw", this.database.projects, this.database.alternatives, async () => {
      if (!await this.database.projects.get(projectId)) throw new ProjectRepositoryError("SAVE_CONFLICT", "草稿已移除。");
      const key: [string, string] = [projectId, expected.id];
      const current = await this.database.alternatives.get(key);
      if (!current) return;
      if (JSON.stringify(fromStoredAlternative(current)) !== JSON.stringify(LineAlternativeSchema.parse(expected))) {
        throw new ProjectRepositoryError("SAVE_CONFLICT", "备选已由另一窗口修改，请重新查看。");
      }
      await this.database.alternatives.delete(key);
    });
  }

  async listProjects(): Promise<ProjectSummary[]> {
    try {
      const stored = await this.database.projects.toArray();
      return stored
        .map((value) => parseStoredProject(value, value.id))
        .map((project) => this.summarize(project))
        .sort(
          (left, right) =>
            right.updatedAt.localeCompare(left.updatedAt) || left.id.localeCompare(right.id)
        );
    } catch (error) {
      throw toOperationError(error);
    }
  }

  async listDeletedProjects(): Promise<DeletedProjectSummary[]> {
    try {
      const stored = await this.database.trashedProjects.toArray();
      return stored
        .map((record) => {
          const project = parseStoredProject(record.project, record.projectId);
          return {
            ...this.summarize(project),
            deletedAt: record.deletedAt
          };
        })
        .sort(
          (left, right) =>
            right.deletedAt.localeCompare(left.deletedAt) ||
            left.id.localeCompare(right.id)
        );
    } catch (error) {
      throw toOperationError(error);
    }
  }

  async saveProject(project: PoemProject, expected?: PoemProject | null, replaceAlternatives = false): Promise<void> {
    const result = PoemProjectSchema.safeParse(project);
    if (!result.success) {
      throw new ProjectRepositoryError(
        "INVALID_PROJECT",
        `Project '${project.id}' failed validation and was not saved.`,
        {
          projectId: project.id,
          cause: result.error
        }
      );
    }

    const storageRevision = crypto.randomUUID();
    try {
      await this.database.transaction(
        "rw",
        this.database.projects,
        this.database.snapshots,
        this.database.alternatives,
        this.database.trashedProjects,
        async () => {
          const stored = await this.database.projects.get(project.id);
          const stale = expected && (!stored || expected.id !== project.id ||
            this.revisions.get(expected) !== (stored.storageRevision ?? "legacy"));
          if (stale || (expected === null && stored) ||
              (!stored && await this.database.trashedProjects.get(project.id))) {
            throw new ProjectRepositoryError("SAVE_CONFLICT",
              "此稿已在另一窗口更新或移入回收站。", { projectId: project.id });
          }
          if (replaceAlternatives) {
            const current = await this.listAlternatives(project.id);
            if (JSON.stringify(current) !== JSON.stringify(expected?.alternatives ?? [])) {
              throw new ProjectRepositoryError("SAVE_CONFLICT", "备选已变化，请重新导入。");
            }
            await this.database.alternatives.where("projectId").equals(project.id).delete();
          }
          const baselineIds = new Set(replaceAlternatives ? [] : expected?.alternatives?.map(item => item.id));
          const { alternatives = [], ...body } = result.data;
          for (const item of alternatives) {
            if (!baselineIds.has(item.id) && !await this.database.alternatives.get([project.id, item.id])) {
              await this.database.alternatives.add({ ...item, projectId: project.id });
            }
          }
          await this.database.projects.put({ ...body, storageRevision });
          await this.database.snapshots.where("projectId").equals(result.data.id).delete();

          if (result.data.snapshots.length > 0) {
            await this.database.snapshots.bulkPut(
              result.data.snapshots.map((snapshot) =>
                toStoredSnapshot(result.data.id, snapshot)
              )
            );
          }
        }
      );
      this.revisions.set(project, storageRevision);
    } catch (error) {
      throw toOperationError(error);
    }
  }

  async deleteProject(id: string): Promise<void> {
    try {
      await this.database.transaction(
        "rw",
        this.database.projects,
        this.database.trashedProjects,
        async () => {
          const stored = await this.database.projects.get(id);
          if (!stored) {
            return;
          }
          const project = parseStoredProject(stored, id);
          await this.database.trashedProjects.put({
            id,
            projectId: id,
            deletedAt: new Date().toISOString(),
            project
          } satisfies StoredTrashedProject);
          await this.database.projects.delete(id);
        }
      );
    } catch (error) {
      throw toOperationError(error);
    }
  }

  async restoreProject(id: string): Promise<void> {
    try {
      await this.database.transaction(
        "rw",
        this.database.projects,
        this.database.trashedProjects,
        async () => {
          const stored = await this.database.trashedProjects.get(id);
          if (!stored) {
            return;
          }
          const project = parseStoredProject(stored.project, id);
          await this.database.projects.put({ ...project, storageRevision: crypto.randomUUID() });
          await this.database.trashedProjects.delete(id);
        }
      );
    } catch (error) {
      throw toOperationError(error);
    }
  }

  async purgeProject(id: string): Promise<void> {
    try {
      await this.database.transaction(
        "rw",
        this.database.snapshots,
        this.database.alternatives,
        this.database.trashedProjects,
        async () => {
          await this.database.alternatives.where("projectId").equals(id).delete();
          await this.database.snapshots.where("projectId").equals(id).delete();
          await this.database.trashedProjects.delete(id);
        }
      );
    } catch (error) {
      throw toOperationError(error);
    }
  }

  private summarize(project: PoemProject): ProjectSummary {
    return {
      id: project.id,
      title: project.title,
      status: project.status,
      formType: project.form?.type ?? null,
      lineCount: project.lines.length,
      searchTexts: [
        ...project.lines.map((line) => line.text),
        project.brief.theme ?? "",
        ...originalBriefInputs(project.brief, project.creationContext)
      ].filter((text) => text.trim()),
      excerpt:
        project.lines.find((line) => line.text.trim())?.text.trim() ??
        project.brief.theme?.trim() ??
        "还没有正文",
      hasBody: project.lines.some((line) => line.text.trim().length > 0),
      updatedAt: project.updatedAt
    };
  }
}

export { ProjectRepositoryError } from "./errors.js";
export { configureDatabase, openDatabase } from "./migrations.js";
export { ZhuojuDatabase } from "./database.js";
