export type ProjectRepositoryErrorCode =
  | "CORRUPT_PROJECT"
  | "INVALID_PROJECT"
  | "SAVE_CONFLICT"
  | "DATABASE_UPGRADE_FAILED"
  | "DATABASE_OPERATION_FAILED";

interface ProjectRepositoryErrorOptions {
  projectId?: string | undefined;
  cause?: unknown;
}

export class ProjectRepositoryError extends Error {
  readonly code: ProjectRepositoryErrorCode;
  readonly projectId: string | undefined;

  constructor(
    code: ProjectRepositoryErrorCode,
    message: string,
    options: ProjectRepositoryErrorOptions = {}
  ) {
    super(
      message,
      options.cause === undefined
        ? undefined
        : {
            cause: options.cause
          }
    );
    this.name = "ProjectRepositoryError";
    this.code = code;
    this.projectId = options.projectId;
  }
}
