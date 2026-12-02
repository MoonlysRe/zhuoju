export function ContextEvolutionLoadingStatus() {
  return (
    <p className="context-evolution-status" role="status" aria-live="polite">
      AI 正在结合最新理解更新创作上下文…
    </p>
  );
}

export function ContextEvolutionErrorStatus({ message }: { message: string }) {
  return (
    <p className="context-evolution-status is-error" role="alert">
      {message}
    </p>
  );
}
