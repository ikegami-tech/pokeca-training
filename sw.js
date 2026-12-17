// ポケカ練習 のサービスワーカー（スマホでアプリとして使う・電波がないときも開けるようにする）
// アプリ本体：通信できるときは最新を取りにいき、できないときは保存しておいたものを使う
// カードの画像：一度表示したものを保存して、次から速く出す（数が多くなったら古いものから消す）
const VERSION = '20261217195644'
const SHELL = 'pokeca-shell-' + VERSION
const IMAGES = 'pokeca-images-v1'
const MAX_IMAGES = 400
const FILES = ['./', './index.html', './js/app.js', './css/style.css', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png']

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('pokeca-shell-') && k !== SHELL).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

async function networkFirst(req) {
  const cache = await caches.open(SHELL)
  try {
    const res = await fetch(req, { cache: 'no-cache' })
    if (res.ok) cache.put(req, res.clone())
    return res
  } catch {
    const hit = (await cache.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? await cache.match('./index.html') : undefined)
    if (hit) return hit
    throw new Error('offline')
  }
}
async function imageCache(req) {
  const cache = await caches.open(IMAGES)
  const hit = await cache.match(req)
  if (hit) return hit
  const res = await fetch(req)
  if (res.ok || res.type === 'opaque') {
    await cache.put(req, res.clone())
    const keys = await cache.keys()
    for (const k of keys.slice(0, Math.max(0, keys.length - MAX_IMAGES))) await cache.delete(k)
  }
  return res
}

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin === self.location.origin) {
    e.respondWith(networkFirst(req))
  } else if (req.destination === 'image' && /pokemon-card\.com$/.test(url.hostname)) {
    e.respondWith(imageCache(req).catch(() => fetch(req)))
  }
})
