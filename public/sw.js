/*
 * VYRA service worker: makes the app open offline.
 *
 * - Static build assets and icons: cache-first (they are content-hashed or immutable).
 * - Page navigations: network-first. Copies of public pages and of the user's library pages are
 *   kept so they open without a connection; anything else falls back to /offline.html.
 * - Private copies (library) live in their own cache, which the app clears on sign-out and on the
 *   sign-in page, so a shared computer never shows someone else's library.
 * - API calls, uploads, media and anything cross-origin are never touched.
 */

const VERSION = "v1";
const STATIC_CACHE = `vyra-static-${VERSION}`;
const PUBLIC_CACHE = `vyra-public-${VERSION}`;
const PRIVATE_CACHE = `vyra-private-${VERSION}`;
const OFFLINE_URL = "/offline.html";
const PRIVATE_PAGES = /^\/(?:(?:en|tr)\/)?dashboard\/library(?:\/[0-9a-f-]{36})?\/?$/;
const PUBLIC_PAGES = /^\/(?:(?:en|tr)\/?)?(?:$|features$|pricing$|about$|built$|community(?:\/prompts)?$)/;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll([OFFLINE_URL, "/icons/icon-192.png"]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("vyra-") && !k.endsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "clear-private") event.waitUntil(caches.delete(PRIVATE_CACHE));
});

async function cacheFirst(request) {
  const hit = await caches.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok) (await caches.open(STATIC_CACHE)).put(request, response.clone());
  return response;
}

async function networkFirstPage(request, url) {
  const target = PRIVATE_PAGES.test(url.pathname) ? PRIVATE_CACHE : PUBLIC_PAGES.test(url.pathname) ? PUBLIC_CACHE : null;
  try {
    const response = await fetch(request);
    // Keep a copy only of a real page (not a redirect to sign-in, not an error).
    if (target && response.ok && !response.redirected && response.type === "basic") {
      (await caches.open(target)).put(request, response.clone());
    }
    return response;
  } catch {
    const cached = target ? await (await caches.open(target)).match(request) : undefined;
    return cached ?? (await caches.match(OFFLINE_URL)) ?? Response.error();
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/media/")) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(cacheFirst(request));
    return;
  }
  if (request.mode === "navigate") {
    event.respondWith(networkFirstPage(request, url));
  }
  // Client-side navigations (RSC fetches) go straight to the network; offline they fail and the
  // router falls back to a full navigation, which the branch above answers.
});
