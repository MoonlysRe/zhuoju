import { Navigate, Route, Routes, useParams } from "react-router-dom";

import { AppShell } from "./AppShell";
import { useIsCompactViewport } from "./useViewport";
import { DraftLibraryPage } from "../routes/DraftLibraryPage";
import { HomePage } from "../routes/HomePage";
import { LibraryPage } from "../routes/LibraryPage";
import { NotFoundPage } from "../routes/NotFoundPage";
import { ReadOnlyPage } from "../routes/ReadOnlyPage";
import { SettingsPage } from "../routes/SettingsPage";
import { WorkspacePage } from "../routes/WorkspacePage";

function WorkspaceRoute() {
  const { id = "" } = useParams();
  const isCompact = useIsCompactViewport();

  if (isCompact) {
    return <Navigate replace to={`/read-only/${encodeURIComponent(id)}`} />;
  }

  return <WorkspacePage />;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<HomePage />} />
        <Route path="drafts" element={<DraftLibraryPage />} />
        <Route path="workspace/:id" element={<WorkspaceRoute />} />
        <Route path="library" element={<LibraryPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="read-only/:id" element={<ReadOnlyPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
