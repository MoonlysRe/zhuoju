import Dexie, { type Table } from "dexie";

import type { LineAlternative, PoemProject, ProjectSnapshot } from "@zhuoju/poetry-core";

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

export interface StoredPackFile {
  key: string;
  version: string;
  path: string;
  size: number;
  sha256: string;
  installedAt: string;
  lastAccessedAt: string;
}

export interface StoredPackVersion {
  version: string;
  installedAt: string;
  format: "legacy-single-file" | "sharded-v1";
  complete: boolean;
}

export class ZhuojuDatabase extends Dexie {
  projects!: Table<PoemProject & { storageRevision?: string }, string>;
  alternatives!: Table<LineAlternative & { projectId: string }, [string, string]>;
  snapshots!: Table<StoredProjectSnapshot, string>;
  trashedProjects!: Table<StoredTrashedProject, string>;
  packFiles!: Table<StoredPackFile, string>;
  packVersions!: Table<StoredPackVersion, string>;

  constructor(name = "zhuoju") {
    super(name);
    configureDatabase(this);
    this.alternatives = this.table("alternatives");
    this.projects = this.table("projects");
    this.snapshots = this.table("snapshots");
    this.trashedProjects = this.table("trashedProjects");
    this.packFiles = this.table("packFiles");
    this.packVersions = this.table("packVersions");
  }
}
