import { useCallback, useEffect, useRef, useState } from "react";

import {
  advanceCreationStage,
  type PoemProject
} from "@zhuoju/poetry-core";

import { LAST_PROJECT_ID_KEY } from "../features/evidence/libraryReference.js";
import type { SaveState } from "../features/editor/WorkspaceStatusBar.js";
import { useProjectHistory } from "../features/editor/useProjectHistory.js";
import type { ProjectRepositoryPort } from "../lib/db/ProjectRepositoryContext.js";
import { ProjectRepositoryError } from "../lib/db/errors.js";
import { writeStorage } from "../lib/storage/browserStorage.js";

export function useWorkspaceProject(
  id: string,
  repository: ProjectRepositoryPort
) {
  const {
    project,
    canUndo,
    canRedo,
    reset: resetProject,
    commit: commitProject,
    undo: undoProject,
    redo: redoProject,
    restoreLatestSnapshot
  } = useProjectHistory();
  const [loadState, setLoadState] = useState<
    "loading" | "ready" | "missing" | "error"
  >("loading");
  const [saveState, setSaveState] = useState<SaveState>({
    kind: "idle",
    text: "更改会自动保存在此浏览器"
  });
  const persisted = useRef<PoemProject | null>(null);
  const conflict = useRef(false);
  const saveSequence = useRef(0);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const latestProjectRef = useRef<PoemProject | null>(project);
  latestProjectRef.current = project;

  const queueProjectSave = useCallback(
    (nextProject: PoemProject, successMessage: string, adoption = false): Promise<void> => {
      const sequence = ++saveSequence.current;
      if (!conflict.current) {
        setSaveState({ kind: "saving", text: "保存最新修改…" });
      }
      const operation = saveQueue.current
        .catch(() => undefined)
        .then(async () => {
          if (conflict.current) {
            throw new ProjectRepositoryError("SAVE_CONFLICT", "此稿已在另一窗口更新或移入回收站。");
          }
          await repository.saveProject(nextProject, persisted.current);
          persisted.current = nextProject;
        });
      const observed = operation
        .then(() => {
          if (sequence === saveSequence.current) {
            setSaveState({ kind: "saved", text: successMessage, adoption });
          }
        })
        .catch((error: unknown) => {
          if (error instanceof ProjectRepositoryError && error.code === "SAVE_CONFLICT") {
            conflict.current = true;
            setSaveState({ kind: "conflict", text: error.message + " 本窗口的修改仍在页面中。" });
          } else if (sequence === saveSequence.current) {
            setSaveState({
              kind: "error",
              text: error instanceof Error ? error.message : "本地保存失败。"
            });
          }
          throw error;
        });
      saveQueue.current = observed.catch(() => undefined);
      return observed;
    },
    [repository]
  );

  const reportSaveError = useCallback((text: string): void => {
    if (!conflict.current) setSaveState({ kind: "error", text });
  }, []);

  const performUndo = useCallback(() => {
    const restored = undoProject();
    if (restored) {
      const updated = advanceCreationStage(
        restored,
        new Date().toISOString()
      );
      void queueProjectSave(updated, "已撤销上一次修改。").catch(() => undefined);
    }
  }, [queueProjectSave, undoProject]);

  const performRedo = useCallback(() => {
    const restored = redoProject();
    if (restored) {
      const updated = advanceCreationStage(
        restored,
        new Date().toISOString()
      );
      void queueProjectSave(updated, "已重做上一次修改。").catch(() => undefined);
    }
  }, [queueProjectSave, redoProject]);

  const restoreSnapshot = useCallback(() => {
    const restored = restoreLatestSnapshot();
    if (restored) {
      const updated = advanceCreationStage(
        restored,
        new Date().toISOString()
      );
      void queueProjectSave(updated, "已恢复最近快照。").catch(() => undefined);
    }
  }, [queueProjectSave, restoreLatestSnapshot]);

  useEffect(() => {
    let active = true;
    setLoadState("loading");
    resetProject(null);

    repository
      .getProject(id)
      .then((loaded) => {
        if (!active) {
          return;
        }
        persisted.current = loaded;
        const normalized = loaded
          ? advanceCreationStage(loaded, new Date().toISOString())
          : null;
        resetProject(normalized);
        setLoadState(normalized ? "ready" : "missing");
        if (normalized && normalized !== loaded) {
          void queueProjectSave(normalized, "草稿已保存。").catch(() => undefined);
        }
      })
      .catch(() => {
        if (active) {
          setLoadState("error");
        }
      });

    return () => {
      active = false;
    };
  }, [id, repository, resetProject, queueProjectSave]);

  useEffect(() => {
    if (project) {
      writeStorage(LAST_PROJECT_ID_KEY, project.id);
    }
  }, [project]);

  return {
    project,
    latestProjectRef,
    canUndo,
    canRedo,
    loadState,
    saveState,
    commitProject,
    queueProjectSave,
    reportSaveError,
    performUndo,
    performRedo,
    restoreSnapshot
  };
}
