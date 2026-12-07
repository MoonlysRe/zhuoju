export type SaveStateKind = "idle" | "saving" | "saved" | "error" | "conflict";

export interface SaveState {
  kind: SaveStateKind;
  adoption?: boolean;
  text: string;
}

interface WorkspaceStatusBarProps {
  canUndo: boolean;
  canRedo: boolean;
  hasSnapshot: boolean;
  compact?: boolean;
  saveState: SaveState;
  onUndo: () => void;
  onRedo: () => void;
  onRestoreSnapshot: () => void;
}

const stateLabels: Record<SaveStateKind, string> = {
  idle: "本地草稿",
  saving: "正在保存",
  saved: "已保存到本地",
  conflict: "草稿版本冲突",
  error: "保存失败"
};

export function WorkspaceStatusBar({
  canUndo,
  canRedo,
  hasSnapshot,
  compact = false,
  saveState,
  onUndo,
  onRedo,
  onRestoreSnapshot
}: WorkspaceStatusBarProps) {
  return (
    <div className="workspace-status-bar" aria-label="写作状态">
      <div className={`workspace-save-state state-${saveState.kind}`} role="status">
        <strong>{stateLabels[saveState.kind]}</strong>
        <span>{saveState.text}</span>
      </div>
      {(!compact || canUndo || canRedo || hasSnapshot) && <div className="workspace-history-actions">
        {(!compact || canUndo) && <button
          disabled={!canUndo}
          onClick={onUndo}
          title="撤销快捷键：Ctrl/Cmd+Z"
          type="button"
        >
          撤销
        </button>}
        {(!compact || canRedo) && <button
          disabled={!canRedo}
          onClick={onRedo}
          title="重做快捷键：Ctrl/Cmd+Shift+Z"
          type="button"
        >
          重做
        </button>}
        {(!compact || hasSnapshot) && <button
          disabled={!hasSnapshot}
          onClick={onRestoreSnapshot}
          type="button"
        >
          恢复最近快照
        </button>}
      </div>}
    </div>
  );
}
