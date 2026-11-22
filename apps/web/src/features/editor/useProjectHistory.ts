import { useCallback, useRef, useState } from "react";

import {
  advanceCreationStage,
  type PoemProject
} from "@zhuoju/poetry-core";

const MAX_HISTORY = 100;

function withCurrentTimestamp(project: PoemProject): PoemProject {
  return {
    ...project,
    updatedAt: new Date().toISOString()
  };
}

export interface ProjectHistoryController {
  project: PoemProject | null;
  canUndo: boolean;
  canRedo: boolean;
  reset: (project: PoemProject | null) => void;
  commit: (project: PoemProject) => void;
  undo: () => PoemProject | null;
  redo: () => PoemProject | null;
  restoreLatestSnapshot: () => PoemProject | null;
}

export function useProjectHistory(): ProjectHistoryController {
  const [project, setProjectState] = useState<PoemProject | null>(null);
  const projectRef = useRef<PoemProject | null>(null);
  const pastRef = useRef<PoemProject[]>([]);
  const futureRef = useRef<PoemProject[]>([]);

  const setProject = useCallback((next: PoemProject | null) => {
    projectRef.current = next;
    setProjectState(next);
  }, []);

  const reset = useCallback(
    (next: PoemProject | null) => {
      pastRef.current = [];
      futureRef.current = [];
      setProject(next);
    },
    [setProject]
  );

  const commit = useCallback(
    (next: PoemProject) => {
      const current = projectRef.current;
      if (!current) {
        setProject(next);
        return;
      }
      pastRef.current = [...pastRef.current, current].slice(-MAX_HISTORY);
      futureRef.current = [];
      setProject(next);
    },
    [setProject]
  );

  const undo = useCallback((): PoemProject | null => {
    const current = projectRef.current;
    const previous = pastRef.current.at(-1);
    if (!current || !previous) {
      return null;
    }
    pastRef.current = pastRef.current.slice(0, -1);
    futureRef.current = [current, ...futureRef.current].slice(0, MAX_HISTORY);
    const restored = advanceCreationStage(
      withCurrentTimestamp(previous),
      new Date().toISOString()
    );
    setProject(restored);
    return restored;
  }, [setProject]);

  const redo = useCallback((): PoemProject | null => {
    const current = projectRef.current;
    const next = futureRef.current[0];
    if (!current || !next) {
      return null;
    }
    pastRef.current = [...pastRef.current, current].slice(-MAX_HISTORY);
    futureRef.current = futureRef.current.slice(1);
    const restored = advanceCreationStage(
      withCurrentTimestamp(next),
      new Date().toISOString()
    );
    setProject(restored);
    return restored;
  }, [setProject]);

  const restoreLatestSnapshot = useCallback((): PoemProject | null => {
    const current = projectRef.current;
    const snapshot = current?.snapshots.at(-1);
    if (!current || !snapshot) {
      return null;
    }
    pastRef.current = [...pastRef.current, current].slice(-MAX_HISTORY);
    futureRef.current = [];
    const restored = advanceCreationStage(
      withCurrentTimestamp({
        ...snapshot.project,
        snapshots: current.snapshots
      }),
      new Date().toISOString()
    );
    setProject(restored);
    return restored;
  }, [setProject]);

  return {
    project,
    canUndo: pastRef.current.length > 0,
    canRedo: futureRef.current.length > 0,
    reset,
    commit,
    undo,
    redo,
    restoreLatestSnapshot
  };
}
