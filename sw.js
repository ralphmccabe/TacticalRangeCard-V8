/* TRC-VERSION - v8.77.9.17 */
const CACHE_NAME = 'trc-v8.77.9.17';
const ASSETS = [
    './',
    './index.html?v=8.77.4.9',
    './style.css?v=8.77.4.11',
    './trc_core.js?v=8.77.9.5',
    './js/modules/sfu_audio.js?v=8.77.9.3',
    './field_intel_logic.js?v=8.77.9.10',
    './blog_logic.js?v=8.77.3.4',
    './isr_logic.js?v=8.77.8.16',
    './manifest.json',
    './icon-512.png',
    './icon-192.png',
    './splash-page.jpg',
    './workstation_logic.js?v=8.77.9.5',
    './officer_card_logic.js?v=8.77.9.12',
    './gametag_logic.js?v=8.77.2.0',
    './bolo_logic.js?v=8.30',
    './license_logic.js?v=8.77.2.0',
    './tailwind.css?v=8.30',
    './lucide.min.js?v=1.5',
    './html2canvas.min.js?v=1.5',
    './idb_helper.js?v=8.30',
    './lib/supabase.min.js',
    './master_op_card_logic.js?v=8.77.2.0',
    './supply_depot_logic.js?v=8.30',
    './lib/leaflet.css',
    './lib/leaflet.js',
    './lib/Sortable.min.js',
    './lib/hls.min.js'
];

self.addEventListener('install', event => {
    self.skipWaiting();
    event.waitUntil(
        caches.open(CACHE_NAME).then(cache => {
            console.log('[SW] Caching New Version:', CACHE_NAME);
            return Promise.allSettled(
                ASSETS.map(url => cache.add(url).catch(err => {
                    console.warn('[SW] Cache item skipped:', url, err.message);
                }))
            );
        })
    );
});

self.addEventListener('message', event => {
    if (event.data && event.data.type === 'SKIP_WAITING') {
        self.skipWaiting();
    }
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys().then(keys => {
            return Promise.all(
                keys.filter(key => key !== CACHE_NAME).map(key => {
                    console.log('[SW] Deleting Old Cache:', key);
                    return caches.delete(key);
                })
            );
        }).then(() => {
            return self.clients.claim();
        })
    );
});

// Dynamic Offline Caching Strategy
self.addEventListener('fetch', event => {
    // Bypass cache for these 🚨 large data files / live APIs that must never be stored
    const bypassPatterns = [
        'VERSION_HISTORY.txt',
        'api/isr_',
        'api.open-meteo.com',
        'supabase.co',              // live Supabase API calls
        'us-states.js',
        'us-states.json',
        'colorado_2026.json',       // large data files — never cache
        'arcgisonline.com',         // map tiles — browser handles its own cache
        'rainviewer.com',           // live weather radar tiles & api
        'qrserver.com',
        'proxy_stream',             // TRC local audio proxy
        'trackstreamer.com',        // live rail audio streams
        'somafm.com',               // live radio streams
        'noaa-weatherradio.org',    // live NOAA streams
        '.mp3',                     // audio stream chunks
        '.m3u8',                    // HLS video playlists
        '.ts',                      // HLS video segments
        '.mp4',                     // MP4 video streams
        '.webm',                    // WebM video streams
        '/stream'                   // shoutcast/icecast streams
    ];
    
    // TRULY BYPASS the service worker for streams (do not call event.respondWith)
    if (bypassPatterns.some(p => event.request.url.includes(p))) {
        return; 
    }
    
    // Only cache GET requests
    if (event.request.method !== 'GET') return;

    // Network-First for all app logic & HTML: ensures code updates land immediately
    const networkFirstPatterns = ['index.html', 'isr_logic.js', 'trc_core.js', 'sfu_audio.js', 'scanner_module.js', 'style.css', 'style.min.css', 'bolo_logic.js', 'gametag_logic.js', 'license_logic.js', 'workstation_logic.js', 'field_intel_logic.js', 'officer_card_logic.js', 'blog_logic.js', 'master_op_card_logic.js', 'supply_depot_logic.js'];
    const isNavigation = event.request.mode === 'navigate' || event.request.destination === 'document';
    const isCoreApp = networkFirstPatterns.some(p => event.request.url.includes(p));

    if (isNavigation || isCoreApp) {
        event.respondWith(
            fetch(event.request).then(networkResponse => {
                if (networkResponse && networkResponse.status === 200) {
                    const clone = networkResponse.clone();
                    caches.open(CACHE_NAME).then(cache => {
                        if (event.request.url.startsWith('http')) cache.put(event.request, clone);
                    });
                }
                return networkResponse;
            }).catch(() => {
                return caches.match(event.request).then(cachedResponse => {
                    if (cachedResponse) return cachedResponse;
                    if (isNavigation) return caches.match('./index.html') || caches.match('./');
                });
            })
        );
        return;
    }

    event.respondWith(
        caches.match(event.request).then(cachedResponse => {
            if (cachedResponse) {
                return cachedResponse;
            }

            return fetch(event.request).then(networkResponse => {
                if (!networkResponse || networkResponse.status !== 200 || networkResponse.type === 'error') {
                    return networkResponse;
                }

                const responseToCache = networkResponse.clone();
                caches.open(CACHE_NAME).then(cache => {
                    if (event.request.url.startsWith('http')) {
                        cache.put(event.request, responseToCache);
                    }
                });

                return networkResponse;
            }).catch(error => {
                console.error('[SW] Fetch failed; returning offline fallback.', error);
                if (isNavigation) {
                    return caches.match('./index.html') || caches.match('./');
                }
                throw error;
            });
        })
    );
});
























































































































