const CACHE_NAME = 'ecological-garden-v8';
const BASE_PATH = '';
// Only these exact, versioned static assets may use the offline cache.
// EVC/address and other query-bearing requests must still reach the network.
const versionedStaticAssets = [
  `${BASE_PATH}/evc-fetch.js?v=20270101c`,
  `${BASE_PATH}/plant-results.js?v=20261209`,
  `${BASE_PATH}/assets/plant-results.css?v=20270101`,
  `${BASE_PATH}/assets/gs.css?v=20270101`,
  `${BASE_PATH}/fmeg-gate.js?v=20270101`,
  `${BASE_PATH}/tee-offer.js?v=20270101`,
  `${BASE_PATH}/tee/shirt.js?v=20270101`,
  `${BASE_PATH}/tee/shirt.css?v=20270101`
];

const urlsToCache = [
  `${BASE_PATH}/`,
  `${BASE_PATH}/index.html`,
  `${BASE_PATH}/explore.html`,
  `${BASE_PATH}/privacy.html`,
  `${BASE_PATH}/about.html`,
  `${BASE_PATH}/contact.html`,
  `${BASE_PATH}/evc-fetch.js`,
  `${BASE_PATH}/plant-results.js`,
  `${BASE_PATH}/assets/plant-results.css`,
  ...versionedStaticAssets,
  `${BASE_PATH}/curated-plants.json`,
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
  'https://unpkg.com/@turf/turf/turf.min.js'
];

// Install event - cache files
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        console.log('Opened cache');
        return cache.addAll(urlsToCache);
      })
  );
});

// Fetch event - serve from cache, fallback to network
self.addEventListener('fetch', (event) => {
  // Query-bearing pages can carry private EVC/address state. The narrow static
  // allowlist keeps versioned scripts/styles offline without caching that state.
  const url = new URL(event.request.url);
  const versionedStatic = event.request.method === 'GET' && url.origin === self.location.origin &&
    versionedStaticAssets.includes(url.pathname + url.search);
  if (url.search && !versionedStatic) {
    event.respondWith(fetch(event.request));
    return;
  }

  event.respondWith(
    caches.match(event.request)
      .then((response) => {
        // Cache hit - return response
        if (response) {
          return response;
        }
        return fetch(event.request);
      }
    )
  );
});

// Activate event - clean up old caches
self.addEventListener('activate', (event) => {
  const cacheWhitelist = [CACHE_NAME];
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheWhitelist.indexOf(cacheName) === -1) {
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
});
