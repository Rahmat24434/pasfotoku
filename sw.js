// PasFotoku service worker: dibuat oleh _src/build.py dari _src/sw.template.js
const VERSI = '9f577c2b78s';
const CACHE_HALAMAN = 'pasfotoku-halaman-' + VERSI;
const CACHE_AI = 'pasfotoku-ai';
const INTI = ["./", "assets/css/style.css?v=10364e7052", "assets/js/app.js?v=7c9debcd54", "assets/js/pdf.js?v=98799ceaf1", "assets/js/worker.js?v=7a3e2318f5", "assets/fonts/instrument-sans.woff2", "assets/img/favicon.svg", "manifest.webmanifest"];
const AI = ["assets/vendor/ort-1.31.1/ort-wasm-simd-threaded.wasm.gz", "assets/vendor/ort-1.31.1/ort.wasm.bundle.min.js", "assets/models/modnet-pasfoto.onnx?v=cfdf705f85", "assets/models/wajah.onnx?v=202e63a60d"];

const lingkup = new URL(self.registration.scope);

// Header isolasi lintas-origin: membuat AI boleh memakai beberapa utas (SharedArrayBuffer).
// Semua aset situs ini berasal dari origin yang sama, jadi kebijakan ini aman.
function isolasi(res) {
  if (!res || res.status === 0 || res.type === 'opaqueredirect' || res.type === 'error') return res;
  const h = new Headers(res.headers);
  h.set('Cross-Origin-Opener-Policy', 'same-origin');
  h.set('Cross-Origin-Embedder-Policy', 'require-corp');
  h.set('Cross-Origin-Resource-Policy', 'same-origin');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}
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
      if (ada) return isolasi(ada);
      const res = await fetch(req);
      if (res.ok && res.status === 200) c.put(req, res.clone());
      return isolasi(res);
    }));
    return;
  }

  // halaman: jaringan dulu, simpanan bila luring
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((res) => {
      if (res.ok) { const salin = res.clone(); caches.open(CACHE_HALAMAN).then((c) => c.put(req, salin)); }
      return isolasi(res);
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match(new URL('./', lingkup).href)).then(isolasi)));
    return;
  }

  // aset lain: tampilkan simpanan, perbarui di belakang
  e.respondWith(caches.match(req).then((ada) => {
    const segar = fetch(req).then((res) => {
      if (res.ok && res.status === 200 && res.type === 'basic') { const salin = res.clone(); caches.open(CACHE_HALAMAN).then((c) => c.put(req, salin)); }
      return res;
    }).catch(() => ada);
    return Promise.resolve(ada || segar).then(isolasi);
  }));
});
