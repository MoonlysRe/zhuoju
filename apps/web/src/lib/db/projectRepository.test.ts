import "fake-indexeddb/auto";

import Dexie from "dexie";
import { afterEach, describe, expect, it } from "vitest";

import {
  createBlankProject,
  updateLineText,
  type PoemProject
} from "@zhuoju/poetry-core";

import {
  ProjectRepository,
  ProjectRepositoryError,
  ZhuojuDatabase,
  configureDatabase,
  openDatabase
} from "./projectRepository.js";

const openDatabases: ZhuojuDatabase[] = [];

function uniqueDatabaseName(): string {
  return `zhuoju-test-${crypto.randomUUID()}`;
}

function createDatabase(name = uniqueDatabaseName()): ZhuojuDatabase {
  const database = new ZhuojuDatabase(name);
  openDatabases.push(database);
  return database;
}

afterEach(async () => {
  await Promise.all(openDatabases.splice(0).map(async (database) => database.delete()));
});

describe("ProjectRepository", () => {
  it("defines project, snapshot, trash, and pack-cache tables", async () => {
    const database = createDatabase();
    await database.open();

    expect(database.tables.map((table) => table.name).sort()).toEqual([
      "packFiles",
      "packVersions",
      "projects",
      "snapshots",
      "trashedProjects"
    ]);
  });

  it("creates, updates, reads, lists, trashes, restores, and purges a project", async () => {
    const database = createDatabase();
    const repository = new ProjectRepository(database);
    const created = await repository.createProject({
      id: "project-1",
      form: "qijue",
      now: "2026-11-17T00:00:00Z"
    });

    expect(await repository.getProject(created.id)).toEqual(created);

    await repository.saveProject({
      ...created,
      title: "秋江晚望",
      lines: [
        updateLineText(created.lines[0]!, "秋色满江天欲暮"),
        ...created.lines.slice(1)
      ],
      updatedAt: "2026-11-17T01:00:00Z"
    });

    const summaries = await repository.listProjects();
    expect(summaries).toEqual([
      expect.objectContaining({
        id: "project-1",
        title: "秋江晚望",
        formType: "qijue",
        excerpt: "秋色满江天欲暮"
      })
    ]);

    await repository.deleteProject(created.id);

    expect(await repository.getProject(created.id)).toBeNull();
    expect(await repository.listProjects()).toEqual([]);
    expect(await repository.listDeletedProjects()).toEqual([
      expect.objectContaining({
        id: created.id,
        title: "秋江晚望"
      })
    ]);

    await repository.restoreProject(created.id);
    expect((await repository.getProject(created.id))?.title).toBe("秋江晚望");
    expect(await repository.listDeletedProjects()).toEqual([]);

    await repository.deleteProject(created.id);
    await repository.purgeProject(created.id);
    expect(await repository.listDeletedProjects()).toEqual([]);
    expect(await database.snapshots.where("projectId").equals(created.id).count()).toBe(0);
  });

  it("rejects an invalid project before writing it", async () => {
    const database = createDatabase();
    const repository = new ProjectRepository(database);
    const project = {
      ...createBlankProject({
        id: "invalid-project",
        now: "2026-11-17T00:00:00Z"
      }),
      schemaVersion: 2
    } as unknown as ReturnType<typeof createBlankProject>;

    await expect(repository.saveProject(project)).rejects.toMatchObject({
      code: "INVALID_PROJECT"
    });
    expect(await repository.getProject(project.id)).toBeNull();
  });

  it("returns a reasoned error instead of a half-valid corrupted project", async () => {
    const database = createDatabase();
    const repository = new ProjectRepository(database);
    const corrupted = {
      ...createBlankProject({
        id: "corrupt-project",
        now: "2026-11-17T00:00:00Z"
      }),
      lines: "not-an-array"
    };

    await database.projects.put(corrupted as unknown as PoemProject);

    await expect(repository.getProject("corrupt-project")).rejects.toMatchObject({
      code: "CORRUPT_PROJECT",
      projectId: "corrupt-project"
    });
  });
});

describe("database upgrades", () => {
  it("keeps the old database intact when an upgrade fails", async () => {
    const name = uniqueDatabaseName();
    const project = createBlankProject({
      id: "old-project",
      now: "2026-11-17T00:00:00Z"
    });
    const versionOne = new Dexie(name);
    configureDatabase(versionOne);
    await versionOne.open();
    await versionOne.table("projects").put(project);
    versionOne.close();

    const versionTwo = new Dexie(name);
    configureDatabase(versionTwo, {
      version: 4,
      upgrade: () => {
        throw new Error("intentional migration failure");
      }
    });

    await expect(openDatabase(versionTwo)).rejects.toMatchObject({
      code: "DATABASE_UPGRADE_FAILED"
    });
    versionTwo.close();

    const unchanged = new Dexie(name);
    configureDatabase(unchanged);
    await unchanged.open();

    expect(await unchanged.table("projects").get("old-project")).toEqual(project);

    unchanged.close();
    await Dexie.delete(name);
  });

  it("uses a stable reasoned error type", () => {
    const error = new ProjectRepositoryError("CORRUPT_PROJECT", "broken", {
      projectId: "project-1"
    });

    expect(error).toBeInstanceOf(Error);
    expect(error.code).toBe("CORRUPT_PROJECT");
    expect(error.projectId).toBe("project-1");
  });
});
