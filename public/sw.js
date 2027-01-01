// Bibliosaurus Service Worker
// Caches the static app shell and icons while keeping auth, server functions,
// Supabase APIs, and live book discovery strictly network-only so account
// switching and private reading data never serve stale cached responses.

const STATIC_CACHE = "bibliosaurus-static-v3";
const PAGES_CACHE = "bibliosaurus-pages-v3";
const CACHE_ALLOWLIST = [STATIC_CACHE, PAGES_CACHE];

const PRECACHE_URLS = [
  "/offline.html",
  "/manifest.webmanifest",
  "/pwa-192x192.png",
  "/pwa-512x512.png",
  "/pwa-maskable-512x512.png",
  "/apple-touch-icon.png",
  "/favicon.ico",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_URLS.map((url) =>
            cache.add(new Request(url, { cache: "reload" })).catch(() => undefined),
          ),
        ),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("bibliosaurus-") && !CACHE_ALLOWLIST.includes(key))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || typeof data !== "object") return;
  if (data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
  if (data.type === "CLEAR_PAGE_CACHE") {
    event.waitUntil(caches.delete(PAGES_CACHE));
  }
});

function shouldBypassCache(request, url) {
  if (request.method !== "GET") return true;
  if (url.protocol !== "http:" && url.protocol !== "https:") return true;
  if (request.headers.has("authorization")) return true;

  // Never intercept Vite dev-server modules or source transforms.
  if (
    url.pathname.startsWith("/node_modules/") ||
    url.pathname.startsWith("/@vite/") ||
    url.pathname.startsWith("/@react-refresh") ||
    url.pathname.startsWith("/@fs/") ||
    url.pathname.startsWith("/@id/") ||
    url.pathname.startsWith("/src/")
  ) {
    return true;
  }

  // Never cache API routes, TanStack Start server functions, or auth/database traffic.
  if (url.pathname.startsWith("/api/")) return true;
  if (url.pathname.startsWith("/_server")) return true;
  if (url.hostname.includes("supabase.co") || url.hostname.includes("supabase.in")) return true;

  // Live book discovery and text fetches are handled by app IndexedDB storage (offline-books.ts).
  if (url.hostname.includes("gutendex.com") || url.hostname.includes("gutenberg.org")) return true;

  return false;
}

function isStaticAsset(url) {
  if (url.origin === self.location.origin) {
    if (PRECACHE_URLS.includes(url.pathname)) return true;
    if (url.pathname.startsWith("/assets/")) return true;
    return /\.(?:js|mjs|css|woff2?|ttf|otf|png|jpe?g|webp|svg|ico|json|webmanifest)$/i.test(
      url.pathname,
    );
  }
  // Cache immutable Google Font files and stylesheets.
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    return true;
  }
  return false;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (shouldBypassCache(request, url)) {
    return;
  }

  // Navigation requests: network-first with cached route or offline.html fallback.
  if (request.mode === "navigate" && url.origin === self.location.origin) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (
            response &&
            response.ok &&
            !response.redirected &&
            response.type === "basic" &&
            !response.headers.get("cache-control")?.includes("no-store")
          ) {
            const copy = response.clone();
            caches
              .open(PAGES_CACHE)
              .then((cache) => cache.put(request, copy))
              .catch(() => undefined);
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          const offlineFallback = await caches.match("/offline.html");
          if (offlineFallback) return offlineFallback;
          return new Response("Offline", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" },
          });
        }),
    );
    return;
  }

  // Static assets & fonts: cache-first, populate cache on successful network fetch.
  if (isStaticAsset(url)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request)
          .then((response) => {
            if (
              response &&
              response.ok &&
              (response.type === "basic" || response.type === "cors")
            ) {
              const copy = response.clone();
              caches
                .open(STATIC_CACHE)
                .then((cache) => cache.put(request, copy))
                .catch(() => undefined);
            }
            return response;
          })
          .catch(() => cached || Response.error());
      }),
    );
  }
});
