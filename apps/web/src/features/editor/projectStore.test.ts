import { describe, expect, it } from "vitest";

import { createBlankProject, type AiGenerationRecord } from "@zhuoju/poetry-core";

import { createEditorStore } from "./projectStore.js";

function createQijueProject() {
  return createBlankProject({
    id: "project-1",
    title: "测试诗稿",
    form: "qijue",
    now: "2026-11-17T00:00:00Z"
  });
}

describe("editor commands and history", () => {
  it("edits a line, then undoes and redoes without taking a snapshot", () => {
    const project = createQijueProject();
    const lineId = project.lines[0]!.id;
    const store = createEditorStore(project, {
      now: () => "2026-11-17T01:00:00Z"
    });

    store.getState().replaceLine(lineId, "秋色满江天欲暮");

    expect(store.getState().project.lines[0]?.text).toBe("秋色满江天欲暮");
    expect(store.getState().project.snapshots).toEqual([]);

    store.getState().undo();
    expect(store.getState().project.lines[0]?.text).toBe("");

    store.getState().redo();
    expect(store.getState().project.lines[0]?.text).toBe("秋色满江天欲暮");
  });

  it("keeps only the most recent 100 undo steps", () => {
    const project = createQijueProject();
    const lineId = project.lines[0]!.id;
    const store = createEditorStore(project, {
      now: () => "2026-11-17T01:00:00Z"
    });

    for (let index = 0; index < 105; index += 1) {
      store.getState().replaceLine(lineId, String.fromCodePoint(0x4e00 + index));
    }

    expect(store.getState().past).toHaveLength(100);
  });

  it("takes a form-change snapshot before changing structure", () => {
    const store = createEditorStore(createQijueProject());

    store.getState().changeForm("wujue");

    expect(store.getState().project.form?.type).toBe("wujue");
    expect(store.getState().project.snapshots.at(-1)).toMatchObject({
      reason: "form_change",
      project: {
        form: {
          type: "qijue"
        }
      }
    });
  });

  it("undoes and redoes a structural form change while retaining its snapshot", () => {
    const store = createEditorStore(createQijueProject());

    store.getState().changeForm("wujue");
    store.getState().undo();

    expect(store.getState().project.form?.type).toBe("qijue");
    expect(store.getState().project.snapshots).toHaveLength(1);

    store.getState().redo();

    expect(store.getState().project.form?.type).toBe("wujue");
    expect(store.getState().project.snapshots).toHaveLength(1);
  });

  it("takes a rhyme-change snapshot before changing the rhyme book", () => {
    const store = createEditorStore(createQijueProject());

    store.getState().changeRhyme("xinyun");

    expect(store.getState().project.form?.rhymeBook).toBe("xinyun");
    expect(store.getState().project.snapshots.at(-1)?.reason).toBe("rhyme_change");
  });

  it("takes an AI-adoption snapshot and records the adopted range", () => {
    const project = createQijueProject();
    const record: AiGenerationRecord = {
      id: "ai-1",
      provider: "fake",
      model: "fake-model",
      promptSnapshot: "请写一句秋景",
      generatedAt: "2026-11-17T00:30:00Z",
      adoptedText: "秋色满江天欲暮",
      adoptedLineId: project.lines[0]!.id,
      adoptedRange: {
        start: 0,
        end: 7,
        origin: "ai",
        aiRecordId: "ai-1"
      }
    };
    const store = createEditorStore(project);

    store.getState().adoptAiLine(record);

    expect(store.getState().project.snapshots.at(-1)?.reason).toBe("ai_adoption");
    expect(store.getState().project.adoptedAiRecords).toContainEqual(record);
    expect(store.getState().project.lines[0]?.spans).toContainEqual(record.adoptedRange);
  });

  it("undoes and redoes AI adoption without duplicating its record", () => {
    const project = createQijueProject();
    const record: AiGenerationRecord = {
      id: "ai-1",
      provider: "fake",
      model: "fake-model",
      promptSnapshot: "请写一句秋景",
      generatedAt: "2026-11-17T00:30:00Z",
      adoptedText: "秋色满江天欲暮",
      adoptedLineId: project.lines[0]!.id,
      adoptedRange: {
        start: 0,
        end: 7,
        origin: "ai",
        aiRecordId: "ai-1"
      }
    };
    const store = createEditorStore(project);

    store.getState().adoptAiLine(record);
    store.getState().undo();

    expect(store.getState().project.lines[0]?.text).toBe("");
    expect(store.getState().project.adoptedAiRecords).toEqual([]);

    store.getState().redo();

    expect(store.getState().project.lines[0]?.text).toBe(record.adoptedText);
    expect(store.getState().project.adoptedAiRecords).toEqual([record]);
  });

  it("takes a finalize snapshot before changing status", () => {
    const store = createEditorStore(createQijueProject());

    store.getState().finalize();

    expect(store.getState().project.status).toBe("final");
    expect(store.getState().project.snapshots.at(-1)?.reason).toBe("finalize");
  });
});
