import Dexie, { type Table } from "dexie";

import type { PoemProject, ProjectSnapshot } from "@zhuoju/poetry-core";

import { configureDatabase } from "./migrations.js";

export interface StoredProjectSnapshot {
  id: string;
  projectId: string;
  createdAt: string;
  snapshot: ProjectSnapshot;
}

export class ZhuojuDatabase extends Dexie {
  projects!: Table<PoemProject, string>;
  snapshots!: Table<StoredProjectSnapshot, string>;

  constructor(name = "zhuoju") {
    super(name);
    configureDatabase(this);
    this.projects = this.table("projects");
    this.snapshots = this.table("snapshots");
  }
}
