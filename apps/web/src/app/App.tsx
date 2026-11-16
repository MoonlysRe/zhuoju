import { AppErrorBoundary } from "./AppErrorBoundary";
import { AppRoutes } from "./router";
import {
  ProjectRepositoryProvider,
  type ProjectRepositoryPort
} from "../lib/db/ProjectRepositoryContext";

interface AppProps {
  repository?: ProjectRepositoryPort;
}

export function App({ repository }: AppProps) {
  return (
    <ProjectRepositoryProvider repository={repository}>
      <AppErrorBoundary>
        <AppRoutes />
      </AppErrorBoundary>
    </ProjectRepositoryProvider>
  );
}
