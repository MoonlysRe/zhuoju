import { describe, expect, it, vi } from "vitest";

import {
  readJsonStorage,
  readStorage,
  removeStorage,
  writeStorage
} from "./browserStorage.js";

describe("browser storage helpers", () => {
  it("reads, writes, parses, and removes values", () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: vi.fn((key: string) => values.get(key) ?? null),
      setItem: vi.fn((key: string, value: string) => {
        values.set(key, value);
      }),
      removeItem: vi.fn((key: string) => {
        values.delete(key);
      })
    };

    expect(writeStorage("sample", JSON.stringify({ ok: true }), storage)).toBe(
      true
    );
    expect(readStorage("sample", storage)).toBe('{"ok":true}');
    expect(readJsonStorage("sample", storage)).toEqual({ ok: true });
    expect(removeStorage("sample", storage)).toBe(true);
    expect(readStorage("sample", storage)).toBeNull();
  });

  it("degrades safely when storage access is blocked", () => {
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

    expect(readStorage("sample", storage)).toBeNull();
    expect(readJsonStorage("sample", storage)).toBeNull();
    expect(writeStorage("sample", "value", storage)).toBe(false);
    expect(removeStorage("sample", storage)).toBe(false);
  });
});
