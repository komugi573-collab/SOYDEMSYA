/* Service worker: офлайн-оболочка и кэш статики/фото. API не кэшируется (данные всегда свежие; офлайн-копии ключевых запросов хранит клиент). */
const V = 'sd-v1';
const STATIC = V + '-static';
const IMG = V + '-img';
const SHELL = ['/', '/css/theme.css', '/css/base.css', '/css/ui.css', '/css/views.css', '/js/app.js', '/js/boot.js', '/js/config.js', '/manifest.webmanifest', '/icons/icon.svg'];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(STATIC).then((c) => c.addAll(SHELL).catch(() => {})).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => !k.startsWith(V)).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

async function trim(name, max) { const c = await caches.open(name); const ks = await c.keys(); if (ks.length > max) await Promise.all(ks.slice(0, ks.length - max).map((k) => c.delete(k))); }

self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url); if (url.origin !== location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname === '/ws') return;
  if (url.pathname.startsWith('/uploads/')) {
    e.respondWith(caches.open(IMG).then(async (c) => { const hit = await c.match(req); if (hit) return hit; try { const r = await fetch(req); if (r.ok) { c.put(req, r.clone()); trim(IMG, 300); } return r; } catch { return new Response('', { status: 504 }); } }));
    return;
  }
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((r) => { caches.open(STATIC).then((c) => c.put('/', r.clone())); return r; }).catch(() => caches.match('/')));
    return;
  }
  e.respondWith(caches.open(STATIC).then(async (c) => {
    const hit = await c.match(req);
    const net = fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
