import { FORM_LAYOUTS } from "./forms.js";
import type { CreationStage, PoemProject } from "./types.js";

export function creationBodyFingerprint(project: PoemProject): string {
  const value = [
    project.form?.type ?? "none",
    project.form?.rhymeBook ?? "none",
    ...project.lines.map((line) => line.text)
  ].join("\u0000");
  const bytes = new TextEncoder().encode(value);
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  let hash = 0xcbf29ce484222325n;
  for (const byte of bytes) {
    hash ^= BigInt(byte);
    hash = (hash * prime) & mask;
  }
  return `fnv1a64:${hash.toString(16).padStart(16, "0")}`;
}

export function advanceCreationStage(
  project: PoemProject,
  now: string
): PoemProject {
  const context = project.creationContext;
  if (!context) {
    return project;
  }

  const hasAnyText = project.lines.some((line) => line.text.trim().length > 0);
  const layout = project.form ? FORM_LAYOUTS[project.form.type] : null;
  const isFull =
    Boolean(layout) &&
    project.lines.length === layout!.lineCount &&
    project.lines.every(
      (line) => Array.from(line.text).length === layout!.charactersPerLine
    );
  const bodyFingerprint = creationBodyFingerprint(project);
  const bodyWasUnversioned = context.bodyFingerprint === undefined;
  const bodyChanged =
    !bodyWasUnversioned && context.bodyFingerprint !== bodyFingerprint;
  const bodyVersionChanged = bodyWasUnversioned ? hasAnyText : bodyChanged;

  let nextStage: CreationStage = context.stage;
  if (isFull) {
    nextStage = "full";
  } else if (hasAnyText) {
    nextStage = "partial";
  } else if (context.stage === "partial" || context.stage === "full") {
    nextStage = context.skeleton.length
      ? "skeleton"
      : context.directions.some((direction) => direction.status === "selected")
        ? "intent"
        : "seed";
  }

  const stageChanged = nextStage !== context.stage;
  if (!stageChanged && !bodyWasUnversioned && !bodyChanged) {
    return project;
  }

  return {
    ...project,
    creationContext: {
      ...context,
      stage: nextStage,
      revision:
        context.revision +
        (stageChanged || bodyVersionChanged ? 1 : 0),
      updatedAt: now,
      bodyRevision:
        (context.bodyRevision ?? 0) + (bodyVersionChanged ? 1 : 0),
      bodyFingerprint
    },
    updatedAt: now
  };
}
