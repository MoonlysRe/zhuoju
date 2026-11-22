const SHELL_CACHE = "zhuoju-shell-v3";
const SHELL_ASSETS = ["/", "/manifest.webmanifest", "/icon.svg"];

function uniqueShellAssets(values) {
  return [...new Set([...SHELL_ASSETS, ...values])];
}

async function discoverShellAssets() {
  try {
    const manifestResponse = await fetch("/sw-precache.json", {
      cache: "no-store"
    });
    if (manifestResponse.ok) {
      const values = await manifestResponse.json();
      if (
        Array.isArray(values) &&
        values.every((value) => typeof value === "string")
      ) {
        return uniqueShellAssets(values);
      }
    }
  } catch {
    // Fall through to the entry-document scan.
  }

  try {
    const response = await fetch("/", { cache: "no-store" });
    if (!response.ok) {
      return uniqueShellAssets([]);
    }
    const html = await response.text();
    const discovered = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
      .map((match) => match[1])
      .filter(
        (value) =>
          typeof value === "string" &&
          value.startsWith("/") &&
          !value.startsWith("//")
      );
    return uniqueShellAssets(discovered);
  } catch {
    return uniqueShellAssets([]);
  }
}

async function installShell() {
  const assets = await discoverShellAssets();
  const cache = await caches.open(SHELL_CACHE);
  await cache.addAll(
    assets.map((url) => new Request(url, { cache: "reload" }))
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    installShell().then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("zhuoju-shell-") && key !== SHELL_CACHE)
            .map((key) => caches.delete(key))
        )
      )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/data-packs/") ||
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/v1/")
  ) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(SHELL_CACHE).then((cache) => cache.put("/", copy));
          return response;
        })
        .catch(
          async () =>
            (await caches.match("/", { ignoreVary: true })) ?? Response.error()
        )
    );
    return;
  }

  event.respondWith(
    caches.match(request, { ignoreVary: true }).then(
      (cached) =>
        cached ??
        fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
    )
  );
});
