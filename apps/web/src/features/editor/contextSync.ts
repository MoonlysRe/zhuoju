import type {
  CreationContext,
  GlobalAnalysisKind
} from "@zhuoju/poetry-core";

export type GlobalAnalysisState = "unsynced" | "current" | "stale";

export function getGlobalAnalysisState(
  context: CreationContext
): GlobalAnalysisState {
  const analysis = context.globalAnalysis;
  if (!analysis) {
    return "unsynced";
  }
  return analysis.basisBodyRevision === (context.bodyRevision ?? 0) &&
    analysis.basisContextRevision === context.revision
    ? "current"
    : "stale";
}

export function markGlobalAnalysisSynced(
  context: CreationContext,
  kind: GlobalAnalysisKind,
  now: string,
  bodyRevision = context.bodyRevision ?? 0,
  contextRevision = context.revision
): CreationContext {
  const existing = context.globalAnalysis;
  if (
    existing?.basisBodyRevision === bodyRevision &&
    existing.basisContextRevision === contextRevision &&
    existing.kinds.includes(kind)
  ) {
    return context;
  }
  const kinds =
    existing?.basisBodyRevision === bodyRevision &&
    existing.basisContextRevision === contextRevision
      ? [...new Set([...existing.kinds, kind])]
      : [kind];
  return {
    ...context,
    updatedAt: now,
    globalAnalysis: {
      basisBodyRevision: bodyRevision,
      basisContextRevision: contextRevision,
      syncedAt: now,
      kinds
    }
  };
}
