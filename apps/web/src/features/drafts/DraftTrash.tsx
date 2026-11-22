import type { DeletedProjectSummary } from "../../lib/db/projectRepository.js";
import { formatUpdatedAt } from "./draftLibraryModel.js";

interface DraftTrashProps {
  drafts: DeletedProjectSummary[];
  busyId: string | null;
  onRestore: (draft: DeletedProjectSummary) => void;
  onPurge: (draft: DeletedProjectSummary) => void;
}

export function DraftTrash({
  drafts,
  busyId,
  onRestore,
  onPurge
}: DraftTrashProps) {
  return (
    <details className="draft-trash" data-testid="draft-trash">
      <summary>回收站（{drafts.length}）</summary>
      <p>移入回收站的草稿不会出现在主列表，可以恢复或永久删除。</p>
      <ul className="draft-library-list">
        {drafts.map((draft) => (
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
                  onClick={() => onRestore(draft)}
                  type="button"
                >
                  恢复草稿
                </button>
                <button
                  className="danger-action button-reset"
                  disabled={busyId === draft.id}
                  onClick={() => onPurge(draft)}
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
  );
}
