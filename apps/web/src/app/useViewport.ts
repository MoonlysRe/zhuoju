import { useEffect, useState } from "react";

export const EDITABLE_MIN_WIDTH = 960;
export const COMPACT_REDIRECT_DELAY_MS = 500;

export function isCompactViewportWidth(width: number): boolean {
  return width > 0 && width < EDITABLE_MIN_WIDTH;
}

function getSnapshot(): boolean {
  return isCompactViewportWidth(window.innerWidth);
}

export function useIsCompactViewport(): boolean {
  const [isCompact, setIsCompact] = useState(getSnapshot);

  useEffect(() => {
    let timer: number | undefined;
    const handleResize = () => {
      const next = getSnapshot();
      if (timer !== undefined) {
        window.clearTimeout(timer);
        timer = undefined;
      }
      if (next === isCompact) {
        return;
      }
      timer = window.setTimeout(
        () => setIsCompact(next),
        next ? COMPACT_REDIRECT_DELAY_MS : 0
      );
    };
    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("resize", handleResize);
      if (timer !== undefined) {
        window.clearTimeout(timer);
      }
    };
  }, [isCompact]);

  return isCompact;
}
