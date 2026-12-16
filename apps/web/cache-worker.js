// tools/site.ts prefixes the release revision and a SHA-256 for every file.
const scope = self.registration.scope
const prefix = `cb02:${scope}:`
const current = prefix + revision
const entry = 'index.html'

async function previousReleases(clean = false) {
  const older = []
  for (const name of await caches.keys()) {
    // The old cb01 names were shared by every deployment on the same origin.
    if (name === current || !(name.startsWith(prefix) || /^cb01-[a-f0-9]{16}$/.test(name))) continue
    if (await caches.match(scope + entry, { cacheName: name })) older.push(name)
    else if (clean && name.startsWith(prefix)) await caches.delete(name)
  }
  return older
}

// Stable worksheet and image URLs can change between editions. Check the
// actual body, including for caches created before per-file hashes.
async function verified(path, response) {
  if (!response?.ok) return false
  const body = await response.arrayBuffer().catch(() => null)
  if (!body) return false
  const hash = await crypto.subtle.digest('SHA-256', body)
  return btoa(String.fromCharCode(...new Uint8Array(hash))) === digests[path]
}

async function download(cache, path, repair = false) {
  const url = scope + path
  const response = await fetch(url, {
    // Vite assets have content hashes and may already be in the HTTP cache.
    cache: !repair && path.startsWith('assets/') ? 'default' : 'reload',
    integrity: 'sha256-' + digests[path],
  })
  if (!response.ok) throw Error(`Missing offline file: ${path}`)
  await cache.put(url, response)
}

async function install() {
  const previous = (await previousReleases()).at(-1)
  // A rollback may reuse a revision still in the fallback slot. Recreate it
  // last so the next activation retains the correct previous release.
  if (previous) await caches.delete(current)
  const next = await caches.open(current)
  async function store(path) {
    const url = scope + path
    const old = previous && (await caches.match(url, { cacheName: previous }))
    if (old && (await verified(path, old.clone()))) return next.put(url, old)
    await download(next, path)
  }
  try {
    await Promise.all(
      Object.keys(digests)
        .filter((p) => p !== entry)
        .map(store),
    )
    // Write the entry point last so an interrupted install cannot look complete.
    await store(entry)
  } catch (error) {
    await caches.delete(current)
    throw error
  }
  await self.skipWaiting()
}

async function activate() {
  const older = await previousReleases(true)
  await Promise.all(older.slice(0, -1).map((name) => caches.delete(name)))
  await clients.claim()
}

// An explicit, local check works without a network connection. Repair only
// fetches damaged or missing release files, never the user's projects.
async function check(repair) {
  const cache = await caches.open(current)
  const paths = Object.keys(digests)
  const results = await Promise.allSettled(
    paths.map(async (path) => {
      if (await verified(path, await cache.match(scope + path))) return true
      if (!repair) return false
      await download(cache, path, true)
      return true
    }),
  )
  const missing = results.filter((r) => r.status !== 'fulfilled' || !r.value).length
  return { total: paths.length, missing }
}

async function serve(request, url) {
  if (url.pathname.endsWith('/')) url.pathname += entry
  url.search = ''
  const hit = await caches.match(url.href, { cacheName: current })
  if (hit) return hit
  // An open project may still need a lazy chunk from the prior deployment.
  if (url.href.startsWith(scope + 'assets/')) {
    const old = await caches.match(url.href)
    if (old) return old
  }
  return fetch(request)
}

self.addEventListener('install', (e) => e.waitUntil(install()))
self.addEventListener('activate', (e) => e.waitUntil(activate()))
self.addEventListener('message', (e) => {
  if (e.data?.type !== 'offline-check' || !e.ports[0] || !e.source?.url.startsWith(scope)) return
  e.waitUntil(
    check(e.data.repair === true).then(
      (result) => e.ports[0].postMessage(result),
      () => e.ports[0].postMessage(null),
    ),
  )
})
self.addEventListener('fetch', (e) => {
  if (e.request.method === 'GET' && e.request.url.startsWith(scope))
    e.respondWith(serve(e.request, new URL(e.request.url)))
})
