// Lets the web game start without internet. vite.config.ts fills in the two constants and writes it next to index.html.
const VERSION = '__VERSION__'
const FILES = ['__FILES__']
const CACHE = `yeet-${VERSION}`
/** Set when the page itself came from the cache: then its files do too, without waiting for a dead network. */
let offline = false

self.addEventListener('install', (e) => e.waitUntil((async () => {
  const cache = await caches.open(CACHE)
  // Closing the game early stops this: the next visit goes on with what is missing.
  const have = new Set((await cache.keys()).map((r) => r.url))
  const missing = FILES.filter((f) => !have.has(new URL(f, self.location.href).href))
  for (let i = 0; i < missing.length; i += 80) await cache.addAll(missing.slice(i, i + 80).map((f) => new Request(f, { cache: 'no-cache' })))
  await self.skipWaiting()
})()))

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const key of await caches.keys()) if (key.startsWith('yeet-') && key !== CACHE) await caches.delete(key)
  await self.clients.claim()
})()))

const cached = async (request) => (await caches.open(CACHE)).match(request, { ignoreSearch: true })

// The network first, so nobody is stuck on an old version.
async function page(request) {
  const net = fetch(request)
  const late = new Promise((_, no) => setTimeout(no, 4000, new Error('slow network')))
  try {
    const r = await Promise.race([net, late])
    offline = false
    return r
  } catch {
    const r = await cached('./')
    offline = !!r
    return r ?? net
  }
}

async function file(request) {
  // Names in assets/ change with their contents.
  if (offline || request.url.includes('/assets/')) return (await cached(request)) ?? fetch(request)
  try {
    const r = await fetch(request)
    return r.ok ? r : (await cached(request)) ?? r
  } catch (e) {
    const r = await cached(request)
    if (r) return r
    throw e
  }
}

self.addEventListener('fetch', (e) => {
  const { request } = e
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope) || new URL(request.url).pathname.startsWith('/api/')) return
  e.respondWith(request.mode === 'navigate' ? page(request) : file(request))
})
