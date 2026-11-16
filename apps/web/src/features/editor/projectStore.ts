import { createStore, type StoreApi } from "zustand/vanilla";

import {
  PoemProjectSchema,
  type AiGenerationRecord,
  type Form,
  type FormConfig,
  type LockTarget,
  type PoemProject,
  type RhymeBook,
  type SnapshotReason
} from "@zhuoju/poetry-core";

import {
  EditorCommandError,
  adoptAiLine,
  changeForm,
  changeOrigin,
  changeRhyme,
  finalize,
  replaceLine,
  setLocks,
  type ChangeOriginInput,
  type EditorCommand
} from "./commands.js";
import { createProjectSnapshot } from "./snapshots.js";

export interface EditorStoreState {
  project: PoemProject;
  past: EditorCommand[];
  future: EditorCommand[];
  replaceLine: (lineId: string, text: string) => void;
  setLocks: (lineId: string, locks: LockTarget[]) => void;
  changeOrigin: (lineId: string, input: ChangeOriginInput) => void;
  adoptAiLine: (record: AiGenerationRecord) => void;
  changeForm: (form: Form | FormConfig) => void;
  changeRhyme: (rhymeBook: RhymeBook, rhymeGroup?: string) => void;
  finalize: () => void;
  snapshot: (reason: SnapshotReason) => void;
  undo: () => void;
  redo: () => void;
}

export interface EditorStoreOptions {
  now?: () => string;
  snapshotId?: () => string;
  maxHistory?: number;
}

function parseProject(project: PoemProject): PoemProject {
  const result = PoemProjectSchema.safeParse(project);
  if (!result.success) {
    throw new EditorCommandError(
      "INVALID_PROJECT_STATE",
      `The command produced an invalid project: ${result.error.issues[0]?.message ?? "unknown error"}`
    );
  }
  return result.data;
}

export function createEditorStore(
  initialProject: PoemProject,
  options: EditorStoreOptions = {}
): StoreApi<EditorStoreState> {
  const now = options.now ?? (() => new Date().toISOString());
  const snapshotId = options.snapshotId ?? (() => crypto.randomUUID());
  const maxHistory = options.maxHistory ?? 100;

  return createStore<EditorStoreState>((set, get) => {
    function commit(command: EditorCommand, reason?: SnapshotReason): void {
      const base = get().project;
      if (command.isNoop?.(base)) {
        return;
      }

      const withOptionalSnapshot = reason
        ? {
            ...base,
            snapshots: [
              ...base.snapshots,
              createProjectSnapshot(base, reason, {
                id: snapshotId(),
                now: now()
              })
            ]
          }
        : base;
      const timestamp = now();
      const next = parseProject({
        ...command.apply(withOptionalSnapshot),
        updatedAt: timestamp
      });

      set({
        project: next,
        past: [...get().past, command].slice(-maxHistory),
        future: []
      });
    }

    return {
      project: initialProject,
      past: [],
      future: [],
      replaceLine: (lineId, text) => {
        commit(replaceLine(get().project, lineId, text));
      },
      setLocks: (lineId, locks) => {
        commit(setLocks(get().project, lineId, locks));
      },
      changeOrigin: (lineId, input) => {
        commit(changeOrigin(get().project, lineId, input));
      },
      adoptAiLine: (record) => {
        commit(adoptAiLine(get().project, record), "ai_adoption");
      },
      changeForm: (form) => {
        commit(changeForm(get().project, form), "form_change");
      },
      changeRhyme: (rhymeBook, rhymeGroup) => {
        commit(
          rhymeGroup === undefined
            ? changeRhyme(get().project, rhymeBook)
            : changeRhyme(get().project, rhymeBook, rhymeGroup),
          "rhyme_change"
        );
      },
      finalize: () => {
        commit(finalize(get().project), "finalize");
      },
      snapshot: (reason) => {
        const project = get().project;
        const snapshot = createProjectSnapshot(project, reason, {
          id: snapshotId(),
          now: now()
        });
        set({
          project: parseProject({
            ...project,
            snapshots: [...project.snapshots, snapshot],
            updatedAt: now()
          }),
          future: []
        });
      },
      undo: () => {
        const past = get().past;
        const command = past.at(-1);
        if (!command) {
          return;
        }

        const current = get().project;
        const inverse = command.invert(current);
        const project = parseProject({
          ...inverse.apply(current),
          updatedAt: now()
        });

        set({
          project,
          past: past.slice(0, -1),
          future: [command, ...get().future].slice(0, maxHistory)
        });
      },
      redo: () => {
        const command = get().future[0];
        if (!command) {
          return;
        }

        const current = get().project;
        const project = parseProject({
          ...command.apply(current),
          updatedAt: now()
        });

        set({
          project,
          past: [...get().past, command].slice(-maxHistory),
          future: get().future.slice(1)
        });
      }
    };
  });
}
