import { readJsonStorage, writeStorage } from "../../lib/storage/browserStorage";

export const openingModes = [
  { id: "idea", label: "有个念头", detail: "从一段白话、一件小事或一个画面开始。", question: "那个画面里，什么最让你舍不得移开目光？" },
  { id: "line", label: "已有一句诗", detail: "写下已经想到的那句，再想怎么接。", question: "把想到的诗句写进诗稿。这一句里，你最想保住什么？" },
  { id: "draft", label: "有一份草稿", detail: "贴入旧稿，从最想改的那句开始。", question: "读一遍旧稿，哪一句离你想写的意思最远？" },
  { id: "inspiration", label: "还没想好", detail: "从刚听到、看到或记起的一点细节找灵感。", question: "今天有没有一个声音、动作或画面，你现在还记得？" },
  { id: "direct", label: "直接写", detail: "打开空白诗稿，先落笔，随时收起引导。", question: "先写头一句。你希望读者最先看到什么？" }
] as const;

export type OpeningMode = typeof openingModes[number]["id"];
export const guideSteps = ["起意", "落笔", "推敲"] as const;
export interface GuideProgress { mode: OpeningMode; step: number; collapsed: boolean }

const guideKey = (projectId: string) => `zhuoju.writingGuide.${projectId}`;

export function readGuide(projectId: string): GuideProgress | null {
  const value = readJsonStorage(guideKey(projectId)) as Partial<GuideProgress> | null;
  if (!value || !openingModes.some((mode) => mode.id === value.mode) ||
      typeof value.step !== "number" || !Number.isInteger(value.step) ||
      value.step < 0 || value.step >= guideSteps.length || typeof value.collapsed !== "boolean") return null;
  return value as GuideProgress;
}

export function saveGuide(projectId: string, value: GuideProgress): void {
  writeStorage(guideKey(projectId), JSON.stringify(value));
}
