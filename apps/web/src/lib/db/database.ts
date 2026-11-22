import Dexie, { type Table } from "dexie";

import type { PoemProject, ProjectSnapshot } from "@zhuoju/poetry-core";

import { configureDatabase } from "./migrations.js";

export interface StoredProjectSnapshot {
  id: string;
  projectId: string;
  createdAt: string;
  snapshot: ProjectSnapshot;
}

export interface StoredTrashedProject {
  id: string;
  projectId: string;
  deletedAt: string;
  project: PoemProject;
}

export class ZhuojuDatabase extends Dexie {
  projects!: Table<PoemProject, string>;
  snapshots!: Table<StoredProjectSnapshot, string>;
  trashedProjects!: Table<StoredTrashedProject, string>;

  constructor(name = "zhuoju") {
    super(name);
    configureDatabase(this);
    this.projects = this.table("projects");
    this.snapshots = this.table("snapshots");
    this.trashedProjects = this.table("trashedProjects");
  }
}
