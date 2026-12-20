const CACHE_NAME = "quran-albari-v3";
const ASSETS = [
  "./",
  "./index.html",
  "./css/main.css",
  "./css/quran.css",
  "./css/tafsir-ai.css",
  "./js/surahs-data.js",
  "./js/quran-uthmani-data.js",
  "./js/jafari-data.js",
  "./js/audio-player.js",
  "./js/ai-engine.js",
  "./js/innovation-labs.js",
  "./js/app.js",
  "./manifest.json",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png"
];

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS).catch(() => {}))
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

// Network-First: دائماً يجلب أحدث نسخة عند توفر الإنترنت، ويعود للكاش عند عدم وجود إنترنت
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res && res.status === 200 && res.type === "basic") {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});
