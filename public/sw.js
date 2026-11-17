// Service worker: installable app + cache-first for immutable static assets ONLY.
// Pages, RSC payloads, server actions and exports are never intercepted or cached
// (they are per-user and must always hit the network).
// Bump the version suffix (codestreak-static-v1 -> v2) whenever icons or the manifest change,
// otherwise returning visitors keep the cached old files.
const STATIC_CACHE = "codestreak-static-v1";
const CACHE_PREFIX = "codestreak-static-";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((n) => n.startsWith(CACHE_PREFIX) && n !== STATIC_CACHE)
          .map((n) => caches.delete(n)),
      );
      await self.clients.claim();
    })(),
  );
});

function isCacheable(request) {
  if (request.method !== "GET") return false;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return false;
  if (request.headers.has("RSC") || url.searchParams.has("_rsc")) return false;
  const p = url.pathname;
  return p.startsWith("/_next/static/") || p.startsWith("/icons/") || p === "/manifest.webmanifest";
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (!isCacheable(request)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(STATIC_CACHE);
      const hit = await cache.match(request);
      if (hit) return hit;
      const res = await fetch(request);
      if (res.status === 200 && res.type === "basic") {
        await cache.put(request, res.clone());
      }
      return res;
    })(),
  );
});
