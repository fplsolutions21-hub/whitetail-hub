/* Deer Planner service worker — lets the app itself open with no signal.
   Serves the saved copy right away and refreshes it in the background, so a new
   version shows up the next time you open the app. Map tiles, weather and photos
   are handled by the app itself, not here. */
const CACHE = "deer-planner-shell-v2";

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(["./", "./index.html"])).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // only this site's own files
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(req);
      if (req.mode === "navigate") {                             // the app page itself: newest copy when there is signal
        try {
          const res = await Promise.race([fetch(req, { cache: "no-cache" }), new Promise((_, no) => setTimeout(() => no(), 4000))]);
          if (res && res.ok) { cache.put(req, res.clone()); return res; }
        } catch (err) {}
        if (cached) return cached;                               // no signal: saved copy
      }
      const fresh = fetch(req)
        .then((res) => {
          if (res && res.ok) cache.put(req, res.clone());
          return res;
        })
        .catch(() => null);
      if (cached) { e.waitUntil(fresh); return cached; }       // saved copy now, refresh in background
      const res = await fresh;                                   // not saved yet: go to the network
      if (res) return res;
      if (req.mode === "navigate") {                             // no signal and a page we haven't saved
        const home = (await cache.match("./index.html")) || (await cache.match("./"));
        if (home) return home;
      }
      return new Response("Offline", { status: 503, statusText: "Offline" });
    })
  );
});
