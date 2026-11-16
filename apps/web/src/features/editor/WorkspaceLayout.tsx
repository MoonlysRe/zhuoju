import type { ReactNode } from "react";

interface WorkspaceLayoutProps {
  children: ReactNode;
}

export function WorkspaceLayout({ children }: WorkspaceLayoutProps) {
  return <div className="workspace-layout workspace-layout-three">{children}</div>;
}
