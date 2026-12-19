// Service Worker: يعمل التطبيق بدون إنترنت
const CACHE = 'sijil-v20';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/store.js', 'js/util.js', 'js/exports.js', 'js/config.js', 'js/school.js', 'js/phones.js',
  'fonts/tajawal-ar-400.woff2', 'fonts/tajawal-ar-700.woff2', 'fonts/tajawal-la-400.woff2', 'fonts/tajawal-la-700.woff2',
  'fonts/plex-ar-400.woff2', 'fonts/plex-ar-500.woff2', 'fonts/plex-ar-600.woff2', 'fonts/plex-la-400.woff2', 'fonts/plex-la-500.woff2', 'fonts/plex-la-600.woff2',
  'icons/icon-192.png', 'icons/icon-512.png'
];
const LAZY = ['vendor/xlsx.full.min.js', 'vendor/html2pdf.bundle.min.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => {
    caches.open(CACHE).then(c => c.addAll(LAZY)).catch(() => {});
    return self.skipWaiting();
  }));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const fbLib = url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/');
  if (!sameOrigin && !fbLib) return; // طلبات Firestore والمصادقة لا تُخزَّن
  if (fbLib) { // مكتبات Firebase بإصدار ثابت: من الذاكرة أولاً
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => { const cp = res.clone(); caches.open(CACHE).then(c => c.put(req, cp)); return res; })));
    return;
  }
  // ملفات التطبيق: الشبكة أولاً (لتصل التحديثات) ثم الذاكرة عند انقطاع الاتصال
  e.respondWith(fetch(req).then(res => {
    if (res.ok) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(req, cp)); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || (req.mode === 'navigate' ? caches.match('index.html') : undefined))));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(cs => cs[0] ? cs[0].focus() : self.clients.openWindow('./')));
});
