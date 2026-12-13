/* يخزّن ملفات الواجهة الثابتة فقط للتثبيت والتشغيل السريع.
   لا يخزّن أي طلب إلى Supabase أو أي بيانات مالية/عملاء (الطلبات الخارجية لا يعترضها إطلاقاً). */
const V = 'gl-pos-v1';
const STATIC = [
  './', 'index.html', 'cashier.html', 'admin.html', 'reports.html', 'manifest.json',
  'css/base.css', 'css/cashier.css', 'css/admin.css',
  'js/core.js', 'js/barcode.js', 'js/login.js', 'js/cashier.js', 'js/admin.js', 'js/reports.js',
  'fonts/gl-regular.woff', 'fonts/gl-bold.woff', 'assets/logo.png',
  'assets/icons/icon-192.png', 'assets/icons/icon-512.png', 'assets/icons/apple-touch-icon.png',
  'assets/img/header-car.jpg', 'assets/img/svc-regular.jpg', 'assets/img/svc-wax.jpg',
  'assets/img/svc-nano.jpg', 'assets/img/svc-shampoo.jpg', 'assets/img/svc-interior.jpg'
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => Promise.all(STATIC.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;           // Supabase وCDN: مباشرة من الشبكة
  if (u.pathname.includes('supabase-config') || u.pathname.includes('/sql/')) return; // دائماً من الشبكة
  if (r.mode === 'navigate' || r.destination === 'script' || r.destination === 'style') {
    e.respondWith(fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); } return res; }).catch(() => caches.match(r)));
    return;
  }
  e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); } return res; })));
});
