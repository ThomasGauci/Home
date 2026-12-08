// Service worker : met l'application (et le SDK Firebase copié en local) en cache pour le hors-ligne.
// Pour publier une mise à jour : modifiez VERSION. L'app propose alors « Mettre à jour ».
// Les données de la famille ne passent pas par ici : elles sont dans le cache Firestore (IndexedDB).
const VERSION = '1.2.1';
const CACHE = `foyer-${VERSION}`;
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './js/app.js',
  './js/actions.js',
  './js/auth.js',
  './js/firebase.js',
  './js/firebase-config.js',
  './js/lights.js',
  './js/migrations.js',
  './js/nav.js',
  './js/parse.js',
  './js/recurrence.js',
  './js/seed.js',
  './js/store.js',
  './js/ui.js',
  './js/views/home.js',
  './js/views/shopping.js',
  './js/views/tasks.js',
  './js/views/menus.js',
  './js/views/house.js',
  './js/views/onboarding.js',
  './js/views/extras.js',
  './vendor/firebase/firebase-app.js',
  './vendor/firebase/firebase-auth.js',
  './vendor/firebase/firebase-firestore.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './icons/logo.svg',
];
const DEV = ['localhost', '127.0.0.1'].includes(self.location.hostname);

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => { if (DEV) self.skipWaiting(); }));
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
  if (event.data === 'VERSION') event.source?.postMessage({ version: VERSION });
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('foyer-') && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  // Firebase (Auth, Firestore) et tout autre domaine : jamais interceptés.
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  // Pages de connexion Firebase servies sous /__/ : toujours le réseau.
  if (url.pathname.includes('/__/')) return;

  if (DEV) {
    // Développement : réseau d'abord pour voir les modifications, cache si hors ligne.
    event.respondWith(fetch(req, { cache: 'no-store' }).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true })
      .then((r) => r || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error()))));
    return;
  }

  // Production : cache d'abord (instantané, même sans réseau).
  event.respondWith((async () => {
    const cached = await caches.match(req, { ignoreSearch: true });
    if (cached) return cached;
    try {
      const res = await fetch(req);
      if (res.ok) (await caches.open(CACHE)).put(req, res.clone());
      return res;
    } catch {
      if (req.mode === 'navigate') return caches.match('./index.html');
      return Response.error();
    }
  })());
});

// ---------- Notifications (Web Push) ----------
// Charge utile envoyée par les fonctions serveur : { title, body, url, tag }.
self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { body: event.data?.text() }; }
  const title = d.title || 'Foyer';
  event.waitUntil(self.registration.showNotification(title, {
    body: d.body || '',
    tag: d.tag || undefined,
    renotify: !!d.tag,
    icon: './icons/icon-192.png',
    badge: './icons/icon-192.png',
    data: { url: d.url || './' },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || './', self.registration.scope).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const w = wins.find((c) => c.url.startsWith(self.registration.scope));
    if (w) { await w.focus(); return w.navigate(target).catch(() => w.postMessage({ open: target })); }
    return self.clients.openWindow(target);
  })());
});

// Abonnement renouvelé par le navigateur : on prévient l'app pour qu'elle l'enregistre à nouveau.
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(self.clients.matchAll({ type: 'window' }).then((wins) => wins.forEach((w) => w.postMessage({ resubscribe: true }))));
});
