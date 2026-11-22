const actionableMessages: Record<string, string> = {
  "Draft variant has an invalid form layout.":
    "AI 生成的三份初稿没有满足当前诗体的句数和字数。请重试；连续失败时请检查创作简报是否过于复杂。",
  "Draft variant is missing a required word.":
    "AI 生成的三份初稿没有完整包含必含词。请检查简报中的必含词是否写成了具体字词，然后重试。",
  "Draft variant includes a forbidden word.":
    "AI 生成的三份初稿出现了禁用词。请调整简报中的限制后重试。",
  "Draft variant modifies locked content.":
    "AI 生成的三份初稿改动了已锁定内容，本次结果未被采用。请重试。",
  "Draft model output was invalid.":
    "AI 返回的初稿结构不完整，本次结果未被采用。请重试。",
  "Candidate model output was invalid.":
    "AI 返回的局部候选结构不完整，本次结果未被采用。请重试。",
  "Critique model output was invalid.":
    "AI 返回的整体鉴赏结构不完整，本次结果未被采用。请重试。",
  "Brief model output was invalid.":
    "AI 返回的创作简报结构不完整，请重试。"
};

export function humanizeAiErrorMessage(message: string): string {
  return actionableMessages[message.trim()] ?? message;
}
