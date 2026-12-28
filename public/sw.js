// Sutradhar Service Worker (W5/UX8/P6): offline support for app shell + 3 book samples.
// Explicitly NEVER caches /api/ calls or non-GET requests for live sources.
// Navigation uses network-first with strict non-empty HTML checks and cached fallback
// so SW updates or skipWaiting races never return an empty response.
const CACHE_NAME = "sutradhar-v4";

const HTML_ROUTES = new Set(["/", "/c"]);

const PRECACHE_URLS = [
  "/",
  "/c",
  "/manifest.webmanifest",
  "/cache/samples.json",
  "/cache/page-talk.json",
  "/cache/audio/sample-premchand_simple_explainer_en-IN.mp3",
  "/cache/audio/sample-premchand_simple_explainer_hi-IN.mp3",
  "/cache/audio/sample-premchand_simple_explainer_te-IN.mp3",
  "/cache/audio/sample-panchatantra_storyteller_en-IN.mp3",
  "/cache/audio/sample-panchatantra_storyteller_hi-IN.mp3",
  "/cache/audio/sample-panchatantra_storyteller_te-IN.mp3",
  "/cache/audio/sample-tagore_expert_guide_en-IN.mp3",
  "/cache/audio/sample-tagore_expert_guide_hi-IN.mp3",
  "/cache/audio/sample-tagore_expert_guide_te-IN.mp3",
];

function isValidHtmlResponse(res) {
  if (!res || res.status !== 200 || res.type !== "basic") return false;
  const ct = (res.headers.get("content-type") || "").toLowerCase();
  if (!ct.includes("text/html")) return false;
  const cl = res.headers.get("content-length");
  if (cl !== null && Number(cl) === 0) return false;
  return true;
}

function offlineHtmlResponse() {
  return new Response(
    "<!doctype html><html><body style='font-family:sans-serif;padding:24px'><h1>Sutradhar is offline</h1><p>Reconnect briefly to load the app shell, then saved stories work offline.</p></body></html>",
    { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } }
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_URLS.map(async (url) => {
            try {
              const res = await fetch(new Request(url, { cache: "reload" }));
              if (!res || res.status !== 200) return;
              if (HTML_ROUTES.has(url) && !isValidHtmlResponse(res)) return;
              await cache.put(url, res.clone());
            } catch {
              // ignore individual precache misses so install still succeeds
            }
          })
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((oldKey) => caches.delete(oldKey))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Never cache live API responses
  if (url.pathname.startsWith("/api/")) return;

  // Navigation requests: network-first, strictly verify non-empty HTML, never reject respondWith
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const cache = await caches.open(CACHE_NAME);
          try {
            const networkRes = await fetch(request);
            if (isValidHtmlResponse(networkRes)) {
              const clone = networkRes.clone();
              cache.put(request, clone).catch(() => {});
              return networkRes;
            }
          } catch {
            // network unavailable — fall back below
          }
          const cachedRoute = await cache.match(request);
          if (isValidHtmlResponse(cachedRoute)) return cachedRoute;
          const cachedShell = await cache.match("/");
          if (isValidHtmlResponse(cachedShell)) return cachedShell;
          return offlineHtmlResponse();
        } catch {
          return offlineHtmlResponse();
        }
      })()
    );
    return;
  }

  // Pre-cached sample JSON, Page Talk scripts, and sample MP3 audio: cache-first + refresh
  if (url.pathname.startsWith("/cache/")) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        const networkFetch = fetch(request)
          .then((res) => {
            if (res && res.status === 200) {
              cache.put(request, res.clone()).catch(() => {});
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkFetch;
      })
    );
    return;
  }

  // Static assets: stale-while-revalidate
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname === "/manifest.webmanifest" ||
    url.pathname.startsWith("/icons/")
  ) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        const networkFetch = fetch(request)
          .then((res) => {
            if (res && res.status === 200) {
              cache.put(request, res.clone()).catch(() => {});
            }
            return res;
          })
          .catch(() => cached || Response.error());
        return cached || networkFetch;
      })
    );
  }
});
