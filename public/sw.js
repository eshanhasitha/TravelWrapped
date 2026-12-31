// Cache only known static assets. No JSON imports, object URLs or rendered clips.
const key = 'tw-assets-v2'
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys())
        if (k.startsWith('tw-assets-') && k !== key) await caches.delete(k)
      await self.clients.claim()
    })(),
  ),
)
self.addEventListener('fetch', (event) => {
  const request = event.request,
    url = new URL(request.url)
  if (
    request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    (url.search && !(url.pathname.endsWith('/data/sri-lanka.json') && url.search === '?v=2')) ||
    !url.href.startsWith(self.registration.scope)
  )
    return
  const path = url.href.slice(self.registration.scope.length).split('?')[0]
  if (
    !/^(assets\/[\w.-]+\.(js|css|woff2)|maps\/[\w.-]+\.(jpg|webp|m4a|json|png|bin)|mark.svg|data\/sri-lanka.json)$/.test(
      path,
    )
  )
    return
  event.respondWith(
    (async () => {
      const store = await caches.open(key)
      const cached = await store.match(request)
      if (cached) return cached
      const result = await fetch(request)
      if (
        result.ok &&
        !result.redirected &&
        !(result.headers.get('content-type') || '').includes('text/html')
      )
        await store.put(request, result.clone()).catch(() => {})
      return result
    })().catch(() => fetch(request)),
  )
})
