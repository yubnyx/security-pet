// 페이지는 항상 새로 받고, 오프라인이면 마지막으로 본 것을 보여 준다. 아이콘과 글꼴은 저장해 둔다.
const CACHE = 'daily-2'; // 저장하는 파일 목록을 바꾸면 숫자를 올린다. 옛 캐시는 activate에서 지운다
const FONTS = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(['./', 'manifest.webmanifest', 'img/icon-192.png'])).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('daily-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), own = u.origin === location.origin;
  if (e.request.method !== 'GET' || !(own || FONTS.includes(u.host))) return;
  const save = r => { if (r.ok || r.type === 'opaque') { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); } return r; };
  e.respondWith(e.request.mode === 'navigate'
    ? fetch(e.request).then(save).catch(() => caches.match(e.request).then(r => r || caches.match('./')))
    : caches.match(e.request).then(r => r || fetch(e.request).then(save)));
});
