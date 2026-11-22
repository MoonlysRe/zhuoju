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

/**
 * Primary action label for a suggested form. Single source of truth: the
 * confirmation view and the E2E fixtures both read it, so a wording change
 * cannot silently break the browser suite.
 */
export function formSuggestionPrimaryAction(form: Form): string {
  return formSuggestionLabels[form].replace("建议", "，继续选择方向");
}

export const formLabels: Record<Form, string> = {
  wujue: "五言绝句",
  qijue: "七言绝句",
  wulv: "五言律诗",
  qilv: "七言律诗"
};

export function defaultProjectTitle(brief: CreationBrief): string {
  const candidate =
    brief.theme?.trim() ||
    brief.rawInputs.map((input) => input.trim()).find(Boolean) ||
    "未命名诗稿";
  const concise = candidate.split(/[（(]/u)[0]?.trim() || candidate;
  const characters = Array.from(concise);
  return characters.length > 24
    ? `${characters.slice(0, 24).join("")}…`
    : concise;
}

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
