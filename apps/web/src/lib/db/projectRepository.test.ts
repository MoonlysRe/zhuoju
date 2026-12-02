import "fake-indexeddb/auto";

import { DATABASE_VERSION } from "./migrations.js";
import { cloneProjectWithNewIds, importProjectJson, toProjectJson } from "../../features/export/exportProject.js";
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
      "alternatives",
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

  it("rejects a stale tab atomically even when both writes have the same timestamp", async () => {
    const db = createDatabase();
    const first = new ProjectRepository(db);
    const second = new ProjectRepository(db);
    const original = await first.createProject({ form: "qijue" });
    const stale = (await second.getProject(original.id))!;
    await first.saveProject({ ...original, title: "先写入" }, original);
    await expect(second.saveProject({ ...stale, title: "稍后写入" }, stale))
      .rejects.toMatchObject({ code: "SAVE_CONFLICT" });
    expect((await first.getProject(original.id))?.title).toBe("先写入");
    const latest = (await second.getProject(original.id))!;
    await first.deleteProject(original.id);
    await expect(second.saveProject(latest, latest)).rejects.toMatchObject({ code: "SAVE_CONFLICT" });
    expect(await second.getProject(original.id)).toBeNull();
  });

  it("keeps independent alternatives across stale body saves, conflicting edits and trash", async () => {
    const repository = new ProjectRepository(createDatabase());
    const base = await repository.createProject({ form: "qijue" });
    const choice = { id: "one", lineId: base.lines[0]!.id, lineIndex: 0, baseText: "", text: "霜",
      origin: "user" as const, updatedAt: base.updatedAt, createdAt: base.createdAt };
    const first = await repository.putAlternative(base.id, choice, null);
    await repository.putAlternative(base.id, { ...choice, text: "晚霜" }, first);
    const fork = await repository.putAlternative(base.id, { ...choice, text: "晨霜" }, first);
    expect(fork.id).not.toBe(first.id);
    await repository.saveProject({ ...base, title: "新题" }, base);
    await repository.deleteProject(base.id);
    await repository.restoreProject(base.id);
    expect((await repository.listAlternatives(base.id)).map(item => item.text)).toEqual(expect.arrayContaining(["晚霜", "晨霜"]));
    await expect(repository.deleteAlternative(base.id, first)).rejects.toMatchObject({code: "SAVE_CONFLICT"});
  });

  it("restores JSON and remaps alternative line IDs in a copy", async () => {
    const db = createDatabase();
    const repository = new ProjectRepository(db);
    const base = await repository.createProject({ form: "qijue" });
    const row = { id: "original-choice", lineId: base.lines[1]!.id, lineIndex: 1,
      baseText: "", text: "晚风", origin: "user" as const, createdAt: base.createdAt, updatedAt: base.updatedAt };
    await repository.putAlternative(base.id, row, null);
    const loaded = (await repository.getProject(base.id))!;
    const restored = importProjectJson(toProjectJson(loaded));
    expect(restored.alternatives).toEqual([row]);
    const copy = cloneProjectWithNewIds(restored, base.updatedAt);
    await repository.saveProject(copy, null);
    const [cloned] = await repository.listAlternatives(copy.id);
    expect(cloned?.id).not.toBe(row.id);
    expect(cloned?.lineId).toBe(copy.lines[1]!.id);
    await repository.deleteProject(base.id);
    await repository.purgeProject(base.id);
    expect(await repository.listAlternatives(base.id)).toEqual([]);
    expect(await repository.listAlternatives(copy.id)).toHaveLength(1);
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
      version: DATABASE_VERSION + 1,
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
