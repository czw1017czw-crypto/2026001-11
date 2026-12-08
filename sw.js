/* 体育查课助手 Service Worker
   职责：
   1) 离线外壳：缓存页面本身，断网也能打开看课表；
   2) 云端数据【不缓存】——始终走实时同步，联网即最新；
   3) 导航请求强制 no-store，绕开浏览器/微信 webview 的 HTTP 缓存，保证「打开就是最新版」。 */

const CACHE = 'wzty-chake-v3';
const SHELL = ['.', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];

/* 安装：预缓存外壳 */
self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

/* 激活：清掉旧版本缓存 */
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

/* 拦截请求 */
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  /* 云端 API 请求（含 /.cloud/）绝不缓存、绝不干预，直连 */
  if (url.pathname.indexOf('/.cloud/') === 0 || url.pathname.indexOf('/rest/') === 0) {
    return;
  }

  /* 导航请求（打开页面）：强制 no-store 拿最新，失败再回退缓存外壳 */
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req, { cache: 'no-store' })
        .then((res) => {
          const clone = res.clone();
          caches.open(CACHE).then((c) => c.put('.', clone));
          return res;
        })
        .catch(() => caches.match('.').then((r) => r || caches.match('index.html')))
    );
    return;
  }

  /* 静态资源（图标/manifest/sw 自身）：缓存优先，后台更新 */
  e.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req, { cache: 'no-store' })
        .then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(CACHE).then((c) => c.put(req, clone));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
