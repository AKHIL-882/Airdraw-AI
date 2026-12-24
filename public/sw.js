// Cache-first for the app and the AI model files, so repeat visits are fast and work offline.
// Hugging Face is left alone: Transformers.js keeps its own cache of those (large) files.
const CACHE = 'airdraw-v4'
const MODEL_HOSTS = ['storage.googleapis.com', 'cdn.jsdelivr.net']

self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('airdraw-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

const isPage = (response) => (response.headers.get('content-type') ?? '').includes('text/html')

/** A script or model file answered with a web page is a bad copy left over from a redeploy. */
async function cacheFirst(request) {
  const hit = await caches.match(request)
  if (hit && !isPage(hit)) return hit
  let response = await fetch(request)
  // The browser's own cache can hold the bad copy too, so ask the server again.
  if (!response.ok || isPage(response)) response = await fetch(request, { cache: 'reload' })
  return isPage(response) ? Response.error() : store(request, response)
}

const store = async (request, response) => {
  // A full disk or an uncacheable response must never break the request itself.
  if (response.ok) {
    const copy = response.clone()
    caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {})
  }
  return response
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  const sameOrigin = url.origin === self.location.origin
  if (!sameOrigin && !MODEL_HOSTS.includes(url.hostname)) return

  // Hashed build assets and model files never change; everything else prefers the network.
  const immutable = !sameOrigin || url.pathname.startsWith('/assets/') || url.pathname.startsWith('/mediapipe/')
  event.respondWith(
    immutable
      ? cacheFirst(request)
      : fetch(request)
          .then((r) => store(request, r))
          .catch(async () => (await caches.match(request)) ?? Response.error()),
  )
})
