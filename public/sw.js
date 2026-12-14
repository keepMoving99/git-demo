self.addEventListener('install', (event) => {
  event.waitUntil(caches.open('xuxu-shell-v6').then((cache) => cache.addAll([
    '/', '/manifest.webmanifest', '/favicon.svg',
  ])).catch(() => {}))
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((key) => key.startsWith('xuxu-shell-') && key !== 'xuxu-shell-v6').map((key) => caches.delete(key)),
  )).then(() => self.clients.claim()))
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then((response) => {
      if (response.ok) caches.open('xuxu-shell-v6').then((cache) => cache.put('/', response.clone()))
      return response
    }).catch(async () => (await caches.match(request)) || (await caches.match('/'))))
    return
  }

  if (['script', 'style', 'image', 'font'].includes(request.destination)) {
    event.respondWith(caches.match(request).then((cached) => {
      const fresh = fetch(request).then((response) => {
        if (response.ok) caches.open('xuxu-shell-v6').then((cache) => cache.put(request, response.clone()))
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

  event.waitUntil(showReminder(payload))
})

async function showReminder(payload) {
  const isTest = payload.tag === 'task-reminder-test' && Boolean(payload.testId)
  const preferences = await readReminderPreferences()
  const notification = self.registration.showNotification(payload.title || '循序任务提醒', {
    body: formatNotificationBody(payload.body || '有一项任务需要处理'),
    tag: payload.tag || 'task-reminder',
    renotify: isTest,
    icon: '/favicon.svg',
    badge: '/favicon.svg',
    requireInteraction: Boolean(preferences.persistentNotification),
    data: { url: payload.url || '/' },
  })
  if (!isTest) {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const client of windows) {
      client.postMessage({ type: 'task-reminder-push', payload })
    }
    return notification
  }

  const shown = await notification.then(() => true, () => false)
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  for (const client of windows) {
    client.postMessage({ type: 'push-test-result', testId: payload.testId, shown })
  }
}

function readReminderPreferences() {
  return new Promise((resolve) => {
    if (!self.indexedDB) {
      resolve({})
      return
    }
    const request = indexedDB.open('xuxu-reminder-preferences', 1)
    request.onerror = () => resolve({})
    request.onsuccess = () => {
      const database = request.result
      if (!database.objectStoreNames.contains('preferences')) {
        database.close()
        resolve({})
        return
      }
      const transaction = database.transaction('preferences', 'readonly')
      const settingRequest = transaction.objectStore('preferences').get('strong-reminder')
      settingRequest.onsuccess = () => {
        const settings = settingRequest.result || {}
        database.close()
        resolve(settings)
      }
      settingRequest.onerror = () => {
        database.close()
        resolve({})
      }
    }
  })
}

function formatNotificationBody(body) {
  return body.replace(/(\d{4})-(\d{1,2})-(\d{1,2})[T ](\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?/g,
    (_match, year, month, day, hour, minute) =>
      Number(month) + '月' + Number(day) + '日 ' + String(hour).padStart(2, '0') + ':' + minute)
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const targetUrl = new URL(event.notification.data?.url || '/', self.location.origin).href
  event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
    const appWindow = windows.find((client) => client.url.startsWith(self.location.origin))
    if (appWindow) return appWindow.focus()
    return clients.openWindow(targetUrl)
  }))
})
