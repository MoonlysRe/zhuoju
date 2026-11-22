import { describe, expect, it, vi } from "vitest";

import { createSeedContext } from "./creationContext.js";
import {
  CREATION_SESSION_STORAGE_KEY,
  clearCreationSession,
  readCreationSession,
  writeCreationSession,
  type CreationSessionV1
} from "./creationSession.js";

const NOW = "2026-11-22T02:00:00.000Z";

function session(): CreationSessionV1 {
  return {
    schemaVersion: 1,
    savedAt: NOW,
    rawInput: "深秋傍晚，在旧渡口等一艘没有回音的船。",
    brief: {
      rawInputs: ["深秋傍晚，在旧渡口等一艘没有回音的船。"],
      theme: "旧渡口等归",
      scene: "深秋傍晚的渡口",
      emotion: "克制的等待",
      audience: "久别未归的人",
      season: "秋",
      mustInclude: ["渡口"],
      forbidden: ["直白说孤独"],
      notes: "结尾落在水声上。"
    },
    creationContext: createSeedContext("旧渡口", NOW),
    form: "qijue",
    skillLevel: "intermediate",
    suggestion: {
      form: "qijue",
      reason: "七绝适合短篇转折。"
    },
    importPlan: {
      title: "旧渡口",
      lines: ["深秋渡口客舟迟"],
      ignoredText: ["写一首七绝"],
      suggestedForm: "qijue",
      warnings: []
    },
    includeDraftLines: true,
    exactImportSources: {
      "深秋渡口客舟迟": {
        id: "source-1",
        lineText: "深秋渡口客舟迟",
        title: "旧题",
        author: "某作者",
        dynasty: "唐",
        sourceName: "本地诗词语料"
      }
    },
    aiState: "settled",
    aiNotice: "已保留你的选择，并补充 AI 理解、问题和方向。"
  };
}

describe("creation session storage", () => {
  it("round-trips a complete brief confirmation session", () => {
    const storage = {
      getItem: vi.fn(() => null),
      setItem: vi.fn(),
      removeItem: vi.fn()
    };
    const value = session();

    writeCreationSession(value, storage);
    storage.getItem.mockReturnValue(
      storage.setItem.mock.calls.at(-1)?.[1] ?? null
    );

    expect(storage.setItem).toHaveBeenCalledWith(
      CREATION_SESSION_STORAGE_KEY,
      JSON.stringify(value)
    );
    expect(readCreationSession(storage)).toEqual(value);
  });

  it("drops malformed JSON and schema-incompatible data", () => {
    const storage = {
      getItem: vi.fn(() => "{not-json"),
      setItem: vi.fn(),
      removeItem: vi.fn()
    };

    expect(readCreationSession(storage)).toBeNull();
    expect(storage.removeItem).toHaveBeenCalledWith(
      CREATION_SESSION_STORAGE_KEY
    );

    storage.getItem.mockReturnValue(
      JSON.stringify({ ...session(), schemaVersion: 2 })
    );

    expect(readCreationSession(storage)).toBeNull();
    expect(storage.removeItem).toHaveBeenCalledTimes(2);
  });

  it("degrades when browser storage is blocked", () => {
    const storage = {
      getItem: vi.fn(() => {
        throw new DOMException("blocked", "SecurityError");
      }),
      setItem: vi.fn(() => {
        throw new DOMException("blocked", "SecurityError");
      }),
      removeItem: vi.fn(() => {
        throw new DOMException("blocked", "SecurityError");
      })
    };

    expect(readCreationSession(storage)).toBeNull();
    expect(() => writeCreationSession(session(), storage)).not.toThrow();
    expect(() => clearCreationSession(storage)).not.toThrow();
  });
});
