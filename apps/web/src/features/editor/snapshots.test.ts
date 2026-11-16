import { describe, expect, it } from "vitest";

import { createBlankProject } from "@zhuoju/poetry-core";

import { createProjectSnapshot } from "./snapshots.js";

describe("project snapshots", () => {
  it("computes a stable hash and does not recursively nest prior snapshots", () => {
    const project = createBlankProject({
      id: "project-1",
      form: "qijue",
      now: "2026-11-17T00:00:00Z"
    });

    const first = createProjectSnapshot(project, "finalize", {
      id: "snapshot-1",
      now: "2026-11-17T01:00:00Z"
    });
    const second = createProjectSnapshot(project, "finalize", {
      id: "snapshot-2",
      now: "2026-11-17T02:00:00Z"
    });

    expect(first.projectHash).toBe(second.projectHash);
    expect(first.project.snapshots).toEqual([]);
  });
});
