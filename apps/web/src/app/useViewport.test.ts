import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  COMPACT_REDIRECT_DELAY_MS,
  useIsCompactViewport
} from "./useViewport.js";

const originalWidth = window.innerWidth;

function resizeTo(width: number): void {
  window.innerWidth = width;
  act(() => {
    window.dispatchEvent(new Event("resize"));
  });
}

describe("useIsCompactViewport", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.innerWidth = 1440;
  });

  afterEach(() => {
    vi.useRealTimers();
    window.innerWidth = originalWidth;
  });

  it("requires a sustained compact width before switching modes", () => {
    const { result } = renderHook(() => useIsCompactViewport());
    expect(result.current).toBe(false);

    resizeTo(800);
    expect(result.current).toBe(false);

    act(() => {
      vi.advanceTimersByTime(COMPACT_REDIRECT_DELAY_MS);
    });
    expect(result.current).toBe(true);
  });

  it("ignores a transient compact viewport", () => {
    const { result } = renderHook(() => useIsCompactViewport());

    resizeTo(800);
    resizeTo(1440);

    act(() => {
      vi.advanceTimersByTime(COMPACT_REDIRECT_DELAY_MS);
    });
    expect(result.current).toBe(false);
  });
});
