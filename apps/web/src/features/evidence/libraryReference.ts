import type {
  CreationReference,
  PoemProject
} from "@zhuoju/poetry-core";

import type { SearchMaterial } from "../../workers/search.types.js";
import { STORAGE_KEYS } from "../../lib/storage/browserStorage.js";

export const LAST_PROJECT_ID_KEY = STORAGE_KEYS.lastProjectId;

export function addLibraryMaterialToProject(
  project: PoemProject,
  material: SearchMaterial,
  now: string
): PoemProject {
  const context = project.creationContext ?? {
    schemaVersion: 1 as const,
    stage: "intent" as const,
    seed:
      project.brief.theme?.trim() ||
      project.brief.rawInputs[0]?.trim() ||
      project.title,
    questions: [],
    directions: [],
    skeleton: [],
    references: [],
    revision: 1,
    updatedAt: now
  };
  const kind: CreationReference["kind"] =
    material.sourceTier === "web"
      ? "web_evidence"
      : material.sourceTier === "ai_association"
        ? "ai_association"
        : "corpus_line";
  const sourceName = [
    material.author,
    material.title ? `《${material.title}》` : "",
    material.sourceName
  ]
    .filter(Boolean)
    .join(" · ");
  const existing = context.references.some(
    (reference) =>
      reference.kind === kind &&
      reference.text === material.lineText &&
      reference.sourceName === sourceName
  );
  if (existing) {
    return project;
  }

  const reference: CreationReference = {
    id: `library-${material.id}`,
    kind,
    text: material.lineText,
    sourceName,
    ...(material.sourceUrl ? { sourceUrl: material.sourceUrl } : {}),
    sourceTier: material.sourceTier,
    status: "pinned"
  };
  return {
    ...project,
    creationContext: {
      ...context,
      references: [...context.references, reference],
      revision: context.revision + 1,
      updatedAt: now
    },
    updatedAt: now
  };
}
