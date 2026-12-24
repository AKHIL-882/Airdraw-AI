// Cache-first for the app and the AI model files, so repeat visits are fast and work offline.
// Hugging Face is left alone: Transformers.js keeps its own cache of those (large) files.
const CACHE = 'airdraw-v3'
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
      ? caches.match(request).then((hit) => hit ?? fetch(request).then((r) => store(request, r)))
      : fetch(request)
          .then((r) => store(request, r))
          .catch(async () => (await caches.match(request)) ?? Response.error()),
  )
})
