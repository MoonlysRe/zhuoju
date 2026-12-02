import type { ReactNode, Ref } from "react";

interface WorkspaceLayoutProps {
  children: ReactNode;
  contextPanel?: ReactNode;
  contextRef?: Ref<HTMLElement>;
}

export function WorkspaceLayout({
  children,
  contextPanel,
  contextRef
}: WorkspaceLayoutProps) {
  return (
    <div className="workspace-split-layout">
      <div
        className="workspace-layout workspace-layout-two workspace-editor-slot"
        data-testid="workspace-editor-slot"
      >
        {children}
      </div>
      {contextPanel ? (
        <aside
          className="workspace-context-slot"
          data-testid="workspace-context-slot"
          id="workspace-side-panel"
          aria-label="写作辅助"
          ref={contextRef}
          tabIndex={-1}
        >
          {contextPanel}
        </aside>
      ) : null}
    </div>
  );
}
