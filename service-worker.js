// An installed version uses one coherent set of scripts and data, including the lazy 3D view.
const PREFIX = "photo-assistant-core-";
const SCOPE = new URL(self.registration.scope);
const NS = PREFIX + encodeURIComponent(SCOPE.pathname) + "-";
const CACHE_NAME = NS + "v0.34.1-1";
const CORE_ASSETS = [
  "./","./index.html","./src/main.js","./src/styles.css",
  "./public/manifest.webmanifest","./public/icons/icon.svg","./public/icons/icon-192.png",
  "./public/icons/icon-512.png","./public/icons/apple-touch-icon.png",
  "./src/lib/ambient.js","./src/lib/astro.js","./src/lib/camera3d.js","./src/lib/eos80d.js",
  "./src/lib/exif.js","./src/lib/field-conditions.js","./src/lib/focal.js","./src/lib/presets.js","./src/lib/recommendations.js",
  "./src/lib/scenario.js","./src/lib/search.js","./src/lib/storage.js","./src/lib/troubleshoot.js","./src/lib/starter-presets.js",
  "./src/vendor/three.core.min.js","./src/vendor/three.module.min.js",
  "./src/data/equipment/index.json","./src/data/learn/lessons.json",
  "./src/data/search/taxonomy.json","./src/data/situations/core-profiles.json","./src/data/situations/starter-presets.json"
];
const known = new Set(CORE_ASSETS.map(path=>new URL(path,SCOPE).href));

self.addEventListener("install",event=>{
  // Allow the previous worker to finish serving existing tabs before activation.
  event.waitUntil(caches.open(CACHE_NAME).then(cache=>
    cache.addAll(CORE_ASSETS.map(path=>{
      const asset = new URL(path,SCOPE);
      asset.searchParams.set("release",CACHE_NAME);
      return new Request(asset,{cache:"no-store"});
    }))));
});

// The release waits for old tabs unless a user confirms the update in the app.
self.addEventListener("message",event=>{
  if (event.data?.type==="activate-photo-update" && event.source?.url?.startsWith(SCOPE.href)) {
    event.waitUntil(self.skipWaiting());
  }
});

self.addEventListener("activate",event=>{
  event.waitUntil((async()=>{
    for (const key of await caches.keys()) {
      if (key.startsWith(NS) && key!==CACHE_NAME) await caches.delete(key);
      // The old release used one cache across subfolders. Only remove our own entries.
      if (key === PREFIX+"v0.32.1") {
        const old = await caches.open(key);
        for (const request of await old.keys()) {
          if (known.has(request.url)) await old.delete(request);
        }
        if (!(await old.keys()).length) await caches.delete(key);
      }
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event=>{
  const request = event.request;
  if (request.method!=="GET" || !request.url.startsWith(SCOPE.href)) return;
  const url = new URL(request.url);
  url.search="";
  if (!known.has(url.href)) return;
  event.respondWith((async()=>{
    const cache = await caches.open(CACHE_NAME);
    return await cache.match(url.href,{ignoreSearch:true}) || fetch(request);
  })());
});
