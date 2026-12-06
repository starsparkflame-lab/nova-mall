/* NovaMall 商城 Service Worker
 * 目标：装到手机桌面后能秒开；断网时仍能打开壳并提示网络异常。
 * 注意：业务接口（/api/**）一律走网络，不缓存，避免拿到过期数据。
 */
const CACHE = 'novamall-shell-v4';
const SHELL = [
  '/shop.html',
  '/assets/css/app.css',
  '/assets/icons/icon-192.png',
  '/assets/icons/icon-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(SHELL).catch(() => undefined))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  /* 接口与鉴权实时性要求高，直接放行 */
  if (url.pathname.startsWith('/api/')) return;

  /* 导航请求：先网络，失败回落到缓存的壳 */
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('/shop.html', copy)).catch(() => undefined);
          return res;
        })
        .catch(() => caches.match('/shop.html'))
    );
    return;
  }

  /* 静态资源：缓存优先，后台更新 */
  e.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res.ok && (url.pathname.endsWith('.js') || url.pathname.endsWith('.css')
          || url.pathname.endsWith('.png') || url.pathname.endsWith('.webmanifest'))) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => undefined);
        }
        return res;
      });
    })
  );
});
