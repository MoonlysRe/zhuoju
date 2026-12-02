import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";

import type {
  DeletedProjectSummary,
  ProjectSummary
} from "../../lib/db/projectRepository.js";
import { DraftLibraryFilters } from "./DraftLibraryFilters.js";
import { DraftLibraryList } from "./DraftLibraryList.js";
import { DraftTrash } from "./DraftTrash.js";
import {
  visibleDrafts,
  type DraftBodyFilter,
  type DraftFormFilter,
  type DraftSort
} from "./draftLibraryModel.js";
import { useDraftLibrary } from "./useDraftLibrary.js";

export function DraftLibrary() {
  const {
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
  } = useDraftLibrary();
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
  const filteredDrafts = useMemo(
    () => visibleDrafts(drafts, search, bodyFilter, formFilter, sort),
    [bodyFilter, drafts, formFilter, search, sort]
  );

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

  async function confirmDelete(): Promise<void> {
    if (!deleteTarget) {
      return;
    }
    try {
      await deleteDraft(deleteTarget);
      setDeleteTarget(null);
    } catch {
      // The target stays open so the user can retry or cancel.
    }
  }

  async function confirmPurge(): Promise<void> {
    if (!purgeTarget) {
      return;
    }
    if (await purgeDraft(purgeTarget)) {
      setPurgeTarget(null);
    }
  }

  return (
    <section className="page-stack draft-library-page" aria-labelledby="draft-library-title">
      <div
        data-testid="draft-library-content"
        inert={deleteTarget || purgeTarget ? true : undefined}
      >
        <header className="section-heading">
          <h1 id="draft-library-title">草稿</h1>
          <p className="lead">草稿保存在当前浏览器，可以按标题、诗句或原始题意查找。</p>
        </header>

        {state === "ready" && drafts.length > 0 ? (
          <DraftLibraryFilters
            bodyFilter={bodyFilter}
            formFilter={formFilter}
            onBodyFilterChange={setBodyFilter}
            onFormFilterChange={setFormFilter}
            onSearchChange={setSearch}
            onSortChange={setSort}
            search={search}
            sort={sort}
            totalCount={drafts.length}
            visibleCount={filteredDrafts.length}
          />
        ) : null}

        {message ? <p role="status">{message}</p> : null}
        {state === "loading" ? <p role="status">正在读取本地草稿…</p> : null}
        {state === "error" ? (
          <div role="alert">
            <p>草稿列表读取失败，现有数据没有被删除。</p>
            <button
              className="secondary-action button-reset"
              onClick={() => void refresh()}
              type="button"
            >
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

        {state === "ready" && drafts.length > 0 && filteredDrafts.length === 0 ? (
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

        {state === "ready" && filteredDrafts.length > 0 ? (
          <DraftLibraryList
            busyId={busyId}
            drafts={filteredDrafts}
            search={search}
            editingId={editingId}
            onBeginRename={beginRename}
            onCancelRename={cancelRename}
            onRequestDelete={(draft, trigger) => {
              deleteTriggerRef.current = trigger;
              setDeleteTarget(draft);
            }}
            onSaveTitle={(draft) => void saveTitle(draft)}
            onTitleDraftChange={setTitleDraft}
            titleDraft={titleDraft}
          />
        ) : null}

        {state === "ready" && trashedDrafts.length > 0 ? (
          <DraftTrash
            busyId={busyId}
            drafts={trashedDrafts}
            onPurge={setPurgeTarget}
            onRestore={(draft) => void restoreDraft(draft)}
          />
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
                onClick={() => void confirmPurge()}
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
