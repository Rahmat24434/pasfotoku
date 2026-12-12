// PasFotoku service worker: dibuat oleh _src/build.py dari _src/sw.template.js
const VERSI = '__VERSI__';
const CACHE_HALAMAN = 'pasfotoku-halaman-' + VERSI;
const CACHE_AI = 'pasfotoku-ai';
const INTI = __INTI__;
const AI = __AI__;

const lingkup = new URL(self.registration.scope);
const kunciAI = new Set(AI.map((u) => new URL(u, lingkup).href));

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_HALAMAN).then((c) => c.addAll(INTI.map((u) => new URL(u, lingkup).href))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) {
      if (k.startsWith('pasfotoku-halaman-') && k !== CACHE_HALAMAN) await caches.delete(k);
    }
    // buang bahan AI versi lama supaya penyimpanan tidak menumpuk
    const ai = await caches.open(CACHE_AI);
    for (const req of await ai.keys()) if (!kunciAI.has(req.url)) await ai.delete(req);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== lingkup.origin || !url.pathname.startsWith(lingkup.pathname)) return;

  // bahan AI: berversi di URL, jadi aman disimpan lama (ambil dari simpanan dulu)
  if (kunciAI.has(url.href)) {
    e.respondWith(caches.open(CACHE_AI).then(async (c) => {
      const ada = await c.match(req);
      if (ada) return ada;
      const res = await fetch(req);
      if (res.ok && res.status === 200) c.put(req, res.clone());
      return res;
    }));
    return;
  }

  // halaman: jaringan dulu, simpanan bila luring
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((res) => {
      if (res.ok) { const salin = res.clone(); caches.open(CACHE_HALAMAN).then((c) => c.put(req, salin)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match(new URL('./', lingkup).href))));
    return;
  }

  // aset lain: tampilkan simpanan, perbarui di belakang
  e.respondWith(caches.match(req).then((ada) => {
    const segar = fetch(req).then((res) => {
      if (res.ok && res.status === 200 && res.type === 'basic') { const salin = res.clone(); caches.open(CACHE_HALAMAN).then((c) => c.put(req, salin)); }
      return res;
    }).catch(() => ada);
    return ada || segar;
  }));
});
