import type {
  CreationContext,
  GlobalAnalysisKind
} from "@zhuoju/poetry-core";

export type GlobalAnalysisState = "unsynced" | "current" | "stale";

export function getGlobalAnalysisState(
  context: CreationContext
): GlobalAnalysisState {
  if (!context.globalAnalysis) {
    return "unsynced";
  }
  return context.globalAnalysis.basisBodyRevision ===
    (context.bodyRevision ?? 0)
    ? "current"
    : "stale";
}

export function markGlobalAnalysisSynced(
  context: CreationContext,
  kind: GlobalAnalysisKind,
  now: string,
  bodyRevision = context.bodyRevision ?? 0
): CreationContext {
  const existing = context.globalAnalysis;
  if (
    existing?.basisBodyRevision === bodyRevision &&
    existing.kinds.includes(kind)
  ) {
    return context;
  }
  const kinds =
    existing?.basisBodyRevision === bodyRevision
      ? [...new Set([...existing.kinds, kind])]
      : [kind];
  return {
    ...context,
    revision: context.revision + 1,
    updatedAt: now,
    globalAnalysis: {
      basisBodyRevision: bodyRevision,
      syncedAt: now,
      kinds
    }
  };
}
