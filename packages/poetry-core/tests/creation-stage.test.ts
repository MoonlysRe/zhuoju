import { describe, expect, it } from "vitest";

import { createBlankProject } from "../src/forms.js";
import {
  advanceCreationStage,
  creationBodyFingerprint
} from "../src/creationStage.js";
import type { CreationContext } from "../src/types.js";

function context(): CreationContext {
  return {
    schemaVersion: 1,
    stage: "seed",
    seed: "孤灯",
    questions: [],
    directions: [],
    skeleton: [],
    references: [],
    revision: 1,
    updatedAt: "2026-11-21T15:00:00.000Z"
  };
}

describe("advanceCreationStage", () => {
  it("moves from seed to partial when the user starts writing", () => {
    const project = createBlankProject({
      id: "project-1",
      form: "wujue",
      now: "2026-11-21T15:00:00.000Z"
    });
    project.creationContext = context();
    project.lines[0]!.text = "高飞";

    const updated = advanceCreationStage(
      project,
      "2026-11-21T15:01:00.000Z"
    );

    expect(updated.creationContext?.stage).toBe("partial");
    expect(updated.creationContext?.revision).toBe(2);
  });

  it("moves to full when every required character position is filled", () => {
    const project = createBlankProject({
      id: "project-2",
      form: "wujue",
      now: "2026-11-21T15:00:00.000Z"
    });
    project.creationContext = context();
    project.lines = project.lines.map((line, index) => ({
      ...line,
      text: ["高飞云外鹤", "远望海中山", "风静松声细", "月明溪影闲"][index]!
    }));

    const updated = advanceCreationStage(
      project,
      "2026-11-21T15:02:00.000Z"
    );

    expect(updated.creationContext?.stage).toBe("full");
    expect(updated.creationContext?.revision).toBe(2);
  });

  it("does not create a new revision when the stage is unchanged", () => {
    const project = createBlankProject({
      id: "project-3",
      form: "wujue",
      now: "2026-11-21T15:00:00.000Z"
    });
    project.creationContext = {
      ...context(),
      stage: "partial",
      revision: 4
    };
    project.lines[0]!.text = "高飞";
    project.creationContext = {
      ...project.creationContext,
      bodyRevision: 1,
      bodyFingerprint: creationBodyFingerprint(project)
    };

    const updated = advanceCreationStage(
      project,
      "2026-11-21T15:03:00.000Z"
    );

    expect(updated).toBe(project);
    expect(updated.creationContext?.revision).toBe(4);
  });
});
