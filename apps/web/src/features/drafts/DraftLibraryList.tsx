import { Link } from "react-router-dom";

import type { ProjectSummary } from "../../lib/db/projectRepository.js";
import {
  formLabels,
  formatUpdatedAt,
  matchingDraftExcerpt
} from "./draftLibraryModel.js";

interface DraftLibraryListProps {
  drafts: ProjectSummary[];
  search: string;
  editingId: string | null;
  titleDraft: string;
  busyId: string | null;
  onTitleDraftChange: (value: string) => void;
  onBeginRename: (draft: ProjectSummary) => void;
  onCancelRename: () => void;
  onSaveTitle: (draft: ProjectSummary) => void;
  onRequestDelete: (
    draft: ProjectSummary,
    trigger: HTMLButtonElement
  ) => void;
}

export function DraftLibraryList({
  drafts,
  search,
  editingId,
  titleDraft,
  busyId,
  onTitleDraftChange,
  onBeginRename,
  onCancelRename,
  onSaveTitle,
  onRequestDelete
}: DraftLibraryListProps) {
  return (
    <ul className="draft-library-list">
      {drafts.map((draft) => {
        const excerpt = matchingDraftExcerpt(draft, search) ?? draft.excerpt;
        const actionLabel = `${draft.title}》：${excerpt}`;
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
              <p className="draft-library-excerpt">{excerpt}</p>

              {isEditing ? (
                <form
                  className="draft-rename-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    onSaveTitle(draft);
                  }}
                >
                  <label>
                    新标题
                    <input
                      autoFocus
                      disabled={isBusy}
                      onChange={(event) =>
                        onTitleDraftChange(event.target.value)
                      }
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
                      onClick={onCancelRename}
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
                    onClick={() => onBeginRename(draft)}
                    type="button"
                  >
                    重命名
                  </button>
                  <button
                    aria-label={`删除《${actionLabel}`}
                    className="danger-action button-reset"
                    disabled={isBusy}
                    onClick={(event) =>
                      onRequestDelete(draft, event.currentTarget)
                    }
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
  );
}
