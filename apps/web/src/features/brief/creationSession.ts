import { z } from "zod";

import {
  CreationBriefSchema,
  CreationContextSchema,
  type Form,
  type SkillLevel
} from "@zhuoju/poetry-core";

import type { CorpusReferenceMatch } from "./creationContext.js";
import type { DraftImportPlan } from "./draftParser.js";
import type { FormSuggestion } from "./localBriefParser.js";

export const CREATION_SESSION_STORAGE_KEY = "zhuoju.creationSession.v1";

export type CreationSessionAiState =
  | "idle"
  | "loading"
  | "settled"
  | "failed";

export interface CreationSessionV1 {
  schemaVersion: 1;
  savedAt: string;
  rawInput: string;
  brief: z.infer<typeof CreationBriefSchema> | null;
  creationContext: z.infer<typeof CreationContextSchema> | null;
  form: Form | null;
  skillLevel: SkillLevel;
  suggestion: FormSuggestion | null;
  importPlan: DraftImportPlan | null;
  includeDraftLines: boolean;
  exactImportSources: Record<string, CorpusReferenceMatch["source"]>;
  aiState: CreationSessionAiState;
  aiNotice: string | null;
}

export interface CreationSessionStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const FormSchema = z.enum(["wujue", "qijue", "wulv", "qilv"]);
const SkillLevelSchema = z.enum(["beginner", "intermediate", "advanced"]);
const FormSuggestionSchema = z
  .object({
    form: FormSchema.nullable(),
    reason: z.string()
  })
  .strict();
const DraftImportPlanSchema = z
  .object({
    title: z.string().optional(),
    lines: z.array(z.string()),
    ignoredText: z.array(z.string()),
    suggestedForm: FormSchema.nullable(),
    warnings: z.array(z.string())
  })
  .strict();
const CorpusSourceSchema = z
  .object({
    id: z.string().min(1),
    lineText: z.string(),
    title: z.string(),
    author: z.string(),
    dynasty: z.string(),
    sourceName: z.string(),
    sourceUrl: z.string().url().optional()
  })
  .strict();
const CreationSessionSchema = z
  .object({
    schemaVersion: z.literal(1),
    savedAt: z.string().min(1),
    rawInput: z.string(),
    brief: CreationBriefSchema.nullable(),
    creationContext: CreationContextSchema.nullable(),
    form: FormSchema.nullable(),
    skillLevel: SkillLevelSchema,
    suggestion: FormSuggestionSchema.nullable(),
    importPlan: DraftImportPlanSchema.nullable(),
    includeDraftLines: z.boolean(),
    exactImportSources: z.record(z.string(), CorpusSourceSchema),
    aiState: z.enum(["idle", "loading", "settled", "failed"]),
    aiNotice: z.string().nullable()
  })
  .strict();

function browserStorage(): CreationSessionStorage | null {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

function removeInvalidSession(storage: CreationSessionStorage): void {
  try {
    storage.removeItem(CREATION_SESSION_STORAGE_KEY);
  } catch {
    // A blocked storage API is equivalent to having no recoverable session.
  }
}

export function readCreationSession(
  storage: CreationSessionStorage | null = browserStorage()
): CreationSessionV1 | null {
  if (!storage) {
    return null;
  }

  let serialized: string | null;
  try {
    serialized = storage.getItem(CREATION_SESSION_STORAGE_KEY);
  } catch {
    return null;
  }
  if (!serialized) {
    return null;
  }

  try {
    const parsed = CreationSessionSchema.safeParse(JSON.parse(serialized));
    if (!parsed.success) {
      removeInvalidSession(storage);
      return null;
    }
    return parsed.data as CreationSessionV1;
  } catch {
    removeInvalidSession(storage);
    return null;
  }
}

export function writeCreationSession(
  session: CreationSessionV1,
  storage: CreationSessionStorage | null = browserStorage()
): void {
  if (!storage) {
    return;
  }
  try {
    storage.setItem(CREATION_SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Draft creation must remain usable even if persistence is unavailable.
  }
}

export function clearCreationSession(
  storage: CreationSessionStorage | null = browserStorage()
): void {
  if (!storage) {
    return;
  }
  removeInvalidSession(storage);
}
