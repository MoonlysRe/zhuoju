import type { SearchMaterial } from "../../workers/search.types.js";
import type { DataPackManifest } from "./dataPackService.js";
import {
  STORAGE_KEYS,
  readStorage
} from "../storage/browserStorage.js";

interface LoadMaterialPackOptions {
  fetchImpl?: typeof fetch;
  manifestUrl?: string;
  preferredVersion?: string | null | undefined;
}

export interface LoadedMaterialPack {
  version: string;
  materials: SearchMaterial[];
  availability: RuntimeAvailability;
  requestedVersion?: string | undefined;
  fallbackReason?: string | undefined;
}

export type RuntimeAvailability =
  | { kind: "bundled"; version: string; offlineReady: false }
  | { kind: "installed"; version: string; offlineReady: true }
  | { kind: "unavailable"; reason: string };

const ACTIVE_VERSION_KEY = STORAGE_KEYS.dataPackActiveVersion;

export async function resolveMaterialDataVersion(
  fetchImpl: typeof fetch = globalThis.fetch.bind(globalThis)
): Promise<string> {
  try {
    const activeVersion = readStorage(ACTIVE_VERSION_KEY);
    if (activeVersion) {
      return activeVersion;
    }
  } catch {
    // Fall through to the bundled manifest.
  }

  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return "none";
  }

  try {
    const response = await fetchImpl("/data-packs/latest.json", {
      headers: { Accept: "application/json" }
    });
    if (!response.ok) {
      return "none";
    }
    const manifest = (await response.json()) as DataPackManifest;
    return manifest.version.trim() || "none";
  } catch {
    return "none";
  }
}

function isSearchMaterial(value: unknown): value is SearchMaterial {
  if (!value || typeof value !== "object") {
    return false;
  }
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === "string" &&
    typeof item.lineText === "string" &&
    typeof item.title === "string" &&
    typeof item.author === "string" &&
    typeof item.dynasty === "string" &&
    (item.lineLength === 5 || item.lineLength === 7) &&
    typeof item.sourceName === "string" &&
    (item.sourceTier === "primary" ||
      item.sourceTier === "secondary" ||
      item.sourceTier === "web" ||
      item.sourceTier === "ai_association")
  );
}

function parseMaterialPayload(payload: unknown): SearchMaterial[] {
  if (!Array.isArray(payload)) {
    throw new Error("本地资料格式不正确。");
  }
  const materials = payload.filter(isSearchMaterial);
  if (materials.length === 0) {
    throw new Error("本地资料包中没有可检索材料。");
  }
  return materials;
}

async function loadCachedMaterials(
  version: string
): Promise<LoadedMaterialPack | null> {
  try {
    if (!version || typeof caches === "undefined") {
      return null;
    }
    const cached = await caches.match(
      `/data-packs/${version}/materials.json`
    );
    if (!cached?.ok) {
      return null;
    }
    return {
      version,
      materials: parseMaterialPayload(await cached.json()),
      availability: {
        kind: "installed",
        version,
        offlineReady: true
      }
    };
  } catch {
    return null;
  }
}

async function loadActivatedMaterials(): Promise<LoadedMaterialPack | null> {
  try {
    const version = readStorage(ACTIVE_VERSION_KEY);
    return version ? loadCachedMaterials(version) : null;
  } catch {
    return null;
  }
}

export async function loadBundledMaterials(
  options: LoadMaterialPackOptions = {}
): Promise<LoadedMaterialPack> {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const requestedVersion = options.preferredVersion?.trim() || null;
  const preferredVersion =
    requestedVersion && requestedVersion !== "none"
      ? requestedVersion
      : null;
  let fallbackReason: string | undefined;

  if (preferredVersion) {
    const cached = await loadCachedMaterials(preferredVersion);
    if (cached) {
      return {
        ...cached,
        requestedVersion: preferredVersion
      };
    }
    try {
      const response = await fetchImpl(
        `/data-packs/${encodeURIComponent(preferredVersion)}/materials.json`,
        { headers: { Accept: "application/json" } }
      );
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const payload = (await response.json()) as unknown;
      return {
        version: preferredVersion,
        materials: parseMaterialPayload(payload),
        availability: {
          kind: "bundled",
          version: preferredVersion,
          offlineReady: false
        },
        requestedVersion: preferredVersion
      };
    } catch {
      fallbackReason = `草稿记录的版本 ${preferredVersion} 当前不可用，已使用站点可用版本。`;
    }
  }

  const activated = await loadActivatedMaterials();
  if (activated) {
    return {
      ...activated,
      ...(preferredVersion ? { requestedVersion: preferredVersion } : {}),
      ...(fallbackReason ? { fallbackReason } : {})
    };
  }

  const manifestUrl = options.manifestUrl ?? "/data-packs/latest.json";
  const manifestResponse = await fetchImpl(manifestUrl, {
    headers: { Accept: "application/json" }
  });
  if (!manifestResponse.ok) {
    throw new Error(`本地资料清单不可用（${manifestResponse.status}）。`);
  }
  const manifest = (await manifestResponse.json()) as DataPackManifest;
  const materialFile = manifest.files.find(
    (file) => file.path === "materials.json"
  );
  if (!materialFile) {
    throw new Error("本地资料包缺少 materials.json。");
  }

  const response = await fetchImpl(
    `/data-packs/${manifest.version}/${materialFile.path}`,
    { headers: { Accept: "application/json" } }
  );
  if (!response.ok) {
    throw new Error(`本地资料读取失败（${response.status}）。`);
  }
  const payload = (await response.json()) as unknown;
  return {
    version: manifest.version,
    materials: parseMaterialPayload(payload),
    availability: {
      kind: "bundled",
      version: manifest.version,
      offlineReady: false
    },
    ...(preferredVersion ? { requestedVersion: preferredVersion } : {}),
    ...(fallbackReason ? { fallbackReason } : {})
  };
}
