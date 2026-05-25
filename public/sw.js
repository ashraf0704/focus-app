self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('message', (event) => {
  if (!event.data || event.data.type !== 'TRIGGER_ALARM') return;

  const body = event.data.body || 'Focus Buddy detected a focus alert.';
  event.waitUntil(
    self.registration.showNotification('Focus Buddy Alert', {
      body,
      icon: '/favicon.ico',
      requireInteraction: true,
      tag: 'focus-buddy-alarm',
      renotify: true,
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      const focusedClient = clients.find((client) => 'focus' in client);
      if (focusedClient) {
        return focusedClient.focus();
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow('/');
      }
      return undefined;
    })
  );
});
