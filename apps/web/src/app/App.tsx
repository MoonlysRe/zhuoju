import { AppErrorBoundary } from "./AppErrorBoundary";
import { AppRoutes } from "./router";

export function App() {
  return (
    <AppErrorBoundary>
      <AppRoutes />
    </AppErrorBoundary>
  );
}
