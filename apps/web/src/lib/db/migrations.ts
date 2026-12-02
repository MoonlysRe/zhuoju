import Dexie, { type Transaction } from "dexie";

import { ProjectRepositoryError } from "./errors.js";

export const DATABASE_VERSION = 4;

export const DATABASE_STORES_V1 = {
  projects: "id,updatedAt,status",
  snapshots: "id,projectId,createdAt"
} as const;

export const DATABASE_STORES_V2 = {
  ...DATABASE_STORES_V1,
  trashedProjects: "id,projectId,deletedAt"
} as const;

const DATABASE_STORES_V3 = {
  ...DATABASE_STORES_V2,
  packFiles: "key,version,path,lastAccessedAt",
  packVersions: "version,installedAt,complete"
} as const;

export const DATABASE_STORES = { ...DATABASE_STORES_V3, alternatives: "[projectId+id],projectId" };

export interface DatabaseMigrationOptions {
  version?: number;
  upgrade?: (transaction: Transaction) => Promise<void> | void;
}

export function configureDatabase(
  database: Dexie,
  options: DatabaseMigrationOptions = {}
): void {
  database.version(1).stores(DATABASE_STORES_V1);
  database.version(2).stores(DATABASE_STORES_V2);
  database.version(3).stores(DATABASE_STORES_V3);
  database.version(4).stores(DATABASE_STORES);

  const targetVersion = options.version ?? DATABASE_VERSION;
  if (targetVersion > DATABASE_VERSION) {
    database
      .version(targetVersion)
      .stores(DATABASE_STORES)
      .upgrade(async (transaction) => {
        try {
          await options.upgrade?.(transaction);
        } catch (error) {
          throw new ProjectRepositoryError(
            "DATABASE_UPGRADE_FAILED",
            "Local database upgrade failed. The previous database was kept unchanged.",
            { cause: error }
          );
        }
      });
  }
}

export async function openDatabase(database: Dexie): Promise<void> {
  try {
    await database.open();
  } catch (error) {
    database.close();

    if (error instanceof ProjectRepositoryError) {
      throw error;
    }

    if (error instanceof Error && error.name === Dexie.errnames.Upgrade) {
      throw new ProjectRepositoryError(
        "DATABASE_UPGRADE_FAILED",
        "Local database upgrade failed. The previous database was kept unchanged.",
        { cause: error }
      );
    }

    throw new ProjectRepositoryError(
      "DATABASE_OPERATION_FAILED",
      "Local database could not be opened.",
      { cause: error }
    );
  }
}
