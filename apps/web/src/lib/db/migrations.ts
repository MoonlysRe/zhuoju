import Dexie, { type Transaction } from "dexie";

import { ProjectRepositoryError } from "./errors.js";

export const DATABASE_VERSION = 1;

export const DATABASE_STORES = {
  projects: "id,updatedAt,status",
  snapshots: "id,projectId,createdAt"
} as const;

export interface DatabaseMigrationOptions {
  version?: number;
  upgrade?: (transaction: Transaction) => Promise<void> | void;
}

export function configureDatabase(
  database: Dexie,
  options: DatabaseMigrationOptions = {}
): void {
  database.version(1).stores(DATABASE_STORES);

  const targetVersion = options.version ?? DATABASE_VERSION;
  if (targetVersion > 1) {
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
