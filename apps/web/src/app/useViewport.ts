import { useSyncExternalStore } from "react";

export const EDITABLE_MIN_WIDTH = 960;

function subscribe(callback: () => void): () => void {
  window.addEventListener("resize", callback);
  return () => window.removeEventListener("resize", callback);
}

function getSnapshot(): boolean {
  return window.innerWidth < EDITABLE_MIN_WIDTH;
}

function getServerSnapshot(): boolean {
  return false;
}

export function useIsCompactViewport(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
