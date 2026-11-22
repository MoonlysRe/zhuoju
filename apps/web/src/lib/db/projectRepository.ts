import {
  PoemProjectSchema,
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

export interface ProjectSummary {
  id: string;
  title: string;
  status: PoemProject["status"];
  formType: Form | null;
  lineCount: number;
  excerpt: string;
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

function parseStoredProject(value: unknown, projectId: string): PoemProject {
  const result = PoemProjectSchema.safeParse(value);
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

function toStoredSnapshot(projectId: string, snapshot: PoemProject["snapshots"][number]) {
  return {
    id: snapshot.id,
    projectId,
    createdAt: snapshot.createdAt,
    snapshot
  } satisfies StoredProjectSnapshot;
}

export class ProjectRepository {
  constructor(private readonly database: ZhuojuDatabase) {}

  async createProject(
    input: Parameters<typeof createBlankProject>[0] = {}
  ): Promise<PoemProject> {
    const project = createBlankProject(input);
    await this.saveProject(project);
    return project;
  }

  async getProject(id: string): Promise<PoemProject | null> {
    try {
      const stored = await this.database.projects.get(id);
      return stored === undefined ? null : parseStoredProject(stored, id);
    } catch (error) {
      throw toOperationError(error);
    }
  }

  async listProjects(): Promise<ProjectSummary[]> {
    try {
      const stored = await this.database.projects.toArray();
      return stored
        .map((value) => parseStoredProject(value, value.id))
        .map((project) => ({
          id: project.id,
          title: project.title,
          status: project.status,
          formType: project.form?.type ?? null,
          lineCount: project.lines.length,
          excerpt:
            project.lines.find((line) => line.text.trim())?.text.trim() ??
            project.brief.theme?.trim() ??
            "还没有正文",
          hasBody: project.lines.some((line) => line.text.trim().length > 0),
          updatedAt: project.updatedAt
        }))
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

  async saveProject(project: PoemProject): Promise<void> {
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

    try {
      await this.database.transaction(
        "rw",
        this.database.projects,
        this.database.snapshots,
        async () => {
          await this.database.projects.put(result.data);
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
          await this.database.projects.put(project);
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
        this.database.trashedProjects,
        async () => {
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
