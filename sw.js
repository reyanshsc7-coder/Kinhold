// Kinhold service worker: offline app shell + reminder notifications.
const VERSION = 'kinhold-v6';
const SHELL = ['./', 'index.html', 'app.js', 'firebase-config.js', 'look.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/badge-96.png'];

importScripts('firebase-config.js');
importScripts('https://www.gstatic.com/firebasejs/13.3.0/firebase-app-compat.js', 'https://www.gstatic.com/firebasejs/13.3.0/firebase-messaging-compat.js');

try {
  if (self.FIREBASE_CONFIG && !/^PASTE/.test(self.FIREBASE_CONFIG.apiKey || 'PASTE')) {
    firebase.initializeApp(self.FIREBASE_CONFIG);
    // Reminders arrive as data messages, so we draw the notification ourselves.
    firebase.messaging().onBackgroundMessage(p => {
      const d = p.data || {};
      return self.registration.showNotification(d.title || 'Kinhold', {
        body: d.body || '',
        icon: 'icons/icon-192.png',
        badge: 'icons/badge-96.png',
        tag: d.tag || d.id || 'hm',
        renotify: true,
        requireInteraction: d.kind != 'digest',
        vibrate: [300, 150, 300, 150, 300],
        timestamp: Number(d.at) || Date.now(),
        data: { id: d.id || '', kind: d.kind || '' }
      });
    });
  }
} catch (e) { console.warn('messaging setup failed', e) }

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).catch(() => { }).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k != VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// Network first for the app's own files (so updates show at once), cache when offline.
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method != 'GET') return;
  const u = new URL(r.url);
  if (u.origin != location.origin) return;
  e.respondWith(
    fetch(r).then(res => {
      if (res.ok && res.type == 'basic') { const copy = res.clone(); caches.open(VERSION).then(c => c.put(r, copy)) }
      return res;
    }).catch(() => caches.match(r, { ignoreSearch: true }).then(m => m || (r.mode == 'navigate' ? caches.match('index.html') : Response.error())))
  );
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const id = e.notification.data?.id || '';
  const url = new URL(id ? './?open=' + encodeURIComponent(id) : './', self.registration.scope).href;
  e.waitUntil((async () => {
    const wins = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if (w.url.startsWith(self.registration.scope)) { await w.focus(); if (id) w.postMessage({ open: id }); return }
    }
    await clients.openWindow(url);
  })());
});
