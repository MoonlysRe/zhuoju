import type { CreationBrief, Form, SkillLevel } from "@zhuoju/poetry-core";

import type {
  BriefQuestionLike,
  BriefRouteLike
} from "./creationContext.js";
import {
  STORAGE_KEYS,
  readStorage,
  writeStorage
} from "../../lib/storage/browserStorage.js";

export interface BriefApiData {
  brief: CreationBrief;
  suggestedForm: Form | null;
  formReason: string;
  questions?: BriefQuestionLike[];
  routes: BriefRouteLike[];
  evidenceIds: string[];
}

export const formSuggestionLabels: Record<Form, string> = {
  wujue: "采用五绝建议",
  qijue: "采用七绝建议",
  wulv: "采用五律建议",
  qilv: "采用七律建议"
};

export const formLabels: Record<Form, string> = {
  wujue: "五言绝句",
  qijue: "七言绝句",
  wulv: "五言律诗",
  qilv: "七言律诗"
};

export function readStoredSkill(): SkillLevel | null {
  const value = readStorage(STORAGE_KEYS.skillLevel);
  return value === "beginner" ||
    value === "intermediate" ||
    value === "advanced"
    ? value
    : null;
}

export function storeSkill(value: SkillLevel): void {
  writeStorage(STORAGE_KEYS.skillLevel, value);
}
