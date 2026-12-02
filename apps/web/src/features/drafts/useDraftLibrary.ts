import { useCallback, useEffect, useState } from "react";

import { useProjectRepository } from "../../lib/db/ProjectRepositoryContext.js";
import type {
  DeletedProjectSummary,
  ProjectSummary
} from "../../lib/db/projectRepository.js";

export function useDraftLibrary() {
  const repository = useProjectRepository();
  const [drafts, setDrafts] = useState<ProjectSummary[]>([]);
  const [trashedDrafts, setTrashedDrafts] = useState<DeletedProjectSummary[]>(
    []
  );
  const [state, setState] = useState<"loading" | "ready" | "error">(
    "loading"
  );
  const [message, setMessage] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [titleDraft, setTitleDraft] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setState("loading");
      const [active, deleted] = await Promise.all([
        repository.listProjects(),
        repository.listDeletedProjects()
      ]);
      setDrafts(active);
      setTrashedDrafts(deleted);
      setState("ready");
    } catch {
      setState("error");
    }
  }, [repository]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  function beginRename(draft: ProjectSummary): void {
    setEditingId(draft.id);
    setTitleDraft(draft.title);
    setMessage(null);
  }

  function cancelRename(): void {
    setEditingId(null);
    setTitleDraft("");
  }

  async function saveTitle(draft: ProjectSummary): Promise<void> {
    const title = titleDraft.trim();
    if (!title) {
      setMessage("标题不能为空。");
      return;
    }

    setBusyId(draft.id);
    try {
      const project = await repository.getProject(draft.id);
      if (!project) {
        setMessage("这份草稿已不存在，请刷新列表。");
        return;
      }
      await repository.saveProject({
        ...project,
        title,
        updatedAt: new Date().toISOString()
      }, project);
      setMessage(`已将标题改为“${title}”。`);
      cancelRename();
      await refresh();
    } catch {
      setMessage("标题保存失败，原草稿没有被删除。");
    } finally {
      setBusyId(null);
    }
  }

  async function deleteDraft(target: ProjectSummary): Promise<void> {
    setBusyId(target.id);
    try {
      await repository.deleteProject(target.id);
      setMessage(`已将“${target.title}”移入回收站，可随时恢复。`);
      await refresh();
    } catch {
      setMessage("移入回收站失败，草稿仍然保留。");
      throw new Error("delete failed");
    } finally {
      setBusyId(null);
    }
  }

  async function restoreDraft(target: DeletedProjectSummary): Promise<void> {
    setBusyId(target.id);
    try {
      await repository.restoreProject(target.id);
      setMessage(`已恢复“${target.title}”。`);
      await refresh();
    } catch {
      setMessage("恢复失败，回收站记录仍然保留。");
    } finally {
      setBusyId(null);
    }
  }

  async function purgeDraft(target: DeletedProjectSummary): Promise<boolean> {
    setBusyId(target.id);
    try {
      await repository.purgeProject(target.id);
      setMessage(`已永久删除“${target.title}”。`);
      await refresh();
      return true;
    } catch {
      setMessage("永久删除失败，回收站记录仍然保留。");
      return false;
    } finally {
      setBusyId(null);
    }
  }

  return {
    drafts,
    trashedDrafts,
    state,
    message,
    editingId,
    titleDraft,
    busyId,
    setTitleDraft,
    refresh,
    beginRename,
    cancelRename,
    saveTitle,
    deleteDraft,
    restoreDraft,
    purgeDraft
  };
}
