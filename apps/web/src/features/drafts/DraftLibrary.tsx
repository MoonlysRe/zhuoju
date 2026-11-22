import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";

import type { Form } from "@zhuoju/poetry-core";

import { useProjectRepository } from "../../lib/db/ProjectRepositoryContext";
import type {
  DeletedProjectSummary,
  ProjectSummary
} from "../../lib/db/projectRepository";

const formLabels: Record<Form, string> = {
  wujue: "五言绝句",
  qijue: "七言绝句",
  wulv: "五言律诗",
  qilv: "七言律诗"
};

type DraftBodyFilter = "all" | "with_text" | "without_text";
type DraftSort = "updated_desc" | "title_asc";
type DraftFormFilter = "all" | "none" | Form;

function formatUpdatedAt(value: string): string {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

export function DraftLibrary() {
  const repository = useProjectRepository();
  const [drafts, setDrafts] = useState<ProjectSummary[]>([]);
  const [trashedDrafts, setTrashedDrafts] = useState<DeletedProjectSummary[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [message, setMessage] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [titleDraft, setTitleDraft] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [bodyFilter, setBodyFilter] = useState<DraftBodyFilter>("all");
  const [formFilter, setFormFilter] = useState<DraftFormFilter>("all");
  const [sort, setSort] = useState<DraftSort>("updated_desc");
  const [deleteTarget, setDeleteTarget] = useState<ProjectSummary | null>(null);
  const [purgeTarget, setPurgeTarget] =
    useState<DeletedProjectSummary | null>(null);
  const deleteTriggerRef = useRef<HTMLButtonElement | null>(null);
  const confirmDeleteRef = useRef<HTMLButtonElement | null>(null);
  const cancelDeleteRef = useRef<HTMLButtonElement | null>(null);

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

  const visibleDrafts = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("zh-CN");
    return drafts
      .filter(
        (draft) =>
          !query ||
          draft.title.toLocaleLowerCase("zh-CN").includes(query) ||
          draft.excerpt.toLocaleLowerCase("zh-CN").includes(query)
      )
      .filter((draft) =>
        formFilter === "all"
          ? true
          : formFilter === "none"
            ? draft.formType === null
            : draft.formType === formFilter
      )
      .filter((draft) =>
        bodyFilter === "all"
          ? true
          : bodyFilter === "with_text"
            ? draft.hasBody
            : !draft.hasBody
      )
      .sort((left, right) =>
        sort === "title_asc"
          ? left.title.localeCompare(right.title, "zh-CN")
          : right.updatedAt.localeCompare(left.updatedAt)
      );
  }, [bodyFilter, drafts, formFilter, search, sort]);

  function clearFilters(): void {
    setSearch("");
    setBodyFilter("all");
    setFormFilter("all");
  }

  const closeDeleteDialog = useCallback(() => {
    setDeleteTarget(null);
    queueMicrotask(() => deleteTriggerRef.current?.focus());
  }, []);

  const closePurgeDialog = useCallback(() => {
    setPurgeTarget(null);
  }, []);

  useEffect(() => {
    if (!deleteTarget && !purgeTarget) {
      return;
    }
    if (deleteTarget) {
      cancelDeleteRef.current?.focus();
    }
    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === "Escape") {
        event.preventDefault();
        if (deleteTarget) {
          closeDeleteDialog();
        } else {
          closePurgeDialog();
        }
        return;
      }
      if (event.key === "Tab" && deleteTarget) {
        event.preventDefault();
        if (document.activeElement === confirmDeleteRef.current) {
          cancelDeleteRef.current?.focus();
        } else {
          confirmDeleteRef.current?.focus();
        }
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [closeDeleteDialog, closePurgeDialog, deleteTarget, purgeTarget]);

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
      });
      setMessage(`已将标题改为“${title}”。`);
      cancelRename();
      await refresh();
    } catch {
      setMessage("标题保存失败，原草稿没有被删除。");
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDelete(): Promise<void> {
    if (!deleteTarget) {
      return;
    }

    const { id, title } = deleteTarget;
    setBusyId(id);
    try {
      await repository.deleteProject(id);
      setDeleteTarget(null);
      setMessage(`已将“${title}”移入回收站，可随时恢复。`);
      await refresh();
    } catch {
      setMessage("移入回收站失败，草稿仍然保留。");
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

  async function purgeDraft(): Promise<void> {
    if (!purgeTarget) {
      return;
    }
    const { id, title } = purgeTarget;
    setBusyId(id);
    try {
      await repository.purgeProject(id);
      setPurgeTarget(null);
      setMessage(`已永久删除“${title}”。`);
      await refresh();
    } catch {
      setMessage("永久删除失败，回收站记录仍然保留。");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="page-stack draft-library-page" aria-labelledby="draft-library-title">
      <div
        data-testid="draft-library-content"
        inert={deleteTarget || purgeTarget ? true : undefined}
      >
      <p className="eyebrow">本地优先</p>
      <h1 id="draft-library-title">草稿</h1>
      <p className="lead">
        所有草稿只保存在当前浏览器。打开、改名或删除前，可以先通过摘要辨认同名诗稿。
      </p>

      {state === "ready" && drafts.length > 0 ? (
        <>
          <fieldset className="draft-library-filters">
            <legend>查找草稿</legend>
            <label>
              搜索草稿
              <input
                onChange={(event) => setSearch(event.target.value)}
                placeholder="标题或正文摘要"
                value={search}
              />
            </label>
            <label>
              诗体
              <select
                onChange={(event) =>
                  setFormFilter(event.target.value as DraftFormFilter)
                }
                value={formFilter}
              >
                <option value="all">全部诗体</option>
                <option value="none">无诗体</option>
                <option value="wujue">五绝</option>
                <option value="qijue">七绝</option>
                <option value="wulv">五律</option>
                <option value="qilv">七律</option>
              </select>
            </label>
            <label>
              正文状态
              <select
                onChange={(event) =>
                  setBodyFilter(event.target.value as DraftBodyFilter)
                }
                value={bodyFilter}
              >
                <option value="all">全部</option>
                <option value="with_text">有正文</option>
                <option value="without_text">无正文</option>
              </select>
            </label>
            <label>
              排序
              <select
                onChange={(event) => setSort(event.target.value as DraftSort)}
                value={sort}
              >
                <option value="updated_desc">最近修改</option>
                <option value="title_asc">标题</option>
              </select>
            </label>
          </fieldset>
          <p className="draft-library-count" role="status">
            显示 {visibleDrafts.length} / {drafts.length} 份草稿
          </p>
        </>
      ) : null}

      {message ? <p role="status">{message}</p> : null}
      {state === "loading" ? <p role="status">正在读取本地草稿…</p> : null}
      {state === "error" ? (
        <div role="alert">
          <p>草稿列表读取失败，现有数据没有被删除。</p>
          <button className="secondary-action button-reset" onClick={() => void refresh()} type="button">
            重新读取
          </button>
        </div>
      ) : null}

      {state === "ready" && drafts.length === 0 ? (
        <section className="draft-library-empty" aria-labelledby="empty-drafts-title">
          <h2 id="empty-drafts-title">还没有本地草稿</h2>
          <p>可以从一个念头开始，也可以到备份页导入已有 JSON 草稿。</p>
          <div className="composer-actions">
            <Link className="primary-action button-reset" to="/">
              直接开始写
            </Link>
            <Link className="secondary-action button-reset" to="/settings">
              整理已有草稿
            </Link>
          </div>
        </section>
      ) : null}

      {state === "ready" && drafts.length > 0 && visibleDrafts.length === 0 ? (
        <section className="draft-library-empty" aria-labelledby="filtered-empty-title">
          <h2 id="filtered-empty-title">没有符合条件的草稿</h2>
          <p>当前筛选没有结果，已有草稿没有被删除。</p>
          <button
            className="secondary-action button-reset"
            onClick={clearFilters}
            type="button"
          >
            清除筛选
          </button>
        </section>
      ) : null}

      {state === "ready" && visibleDrafts.length > 0 ? (
        <ul className="draft-library-list">
          {visibleDrafts.map((draft) => {
            const actionLabel = `${draft.title}》：${draft.excerpt}`;
            const isEditing = editingId === draft.id;
            const isBusy = busyId === draft.id;
            return (
              <li key={draft.id}>
                <article className="draft-library-card">
                  <div className="draft-library-heading">
                    <div>
                      <h2>{draft.title}</h2>
                      <p>
                        {draft.formType ? formLabels[draft.formType] : "无诗体草稿"}
                        {" · "}
                        {draft.lineCount} 句
                      </p>
                    </div>
                    <time dateTime={draft.updatedAt}>
                      {formatUpdatedAt(draft.updatedAt)}
                    </time>
                  </div>
                  <p className="draft-library-excerpt">{draft.excerpt}</p>

                  {isEditing ? (
                    <form
                      className="draft-rename-form"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void saveTitle(draft);
                      }}
                    >
                      <label>
                        新标题
                        <input
                          autoFocus
                          disabled={isBusy}
                          onChange={(event) => setTitleDraft(event.target.value)}
                          value={titleDraft}
                        />
                      </label>
                      <div className="composer-actions">
                        <button
                          className="primary-action button-reset"
                          disabled={isBusy}
                          type="submit"
                        >
                          保存标题
                        </button>
                        <button
                          className="secondary-action button-reset"
                          disabled={isBusy}
                          onClick={cancelRename}
                          type="button"
                        >
                          取消
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="draft-library-actions">
                      <Link
                        aria-label={`继续写作《${actionLabel}`}
                        className="primary-action button-reset"
                        to={`/workspace/${draft.id}`}
                      >
                        继续写作
                      </Link>
                      <button
                        aria-label={`重命名《${actionLabel}`}
                        className="secondary-action button-reset"
                        disabled={isBusy}
                        onClick={() => beginRename(draft)}
                        type="button"
                      >
                        重命名
                      </button>
                      <button
                        aria-label={`删除《${actionLabel}`}
                        className="danger-action button-reset"
                        disabled={isBusy}
                        onClick={(event) => {
                          deleteTriggerRef.current = event.currentTarget;
                          setDeleteTarget(draft);
                        }}
                        type="button"
                      >
                        删除
                      </button>
                    </div>
                  )}
                </article>
              </li>
            );
          })}
        </ul>
      ) : null}

      {state === "ready" && trashedDrafts.length > 0 ? (
        <details className="draft-trash" data-testid="draft-trash">
          <summary>回收站（{trashedDrafts.length}）</summary>
          <p>移入回收站的草稿不会出现在主列表，可以恢复或永久删除。</p>
          <ul className="draft-library-list">
            {trashedDrafts.map((draft) => (
              <li key={draft.id}>
                <article className="draft-library-card">
                  <div className="draft-library-heading">
                    <div>
                      <h2>{draft.title}</h2>
                      <p>{draft.excerpt}</p>
                    </div>
                    <time dateTime={draft.deletedAt}>
                      删除于 {formatUpdatedAt(draft.deletedAt)}
                    </time>
                  </div>
                  <div className="draft-library-actions">
                    <button
                      className="primary-action button-reset"
                      disabled={busyId === draft.id}
                      onClick={() => void restoreDraft(draft)}
                      type="button"
                    >
                      恢复草稿
                    </button>
                    <button
                      className="danger-action button-reset"
                      disabled={busyId === draft.id}
                      onClick={() => setPurgeTarget(draft)}
                      type="button"
                    >
                      永久删除
                    </button>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      </div>

      {deleteTarget ? (
        <div className="dialog-backdrop">
          <section
            aria-labelledby="delete-draft-title"
            aria-modal="true"
            className="dialog-card"
            role="dialog"
          >
            <h2 id="delete-draft-title">删除“{deleteTarget.title}”？</h2>
            <p>草稿会移入本地回收站，之后可以恢复或再永久删除。</p>
            <div className="composer-actions">
              <button
                className="danger-action button-reset"
                disabled={busyId === deleteTarget.id}
                onClick={() => void confirmDelete()}
                ref={confirmDeleteRef}
                type="button"
              >
                确认删除
              </button>
              <button
                className="secondary-action button-reset"
                disabled={busyId === deleteTarget.id}
                onClick={closeDeleteDialog}
                ref={cancelDeleteRef}
                type="button"
              >
                取消
              </button>
            </div>
          </section>
        </div>
      ) : null}

      {purgeTarget ? (
        <div className="dialog-backdrop">
          <section
            aria-labelledby="purge-draft-title"
            aria-modal="true"
            className="dialog-card"
            role="dialog"
          >
            <h2 id="purge-draft-title">永久删除“{purgeTarget.title}”？</h2>
            <p>永久删除后，这份草稿和保存的快照都无法恢复。</p>
            <div className="composer-actions">
              <button
                autoFocus
                className="danger-action button-reset"
                disabled={busyId === purgeTarget.id}
                onClick={() => void purgeDraft()}
                type="button"
              >
                确认永久删除
              </button>
              <button
                className="secondary-action button-reset"
                disabled={busyId === purgeTarget.id}
                onClick={closePurgeDialog}
                type="button"
              >
                取消
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </section>
  );
}
