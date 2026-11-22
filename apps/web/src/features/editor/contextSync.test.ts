import { describe, expect, it } from "vitest";

import {
  advanceCreationStage,
  createBlankProject,
  type CreationContext
} from "@zhuoju/poetry-core";

import {
  getGlobalAnalysisState,
  markGlobalAnalysisSynced
} from "./contextSync.js";

const NOW = "2026-11-22T02:30:00.000Z";
const LATER = "2026-11-22T02:31:00.000Z";

function context(): CreationContext {
  return {
    schemaVersion: 1,
    stage: "skeleton",
    seed: "旧渡口",
    questions: [],
    directions: [
      {
        id: "direction-1",
        title: "等无回音",
        structure: "起于暮色，承于水声，转于空舟，合于未归",
        materialDirections: ["暮色", "水声"],
        risk: "避免直说怅惘",
        status: "selected",
        origin: "user",
        basisRevision: 1
      }
    ],
    skeleton: [],
    references: [],
    revision: 2,
    updatedAt: NOW
  };
}

describe("creation body and global analysis versions", () => {
  it("advances the body version once when the draft structure changes", () => {
    const project = createBlankProject({
      id: "context-sync-project",
      form: "qijue",
      creationContext: context(),
      now: NOW
    });
    project.lines[0] = {
      ...project.lines[0]!,
      text: "深秋渡口客舟迟"
    };

    const advanced = advanceCreationStage(project, LATER);
    expect(advanced.creationContext).toMatchObject({
      stage: "partial",
      bodyRevision: 1,
      revision: 3
    });
    expect(advanced.creationContext?.bodyFingerprint).toMatch(/^fnv1a64:/);
    expect(advanceCreationStage(advanced, LATER)).toBe(advanced);
  });

  it("marks global analysis as needing synchronization after body changes", () => {
    const project = createBlankProject({
      id: "context-sync-status",
      form: "qijue",
      creationContext: context(),
      now: NOW
    });
    const syncedContext = markGlobalAnalysisSynced(
      context(),
      "drafts",
      NOW
    );
    expect(getGlobalAnalysisState(syncedContext)).toBe("current");

    project.creationContext = syncedContext;
    project.lines[0] = {
      ...project.lines[0]!,
      text: "深秋渡口客舟迟"
    };
    const advanced = advanceCreationStage(project, LATER);

    expect(advanced.creationContext?.bodyRevision).toBe(1);
    expect(getGlobalAnalysisState(advanced.creationContext!)).toBe("stale");
  });

  it("combines analysis kinds for one body version and resets kinds on a new version", () => {
    const drafted = markGlobalAnalysisSynced(context(), "drafts", NOW);
    const critiqued = markGlobalAnalysisSynced(drafted, "critique", LATER);

    expect(critiqued.globalAnalysis).toEqual({
      basisBodyRevision: 0,
      syncedAt: LATER,
      kinds: ["drafts", "critique"]
    });

    const newerBody: CreationContext = {
      ...critiqued,
      bodyRevision: 1
    };
    const resynced = markGlobalAnalysisSynced(newerBody, "critique", LATER);
    expect(resynced.globalAnalysis).toEqual({
      basisBodyRevision: 1,
      syncedAt: LATER,
      kinds: ["critique"]
    });
  });
});
