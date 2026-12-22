/*
 * FengTools 轻量 Service Worker
 * - 只处理同源 GET 请求，不拦截非 GET、跨域、Range 与 /api/ 请求；
 * - HTML 导航请求：Network-First（在线优先，离线回退缓存 / index.html）；
 * - 静态构建产物（/assets/* 与常见静态扩展名）：Stale-While-Revalidate；
 * - 版本升级时在 activate 阶段清理旧的 `fengtools-static-*` 缓存。
 */
const CACHE_PREFIX = 'fengtools-static-';
const CACHE_VERSION = 'v1';
const CACHE_NAME = `${CACHE_PREFIX}${CACHE_VERSION}`;
const PRECACHE_URLS = ['/', '/index.html', '/manifest.webmanifest', '/favicon.svg'];

const STATIC_EXTENSION =
  /\.(?:js|mjs|css|svg|png|jpe?g|webp|avif|gif|ico|woff2?|ttf|otf|wasm|json|webmanifest)$/i;

function isStaticAsset(url) {
  return url.pathname.startsWith('/assets/') || STATIC_EXTENSION.test(url.pathname);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(PRECACHE_URLS.map((url) => cache.add(new Request(url, { cache: 'reload' })))),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (url.pathname === '/sw.js' || url.pathname.startsWith('/api/')) return;
  if (request.headers.has('range')) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request));
    return;
  }
  if (isStaticAsset(url)) {
    event.respondWith(staleWhileRevalidate(request, event));
  }
});

async function putInCache(cachePromise, request, response) {
  if (!response || !response.ok || response.type !== 'basic') return;
  try {
    const cache = await cachePromise;
    await cache.put(request, response.clone());
  } catch {
    /* 配额不足或请求不可缓存时静默忽略，不影响在线体验。 */
  }
}

async function networkFirst(request) {
  try {
    const response = await fetch(request);
    await putInCache(caches.open(CACHE_NAME), request, response);
    return response;
  } catch (error) {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;
    const fallback = (await cache.match('/index.html')) || (await cache.match('/'));
    if (fallback) return fallback;
    throw error;
  }
}

async function staleWhileRevalidate(request, event) {
  const cachePromise = caches.open(CACHE_NAME);
  const networkPromise = fetch(request)
    .then(async (response) => {
      await putInCache(cachePromise, request, response);
      return response;
    })
    .catch(() => undefined);

  // 命中缓存时立即返回，同时保持 SW 存活直到后台刷新完成。
  event.waitUntil(networkPromise);

  const cache = await cachePromise;
  const cached = await cache.match(request);
  if (cached) return cached;

  const fresh = await networkPromise;
  if (fresh) return fresh;
  return new Response('', { status: 504, statusText: 'Offline' });
}
