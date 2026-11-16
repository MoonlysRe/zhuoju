import type { PoemProject, ProjectSnapshot, SnapshotReason } from "@zhuoju/poetry-core";

export interface CreateSnapshotOptions {
  id?: string;
  now?: string;
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalize);
  }

  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, item]) => item !== undefined)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, item]) => [key, canonicalize(item)])
    );
  }

  return value;
}

export function hashProject(project: PoemProject): string {
  const content = JSON.stringify(canonicalize(project));
  const bytes = new TextEncoder().encode(content);
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  let hash = 0xcbf29ce484222325n;

  for (const byte of bytes) {
    hash ^= BigInt(byte);
    hash = (hash * prime) & mask;
  }

  return `fnv1a64:${hash.toString(16).padStart(16, "0")}`;
}

export function createProjectSnapshot(
  project: PoemProject,
  reason: SnapshotReason,
  options: CreateSnapshotOptions = {}
): ProjectSnapshot {
  const snapshotProject: PoemProject = {
    ...project,
    snapshots: []
  };

  return {
    id: options.id ?? crypto.randomUUID(),
    reason,
    createdAt: options.now ?? new Date().toISOString(),
    projectHash: hashProject(snapshotProject),
    project: snapshotProject
  };
}
