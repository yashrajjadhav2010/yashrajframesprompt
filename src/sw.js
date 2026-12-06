/**
 * YASHRAJ FRAMES – AI STUDIO
 * Custom Service Worker (Workbox Precaching + Web Push Background Notifications)
 */

import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { CacheFirst } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST || []);

registerRoute(
  ({ url }) => url.origin === 'https://fonts.googleapis.com',
  new CacheFirst({
    cacheName: 'google-fonts-cache',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 10,
        maxAgeSeconds: 60 * 60 * 24 * 365
      }),
      new CacheableResponsePlugin({
        statuses: [0, 200]
      })
    ]
  })
);

registerRoute(
  ({ url }) => url.origin === 'https://fonts.gstatic.com',
  new CacheFirst({
    cacheName: 'gstatic-fonts-cache',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 10,
        maxAgeSeconds: 60 * 60 * 24 * 365
      }),
      new CacheableResponsePlugin({
        statuses: [0, 200]
      })
    ]
  })
);

registerRoute(
  ({ url }) => url.origin === self.location.origin && /^\/assets\/prompts\/.*/i.test(url.pathname),
  new CacheFirst({
    cacheName: 'studio-prompt-artwork-cache',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 60,
        maxAgeSeconds: 60 * 60 * 24 * 30
      }),
      new CacheableResponsePlugin({
        statuses: [0, 200]
      })
    ]
  })
);

function sanitizeSameOriginPath(rawUrl) {
  const clean = String(rawUrl || '').trim();
  if (!clean || !clean.startsWith('/') || clean.startsWith('//')) {
    return '/';
  }
  try {
    const resolved = new URL(clean, self.location.origin);
    if (resolved.origin !== self.location.origin) {
      return '/';
    }
    return `${resolved.pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return '/';
  }
}

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    if (event.data) {
      payload = event.data.json();
    }
  } catch {
    try {
      const text = event.data ? event.data.text() : '';
      payload = { body: text };
    } catch {
      payload = {};
    }
  }

  const title = String(payload.title || 'Yashraj Frames Studio').slice(0, 80);
  const body = String(payload.body || payload.message || 'You have a new studio notification.').slice(0, 240);
  const actionType = String(payload.actionType || 'none').trim().toLowerCase();
  const actionLabel = String(payload.actionLabel || '').trim().slice(0, 32);
  const notifId = String(payload.id || payload.notifId || '').trim();
  const targetUrl = sanitizeSameOriginPath(payload.url || (actionType && actionType !== 'none' ? `/?notifAction=${encodeURIComponent(actionType)}` : '/'));
  const tag = String(payload.tag || notifId || `yashraj-studio-${Date.now()}`).slice(0, 64);

  const notificationOptions = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag,
    renotify: true,
    requireInteraction: true,
    silent: false,
    vibrate: [240, 100, 240, 100, 240],
    timestamp: Date.now(),
    actions: [
      {
        action: 'open',
        title: actionLabel || 'Open Studio'
      }
    ],
    data: {
      url: targetUrl,
      actionType,
      notifId
    }
  };

  event.waitUntil(
    (async () => {
      await self.registration.showNotification(title, notificationOptions);
      const clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of clientList) {
        try {
          client.postMessage({
            type: 'STUDIO_PUSH_RECEIVED',
            notifId,
            title,
            actionType
          });
        } catch {
          // ignore client postMessage error
        }
      }
    })()
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = (event.notification && event.notification.data) ? event.notification.data : {};
  const actionType = String(data.actionType || 'none').trim().toLowerCase();
  const notifId = String(data.notifId || '').trim();
  const relativeTarget = sanitizeSameOriginPath(
    data.url || (actionType && actionType !== 'none' ? `/?notifAction=${encodeURIComponent(actionType)}` : '/')
  );
  const absoluteTarget = `${self.location.origin}${relativeTarget}`;

  event.waitUntil(
    (async () => {
      const clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of clientList) {
        try {
          const clientUrl = new URL(client.url);
          if (clientUrl.origin === self.location.origin && 'focus' in client) {
            await client.focus();
            client.postMessage({
              type: 'STUDIO_NOTIFICATION_CLICK',
              actionType,
              notifId
            });
            return;
          }
        } catch {
          // ignore client inspection failure
        }
      }
      if (self.clients.openWindow) {
        await self.clients.openWindow(absoluteTarget);
      }
    })()
  );
});

self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      const clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of clientList) {
        try {
          client.postMessage({ type: 'STUDIO_PUSH_SUBSCRIPTION_CHANGED' });
        } catch {
          // ignore
        }
      }
      try {
        if (event.oldSubscription && event.oldSubscription.options) {
          await self.registration.pushManager.subscribe(event.oldSubscription.options);
        }
      } catch {
        // Re-sync will happen automatically on next studio visit
      }
    })()
  );
});
