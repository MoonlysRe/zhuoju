import { useEffect, useState } from "react";

interface ProjectTitleEditorProps {
  title: string;
  onSave: (title: string) => Promise<void>;
}

export function ProjectTitleEditor({
  title,
  onSave
}: ProjectTitleEditorProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(title);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!editing) {
      setDraft(title);
    }
  }, [editing, title]);

  async function save(): Promise<void> {
    const nextTitle = draft.trim();
    if (!nextTitle) {
      setError("标题不能为空。");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave(nextTitle);
      setEditing(false);
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : "标题保存失败。"
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="project-title-editor">
      {editing ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <label>
            草稿标题
            <input
              autoFocus
              disabled={saving}
              onChange={(event) => setDraft(event.target.value)}
              value={draft}
            />
          </label>
          <div className="composer-actions">
            <button
              className="primary-action button-reset"
              disabled={saving}
              type="submit"
            >
              {saving ? "正在保存…" : "保存标题"}
            </button>
            <button
              className="secondary-action button-reset"
              disabled={saving}
              onClick={() => {
                setDraft(title);
                setError(null);
                setEditing(false);
              }}
              type="button"
            >
              取消
            </button>
          </div>
        </form>
      ) : (
        <div className="project-title-display">
          <div>
            <p className="eyebrow">当前草稿</p>
            <h2>{title}</h2>
          </div>
          <button
            className="secondary-action button-reset"
            onClick={() => {
              setDraft(title);
              setError(null);
              setEditing(true);
            }}
            type="button"
          >
            重命名草稿
          </button>
        </div>
      )}
      {error ? <p className="form-error" role="alert">{error}</p> : null}
    </section>
  );
}
