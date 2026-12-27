const VERSION = "afterframe-shell-v2.1";
const SHELL_CACHE = `${VERSION}-shell`;
const RUNTIME_CACHE = `${VERSION}-runtime`;
const SHELL_URLS = [
  "/",
  "/favicon.svg",
  "/manifest.webmanifest",
  "/pwa-icon-192.png",
  "/pwa-icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    await Promise.allSettled(SHELL_URLS.map((url) => cache.add(url)));

    try {
      const manifestResponse = await fetch("/asset-manifest.json", { cache: "no-store" });
      if (manifestResponse.ok) {
        const manifest = await manifestResponse.json();
        const assets = new Set();
        Object.values(manifest).forEach((entry) => {
          if (entry.file) assets.add(`/${entry.file.replace(/^\//, "")}`);
          (entry.css || []).forEach((file) => assets.add(`/${file.replace(/^\//, "")}`));
          (entry.assets || []).forEach((file) => assets.add(`/${file.replace(/^\//, "")}`));
        });
        await Promise.allSettled([...assets].map(async (url) => {
          const response = await fetch(url);
          if (response.ok) await cache.put(url, response);
        }));
      }
    } catch {
      // The shell and runtime cache remain useful if the optional manifest is unavailable.
    }

    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith("afterframe-shell-") || name.startsWith("afterframe-runtime-"))
      .filter((name) => ![SHELL_CACHE, RUNTIME_CACHE].includes(name))
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || request.headers.has("range")) return;

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok) {
          const cache = await caches.open(SHELL_CACHE);
          cache.put("/", response.clone()).catch(() => {});
        }
        return response;
      } catch {
        return (await caches.match(request)) || (await caches.match("/")) || Response.error();
      }
    })());
    return;
  }

  if (request.destination === "script" || request.destination === "style" || request.destination === "font" || request.destination === "image" || url.pathname === "/manifest.webmanifest") {
    event.respondWith((async () => {
      const cached = await caches.match(request);
      if (cached) {
        fetch(request).then(async (response) => {
          if (response.ok) {
            const cache = await caches.open(RUNTIME_CACHE);
            await cache.put(request, response.clone());
          }
        }).catch(() => {});
        return cached;
      }

      try {
        const response = await fetch(request);
        if (response.ok) {
          const cache = await caches.open(RUNTIME_CACHE);
          await cache.put(request, response.clone());
        }
        return response;
      } catch {
        return (await caches.match(request)) || Response.error();
      }
    })());
  }
});
