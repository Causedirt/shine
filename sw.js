// Service worker: runs in the background, separate from the page, and sits between the page
// and the network. Here it keeps a copy of the app's own files so Shine opens without internet.
// Live data (NOAA, Open-Meteo) is NOT cached: old space weather shown as new would be misleading,
// so offline the page shows its normal "couldn't reach NOAA" messages instead.

// Change the version when the list below changes, so the old cache gets replaced
const CACHE = "shine-v3";

const APP_FILES = [
    "./",
    "index.html",
    "style.css",
    "app.js",
    "logo.svg",
    "title.svg",
    "manifest.json",
    "icons/icon-192.png",
    "icons/icon-512.png",
    "https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js",
];

// Libraries from other sites: their URLs never change content, so the cached copy is fine
const CACHE_FIRST_HOSTS = ["cdn.jsdelivr.net"];

// install: runs once when a new version of this file is found. Download and store the app files.
self.addEventListener("install", (event) => {
    // waitUntil: don't count the install as finished until the files are stored
    event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(APP_FILES)));
    self.skipWaiting();   // take over right away instead of waiting for all old tabs to close
});

// activate: the new version is in charge. Delete caches from older versions.
self.addEventListener("activate", (event) => {
    event.waitUntil(
        caches.keys()
            .then((names) => Promise.all(names.filter((n) => n !== CACHE).map((n) => caches.delete(n))))
            .then(() => self.clients.claim())   // also control pages that are already open
    );
});

// fetch: called for every request the page makes. We decide where the answer comes from.
self.addEventListener("fetch", (event) => {
    const request = event.request;
    if (request.method !== "GET") return;

    const url = new URL(request.url);
    if (url.origin === self.location.origin) {
        event.respondWith(networkFirst(request));
    } else if (CACHE_FIRST_HOSTS.includes(url.hostname)) {
        event.respondWith(cacheFirst(request));
    }
    // Anything else (NOAA, Open-Meteo): no respondWith, so the browser fetches it normally
});

// Our own files: try the network first, so a new version shows up as soon as it's pushed.
// Store the fresh copy. If the network fails (offline), use the stored copy.
async function networkFirst(request) {
    const cache = await caches.open(CACHE);
    try {
        // "no-cache": always ask the server if the file changed (skips the browser's HTTP cache).
        // request.url instead of request: a page navigation request can't be given extra options.
        const response = await fetch(request.url, { cache: "no-cache" });
        if (response.ok) cache.put(request, response.clone());   // a response can only be read once, so store a copy
        return response;
    } catch (err) {
        const cached = await cache.match(request);
        if (cached) return cached;
        throw err;
    }
}

// Libraries and fonts: use the stored copy if we have one, otherwise download and store it
async function cacheFirst(request) {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request);
    if (cached) return cached;

    const response = await fetch(request);
    // "opaque" = from another site without CORS: we can't read it, but we may still store it
    if (response.ok || response.type === "opaque") cache.put(request, response.clone());
    return response;
}
