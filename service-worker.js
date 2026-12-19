const CACHE_NAME = "quran-albari-v2";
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
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
});

self.addEventListener("fetch", (e) => {
  e.respondWith(
    caches.match(e.request).then((res) => res || fetch(e.request))
  );
});
