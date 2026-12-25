'use strict';
/* ほしなわ：ファイルを端末にためておく係。電波がなくても遊べるようにする。
   つながるときは、いつも新しいファイルを取りにいく（直したものがすぐ反映される）。
   つながらないとき・おそいときだけ、ためてあるものを使う。 */
const SHELL = 'hoshinawa-shell-v1';
const FONTS = 'hoshinawa-fonts-v1';
const CORE = [
  './', 'index.html', 'manifest.webmanifest',
  'js/audio.js', 'js/sim.js', 'js/draw.js', 'js/main.js',
  'icons/favicon-48.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== SHELL && k !== FONTS).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) e.respondWith(networkFirst(req));
  else if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') e.respondWith(cacheFirst(req));
});

async function networkFirst(req) {
  const cache = await caches.open(SHELL);
  const net = fetch(req.url, { cache: 'no-cache' }).then(res => {
    if (res && res.redirected) res = new Response(res.body, { status: res.status, statusText: res.statusText, headers: res.headers });   // 転送された返事は、そのままだとページ移動に使えない
    if (res && res.ok) cache.put(req.url, res.clone());
    return res;
  });
  const slow = new Promise((_, reject) => setTimeout(() => reject(new Error('slow')), 4000));
  try {
    return await Promise.race([net, slow]);
  } catch (err) {
    net.catch(() => {});
    const hit = await cache.match(req.url, { ignoreSearch: true }) || (req.mode === 'navigate' ? await cache.match('./') : undefined);
    if (hit) return hit;
    return net;
  }
}
async function cacheFirst(req) {
  const cache = await caches.open(FONTS);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
  return res;
}
