// Sutradhar Service Worker (W5/UX8/P6/F17): offline support for app shell + 3 book samples.
// Explicitly NEVER caches /api/ calls, partial (206) responses, or non-GET requests.
// Keeps compatible static chunks in a dedicated static cache across shell activations,
// and NEVER serves home ("/") HTML for /listen, /cache/, or /_next/static/ requests.
const CACHE_NAME = "sutradhar-v4";
const STATIC_CACHE_NAME = "sutradhar-static-v1";
const MANIFEST_VERSION = "2026-12-29-f17";

const HTML_ROUTES = new Set(["/", "/c"]);

const REQUIRED_SAMPLE_ASSETS = [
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

const PRECACHE_URLS = [
  "/",
  "/c",
  "/manifest.webmanifest",
  ...REQUIRED_SAMPLE_ASSETS,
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
    "<!doctype html><html><body style='font-family:sans-serif;padding:24px'><h1>Sutradhar is offline</h1><p>Reconnect to load this page. Saved sample stories only work offline after they finish downloading.</p></body></html>",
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
            // Retain both current shell cache and compatible static chunk cache across builds
            .filter((key) => key !== CACHE_NAME && key !== STATIC_CACHE_NAME)
            .map((oldKey) => caches.delete(oldKey))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (!event.data || event.data.type !== "CHECK_OFFLINE_READY") return;
  const replyPort = event.ports && event.ports[0];
  if (!replyPort) return;
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(async (cache) => {
        const checks = await Promise.all(
          REQUIRED_SAMPLE_ASSETS.map(async (u) => {
            const hit = await cache.match(u);
            return Boolean(hit && hit.status === 200);
          })
        );
        const ready = checks.every(Boolean);
        replyPort.postMessage({
          version: MANIFEST_VERSION,
          ready,
          cachedCount: checks.filter(Boolean).length,
          totalCount: REQUIRED_SAMPLE_ASSETS.length,
        });
      })
      .catch(() => {
        replyPort.postMessage({
          version: MANIFEST_VERSION,
          ready: false,
          cachedCount: 0,
          totalCount: REQUIRED_SAMPLE_ASSETS.length,
        });
      })
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Never cache live API responses
  if (url.pathname.startsWith("/api/")) return;

  // Navigation requests: network-first, strictly verify non-empty HTML.
  // Never substitute home ("/") HTML for /listen or unrelated reader routes.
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
          if (url.pathname === "/") {
            const cachedShell = await cache.match("/");
            if (isValidHtmlResponse(cachedShell)) return cachedShell;
          }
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
          .catch(() => cached || Response.error());
        return cached || networkFetch;
      })
    );
    return;
  }

  // Static assets: keep hashed Next.js chunks in dedicated STATIC_CACHE_NAME across builds
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname === "/manifest.webmanifest" ||
    url.pathname.startsWith("/icons/")
  ) {
    const targetCache = url.pathname.startsWith("/_next/static/")
      ? STATIC_CACHE_NAME
      : CACHE_NAME;
    event.respondWith(
      caches.open(targetCache).then(async (cache) => {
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
