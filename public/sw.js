// Sutradhar Service Worker (W5): offline support for app shell + 3 book samples.
// Explicitly NEVER caches /api/ calls or non-GET requests for live sources.
const CACHE_NAME = "sutradhar-v1";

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

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_URLS.map((url) =>
            cache.add(new Request(url, { cache: "reload" })).catch(() => undefined)
          )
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

  // Pre-cached sample JSON, Page Talk scripts, and sample MP3 audio: cache-first + refresh
  if (url.pathname.startsWith("/cache/")) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        const networkFetch = fetch(request)
          .then((res) => {
            if (res && res.ok) cache.put(request, res.clone());
            return res;
          })
          .catch(() => cached);
        return cached || networkFetch;
      })
    );
    return;
  }

  // App shell, pages, and static assets: stale-while-revalidate
  if (
    request.mode === "navigate" ||
    url.pathname.startsWith("/_next/static/") ||
    url.pathname === "/manifest.webmanifest" ||
    url.pathname.startsWith("/icons/")
  ) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        const networkFetch = fetch(request)
          .then((res) => {
            if (res && res.ok) cache.put(request, res.clone());
            return res;
          })
          .catch(async () => {
            if (cached) return cached;
            if (request.mode === "navigate") {
              return (await cache.match("/")) || Response.error();
            }
            return Response.error();
          });
        return cached || networkFetch;
      })
    );
  }
});
