const cacheName = "range-qr-v7";
const appShell = new URL("./", self.registration.scope);
const requiredFiles = [
  appShell.href,
  new URL("manifest.webmanifest", appShell).href,
  new URL("icon_simple.svg", appShell).href,
  new URL("brand-mark.svg", appShell).href,
  new URL("icons/icon-192.png", appShell).href,
  new URL("icons/icon-512.png", appShell).href,
  new URL("icons/icon-maskable-192.png", appShell).href,
  new URL("icons/icon-maskable-512.png", appShell).href,
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(requiredFiles);

    const page = await cache.match(appShell.href);
    const html = await page.text();
    const assetUrls = [...html.matchAll(/(?:src|href)=["']([^"']+\.(?:js|css))(?:\?[^"']*)?["']/g)]
      .map((match) => new URL(match[1], appShell).href)
      .filter((url) => new URL(url).origin === self.location.origin && !url.includes("/@vite/client") && !url.includes("/src/"));

    await Promise.all(assetUrls.map(async (url) => {
      const response = await fetch(url, { cache: "no-cache" });
      if (response.ok) await cache.put(url, response);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith("range-qr-") && key !== cacheName).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.pathname.includes("/@vite/") ||
    url.pathname.includes("/@fs/") ||
    url.pathname.includes("/src/") ||
    url.pathname.includes("/node_modules/")
  ) {
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    if (request.mode === "navigate") {
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(appShell.href, response.clone());
        return response;
      } catch {
        return (await cache.match(request)) || (await cache.match(appShell.href));
      }
    }

    if (request.destination === "script" || request.destination === "style") {
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone());
        return response;
      } catch (error) {
        const cached = await cache.match(request);
        if (cached) return cached;
        throw error;
      }
    }

    const cached = await cache.match(request);
    if (cached) return cached;

    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  })());
});
