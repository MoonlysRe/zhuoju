import type {
  AllusionCatalogPayload,
  AllusionCatalogRecord,
  AllusionDetail,
  AllusionShardPayload
} from "../../features/evidence/allusionTypes.js";
import type { PackFileStorage } from "./packFileStorage.js";
import { parsePackManifest } from "./packProtocol.js";
import { ShardedPackLoader } from "./shardedPackLoader.js";
import {
  STORAGE_KEYS,
  readStorage,
  writeStorage
} from "../storage/browserStorage.js";

interface LoadAllusionPackOptions {
  fetchImpl?: typeof fetch;
  storage: PackFileStorage;
  sha256?: (bytes: ArrayBuffer) => Promise<string>;
  manifestUrl?: string;
}

export interface LoadedAllusionPack {
  version: string;
  records: AllusionCatalogRecord[];
  loadDetails(id: string): Promise<AllusionDetail>;
}

async function loadPackManifest(
  fetchImpl: typeof fetch,
  manifestUrl: string
) {
  const url = new URL(
    manifestUrl,
    globalThis.location?.origin ?? "http://localhost"
  ).toString();
  try {
    const response = await fetchImpl(url, {
      headers: { Accept: "application/json" }
    });
    if (!response.ok) {
      throw new Error(`数据包清单不可用（${response.status}）。`);
    }
    const payload = (await response.json()) as unknown;
    const manifest = parsePackManifest(payload);
    if (manifest.format === "sharded-v1") {
      writeStorage(
        STORAGE_KEYS.allusionPackManifest,
        JSON.stringify(payload)
      );
    }
    return manifest;
  } catch (error) {
    const cached = readStorage(STORAGE_KEYS.allusionPackManifest);
    if (!cached) {
      throw error;
    }
    try {
      return parsePackManifest(JSON.parse(cached) as unknown);
    } catch {
      throw error;
    }
  }
}

export async function loadBundledAllusions(
  options: LoadAllusionPackOptions
): Promise<LoadedAllusionPack> {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const manifestUrl = options.manifestUrl ?? "/data-packs/latest.json";
  const manifest = await loadPackManifest(fetchImpl, manifestUrl);
  if (manifest.format !== "sharded-v1") {
    return {
      version: manifest.version,
      records: [],
      async loadDetails() {
        throw new Error("未找到可用典故详情：当前数据包为旧格式。");
      }
    };
  }

  const loader = new ShardedPackLoader({
    manifestUrl,
    storage: options.storage,
    fetchImpl,
    initialManifest: manifest,
    ...(options.sha256 ? { sha256: options.sha256 } : {})
  });
  const catalog = await loader.loadCatalog<AllusionCatalogPayload>("allusions");
  const records = catalog.records;
  const byId = new Map(records.map((record) => [record.id, record]));
  const shardCache = new Map<string, Promise<AllusionShardPayload>>();

  return {
    version: manifest.version,
    records,
    async loadDetails(id) {
      const record = byId.get(id);
      if (!record?.shardId) {
        throw new Error(`未找到典故 ${id} 的详情分片。`);
      }
      let shard = shardCache.get(record.shardId);
      if (!shard) {
        shard = loader.loadJsonShard<AllusionShardPayload>(record.shardId);
        shardCache.set(record.shardId, shard);
      }
      const detail = (await shard).records.find((item) => item.id === id);
      if (!detail) {
        throw new Error(`未找到典故 ${id} 的详情。`);
      }
      return detail;
    }
  };
}
