import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";

import { AppShell } from "./AppShell";
import { HomePage } from "../routes/HomePage";
import { StartPage } from "../routes/StartPage";

const HomeComposer = lazy(() =>
  import("../features/brief/HomeComposer").then((module) => ({
    default: module.HomeComposer
  }))
);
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
          <Route path="start" element={<StartPage />} />
          <Route path="compose" element={<HomeComposer />} />
          <Route path="drafts" element={<DraftLibraryPage />} />
          <Route path="workspace/:id" element={<WorkspacePage />} />
          <Route path="library" element={<LibraryPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="read-only/:id" element={<ReadOnlyPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
