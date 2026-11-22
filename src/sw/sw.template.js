/* MindScan Studio service worker (generated at build time). */
const VERSION = '__VERSION__'
const SHELL = __SHELL__
const EXTRA = __EXTRA__
const SHELL_CACHE = `ms-shell-${VERSION}`
const RUNTIME_CACHE = 'ms-runtime-v1'
const EXTRA_CACHE = 'ms-extra-v1'
const FONT_CACHE = 'ms-fonts-v1'

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('ms-shell-') && key !== SHELL_CACHE) await caches.delete(key)
    await self.clients.claim()
  })())
})

async function fromCaches(req) {
  return (await caches.match(req, { ignoreVary: true })) || null
}

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)

  // Google Fonts: serve cached copy, refresh in the background
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith((async () => {
      const cache = await caches.open(FONT_CACHE)
      const hit = await cache.match(req)
      const net = fetch(req).then((res) => { if (res.ok || res.type === 'opaque') cache.put(req, res.clone()); return res }).catch(() => hit)
      return hit || net
    })())
    return
  }
  if (url.origin !== self.location.origin) return

  // pages: network first so updates arrive quickly, offline falls back to the cached shell
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = await fetch(req)
        if (res.ok) (await caches.open(SHELL_CACHE)).put('./', res.clone())
        return res
      } catch {
        return (await caches.match('./', { cacheName: SHELL_CACHE })) || (await fromCaches(req)) || Response.error()
      }
    })())
    return
  }

  // static files: cache first, then network (and keep a copy)
  event.respondWith((async () => {
    const hit = await fromCaches(req)
    if (hit) return hit
    const res = await fetch(req)
    if (res.ok && res.type === 'basic' && !url.pathname.endsWith('/sw.js')) {
      const cache = await caches.open(RUNTIME_CACHE)
      cache.put(req, res.clone())
    }
    return res
  })())
})

async function extraStatus() {
  const cache = await caches.open(EXTRA_CACHE)
  const runtime = await caches.open(RUNTIME_CACHE)
  let have = 0
  for (const f of EXTRA) if ((await cache.match(f)) || (await runtime.match(f))) have++
  return { have, total: EXTRA.length }
}

self.addEventListener('message', (event) => {
  const port = event.ports && event.ports[0]
  const reply = (msg) => (port ? port.postMessage(msg) : event.source && event.source.postMessage(msg))
  if (event.data === 'extra-status') {
    event.waitUntil(extraStatus().then((s) => reply({ type: 'extra-status', ...s })))
  } else if (event.data === 'cache-extra') {
    event.waitUntil((async () => {
      const cache = await caches.open(EXTRA_CACHE)
      let done = 0
      let failed = 0
      const queue = [...EXTRA]
      const workers = Array.from({ length: 6 }, async () => {
        while (queue.length) {
          const f = queue.shift()
          try {
            if (!(await cache.match(f))) {
              const res = await fetch(f, { cache: 'no-cache' })
              if (!res.ok) throw new Error(String(res.status))
              await cache.put(f, res)
            }
          } catch { failed++ }
          done++
          if (done % 5 === 0 || done === EXTRA.length) reply({ type: 'extra-progress', done, total: EXTRA.length })
        }
      })
      await Promise.all(workers)
      reply({ type: 'extra-done', failed, total: EXTRA.length })
    })())
  }
})
