import type { ReactNode } from "react";

interface WorkspaceLayoutProps {
  children: ReactNode;
  contextPanel?: ReactNode;
}

export function WorkspaceLayout({
  children,
  contextPanel
}: WorkspaceLayoutProps) {
  return (
    <div className="workspace-split-layout">
      {contextPanel ? (
        <div
          className="workspace-context-slot"
          data-testid="workspace-context-slot"
        >
          {contextPanel}
        </div>
      ) : null}
      <div
        className="workspace-layout workspace-layout-two workspace-editor-slot"
        data-testid="workspace-editor-slot"
      >
        {children}
      </div>
    </div>
  );
}
