import { describe, expect, it } from "vitest";

import {
  PACK_PROTOCOL_VERSION,
  parsePackManifest,
  shardedFileEntries
} from "./packProtocol.js";

const hash = "a".repeat(64);

function shardedManifest() {
  return {
    schemaVersion: 2 as const,
    format: "sharded-v1" as const,
    version: "2026.12.1",
    capabilities: {
      poetry: true,
      allusions: true,
      fullOfflineDownload: true
    },
    catalogs: [
      {
        kind: "allusions" as const,
        path: "catalogs/allusions.json",
        size: 100,
        sha256: hash,
        recordCount: 1
      }
    ],
    shards: [
      {
        id: "allusions-core-1",
        kind: "allusions" as const,
        path: "allusions/core-1.json",
        size: 200,
        sha256: hash,
        contentHash: hash,
        coverage: ["core"]
      }
    ]
  };
}

describe("pack protocol", () => {
  it("parses a sharded manifest without requiring materials.json", () => {
    const manifest = parsePackManifest(shardedManifest());

    expect(manifest.format).toBe("sharded-v1");
    expect(manifest.version).toBe("2026.12.1");
    expect(manifest).not.toHaveProperty("files");
    expect(manifest.format === "sharded-v1" ? shardedFileEntries(manifest) : [])
      .toEqual([
        {
          path: "catalogs/allusions.json",
          size: 100,
          sha256: hash
        },
        {
          path: "allusions/core-1.json",
          size: 200,
          sha256: hash
        }
      ]);
  });

  it("rejects duplicate paths and unsafe shard paths", () => {
    expect(() =>
      parsePackManifest({
        ...shardedManifest(),
        shards: [
          {
            ...shardedManifest().shards[0],
            path: "../outside.json"
          }
        ]
      })
    ).toThrow(/path/);

    expect(() =>
      parsePackManifest({
        ...shardedManifest(),
        shards: [
          ...shardedManifest().shards,
          {
            ...shardedManifest().shards[0],
            id: "duplicate-path"
          }
        ]
      })
    ).toThrow(/duplicate/i);
  });

  it("keeps accepting a legacy manifest", () => {
    const manifest = parsePackManifest({
      version: "2026.11.21.2",
      files: [{ path: "materials.json", size: 10, sha256: hash }]
    });

    expect(manifest).toMatchObject({
      format: "legacy-single-file",
      version: "2026.11.21.2"
    });
  });

  it("rejects a sharded manifest with invalid catalog counts or hashes", () => {
    expect(() =>
      parsePackManifest({
        ...shardedManifest(),
        catalogs: [
          {
            ...shardedManifest().catalogs[0],
            recordCount: -1
          }
        ]
      })
    ).toThrow(/recordCount/);

    expect(() =>
      parsePackManifest({
        ...shardedManifest(),
        shards: [
          {
            ...shardedManifest().shards[0],
            contentHash: "not-a-hash"
          }
        ]
      })
    ).toThrow(/contentHash/);
  });

  it("exports the current sharded protocol version", () => {
    expect(PACK_PROTOCOL_VERSION).toBe(2);
  });
});
