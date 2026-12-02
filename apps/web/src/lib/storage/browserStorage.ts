export interface BrowserStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const STORAGE_KEYS = {
  skillLevel: "zhuoju.skillLevel",
  homeTheme: "zhuoju.homeTheme",
  creationSession: "zhuoju.creationSession.v1",
  rejectedAiRoutes: "zhuoju.ai.rejectedRoutes",
  lastProjectId: "zhuoju.lastProjectId",
  dataPackActiveVersion: "zhuoju.dataPack.activeVersion",
  allusionPackManifest: "zhuoju.allusionPack.manifest"
} as const;

function browserStorage(): BrowserStorage | null {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

export function readStorage(
  key: string,
  storage: BrowserStorage | null = browserStorage()
): string | null {
  if (!storage) {
    return null;
  }
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

export function readJsonStorage(
  key: string,
  storage: BrowserStorage | null = browserStorage()
): unknown {
  const value = readStorage(key, storage);
  if (!value) {
    return null;
  }
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

export function writeStorage(
  key: string,
  value: string,
  storage: BrowserStorage | null = browserStorage()
): boolean {
  if (!storage) {
    return false;
  }
  try {
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function removeStorage(
  key: string,
  storage: BrowserStorage | null = browserStorage()
): boolean {
  if (!storage) {
    return false;
  }
  try {
    storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
