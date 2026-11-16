export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) {
    return;
  }

  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/sw.js").catch((error: unknown) => {
      const name = error instanceof Error ? error.name : "UnknownError";
      console.warn(`Service worker registration failed: ${name}`);
    });
  });
}
