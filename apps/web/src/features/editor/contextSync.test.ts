import { describe, expect, it } from "vitest";

import {
  advanceCreationStage,
  createBlankProject,
  type CreationContext
} from "@zhuoju/poetry-core";

import { answerQuestion } from "../brief/creationContext.js";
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
      basisContextRevision: 2,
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
      basisContextRevision: 2,
      syncedAt: LATER,
      kinds: ["critique"]
    });
  });

  it("marks global analysis as stale after a question answer changes", () => {
    const withQuestion: CreationContext = {
      ...context(),
      questions: [
        {
          id: "question-1",
          prompt: "诗要落在什么时间视角？",
          options: ["当下", "回望"],
          whyItMatters: "决定整首诗的立意。",
          status: "pending",
          origin: "ai",
          basisRevision: 2
        }
      ]
    };
    const synced = markGlobalAnalysisSynced(
      withQuestion,
      "critique",
      NOW
    );
    expect(getGlobalAnalysisState(synced)).toBe("current");

    const changed = answerQuestion(
      synced,
      "question-1",
      "回望",
      LATER
    );

    expect(changed.revision).toBe(synced.revision + 1);
    expect(getGlobalAnalysisState(changed)).toBe("stale");
  });

  it("treats legacy analysis without a context revision as stale", () => {
    const legacy: CreationContext = {
      ...context(),
      globalAnalysis: {
        basisBodyRevision: 0,
        syncedAt: NOW,
        kinds: ["critique"]
      }
    };

    expect(getGlobalAnalysisState(legacy)).toBe("stale");
  });
});
