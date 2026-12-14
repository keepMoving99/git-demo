self.addEventListener('install', (event) => {
  event.waitUntil(caches.open('xuxu-shell-v2').then((cache) => cache.addAll([
    '/', '/manifest.webmanifest', '/favicon.svg',
  ])).catch(() => {}))
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((key) => key.startsWith('xuxu-shell-') && key !== 'xuxu-shell-v2').map((key) => caches.delete(key)),
  )).then(() => self.clients.claim()))
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then((response) => {
      if (response.ok) caches.open('xuxu-shell-v2').then((cache) => cache.put('/', response.clone()))
      return response
    }).catch(async () => (await caches.match(request)) || (await caches.match('/'))))
    return
  }

  if (['script', 'style', 'image', 'font'].includes(request.destination)) {
    event.respondWith(caches.match(request).then((cached) => {
      const fresh = fetch(request).then((response) => {
        if (response.ok) caches.open('xuxu-shell-v2').then((cache) => cache.put(request, response.clone()))
        return response
      })
      return cached || fresh
    }).catch(() => caches.match(request)))
  }
})

self.addEventListener('push', (event) => {
  let payload = {}
  try {
    payload = event.data ? event.data.json() : {}
  } catch {
    payload = { body: event.data ? event.data.text() : '' }
  }

  event.waitUntil(self.registration.showNotification(payload.title || '循序任务提醒', {
    body: payload.body || '有一项任务需要处理',
    tag: payload.tag || 'task-reminder',
    icon: '/favicon.svg',
    badge: '/favicon.svg',
    data: { url: payload.url || '/' },
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const targetUrl = new URL(event.notification.data?.url || '/', self.location.origin).href
  event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
    const appWindow = windows.find((client) => client.url.startsWith(self.location.origin))
    if (appWindow) return appWindow.focus()
    return clients.openWindow(targetUrl)
  }))
})
