import { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useParams } from "react-router-dom";

import { AppShell } from "./AppShell";
import { useIsCompactViewport } from "./useViewport";
import { HomePage } from "../routes/HomePage";

const DraftLibraryPage = lazy(() =>
  import("../routes/DraftLibraryPage").then((module) => ({
    default: module.DraftLibraryPage
  }))
);
const LibraryPage = lazy(() =>
  import("../routes/LibraryPage").then((module) => ({
    default: module.LibraryPage
  }))
);
const NotFoundPage = lazy(() =>
  import("../routes/NotFoundPage").then((module) => ({
    default: module.NotFoundPage
  }))
);
const ReadOnlyPage = lazy(() =>
  import("../routes/ReadOnlyPage").then((module) => ({
    default: module.ReadOnlyPage
  }))
);
const SettingsPage = lazy(() =>
  import("../routes/SettingsPage").then((module) => ({
    default: module.SettingsPage
  }))
);
const WorkspacePage = lazy(() =>
  import("../routes/WorkspacePage").then((module) => ({
    default: module.WorkspacePage
  }))
);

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
    <Suspense
      fallback={
        <p className="route-loading" role="status">
          正在打开…
        </p>
      }
    >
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
    </Suspense>
  );
}
