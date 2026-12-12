// PasFotoku: pekerja AI yang berjalan di perangkat pengguna.
// - MODNet (Apache-2.0) memisahkan orang dari latar dan menghasilkan matte (tingkat transparansi per piksel).
// - UltraFace (MIT) mencari letak wajah untuk memotong pas foto secara otomatis.
// Foto tidak pernah dikirim ke server; semua hitungan terjadi di sini.
import * as ort from '../vendor/ort-1.31.1/ort.wasm.bundle.min.js';

let sesi = null;
let siap = null;

const kirim = (pesan, transfer) => self.postMessage(pesan, transfer || []);

async function unduh(berkas, tambah) {
  const res = await fetch(berkas.url);
  if (!res.ok) throw new Error('UNDUH_GAGAL:' + res.status);
  if (!res.body || !res.body.getReader) {
    const b = new Uint8Array(await res.arrayBuffer());
    tambah(b.length);
    return b;
  }
  const baca = res.body.getReader();
  const potong = [];
  let n = 0;
  for (;;) {
    const { done, value } = await baca.read();
    if (done) break;
    potong.push(value);
    n += value.length;
    tambah(value.length);
  }
  const hasil = new Uint8Array(n);
  let o = 0;
  for (const p of potong) { hasil.set(p, o); o += p.length; }
  return hasil;
}

async function bukaGzip(bytes) {
  if (typeof DecompressionStream === 'undefined') throw new Error('BROWSER_LAMA');
  const aliran = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(aliran).arrayBuffer());
}

async function mulai(berkas, utasDiminta) {
  const total = berkas.reduce((a, b) => a + b.size, 0);
  let didapat = 0;
  let terakhir = 0;
  const tambah = (n) => {
    didapat += n;
    const now = Date.now();
    if (now - terakhir > 120 || didapat >= total) {
      terakhir = now;
      kirim({ jenis: 'unduh', didapat: Math.min(didapat, total), total });
    }
  };
  const [wasmGz, matteBytes, wajahBytes] = await Promise.all(berkas.map((b) => unduh(b, tambah)));
  kirim({ jenis: 'tahap', tahap: 'siapkan' });
  ort.env.logLevel = 'error';
  const utas = self.crossOriginIsolated ? Math.max(1, Math.min(4, utasDiminta || 1)) : 1;
  ort.env.wasm.numThreads = utas;
  ort.env.wasm.wasmBinary = await bukaGzip(wasmGz);
  const opsi = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
  try {
    const matte = await ort.InferenceSession.create(matteBytes, opsi);
    const wajah = await ort.InferenceSession.create(wajahBytes, opsi);
    sesi = { matte, wajah, utas };
  } catch (err) {
    if (utas > 1) throw new Error('UTAS_GAGAL:' + ((err && err.message) || err));
    throw err;
  }
}

// ---------- deteksi wajah (UltraFace RFB-320, masukan 320x240 yang sudah diberi bingkai) ----------
function iou(a, b) {
  const x1 = Math.max(a.x1, b.x1), y1 = Math.max(a.y1, b.y1);
  const x2 = Math.min(a.x2, b.x2), y2 = Math.min(a.y2, b.y2);
  const irisan = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const luas = (k) => (k.x2 - k.x1) * (k.y2 - k.y1);
  return irisan / (luas(a) + luas(b) - irisan + 1e-9);
}

async function cariWajah(f) {
  const W = 320, H = 240, n = W * H;
  const x = new Float32Array(3 * n);
  const d = f.data;
  for (let i = 0, j = 0; i < n; i++, j += 4) {
    x[i] = (d[j] - 127) / 128;
    x[n + i] = (d[j + 1] - 127) / 128;
    x[2 * n + i] = (d[j + 2] - 127) / 128;
  }
  const r = await sesi.wajah.run({ input: new ort.Tensor('float32', x, [1, 3, H, W]) });
  const sk = r.scores.data, kt = r.boxes.data;
  const calon = [];
  for (let i = 0; i < sk.length / 2; i++) {
    const p = sk[2 * i + 1];
    if (p > 0.7) calon.push({ p, x1: kt[4 * i] * W, y1: kt[4 * i + 1] * H, x2: kt[4 * i + 2] * W, y2: kt[4 * i + 3] * H });
  }
  calon.sort((a, b) => b.p - a.p);
  const simpan = [];
  for (const c of calon) if (simpan.every((k) => iou(k, c) < 0.3)) simpan.push(c);
  return simpan.map((k) => ({
    p: k.p,
    x1: (k.x1 - f.padX) / f.skala, y1: (k.y1 - f.padY) / f.skala,
    x2: (k.x2 - f.padX) / f.skala, y2: (k.y2 - f.padY) / f.skala,
  }));
}

// ---------- pembersihan matte ----------
// Ambil satu bagian tubuh yang menyambung dengan wajah; buang benda lain yang ikut terdeteksi.
function labelKomponen(mask, w, h) {
  const label = new Int32Array(w * h);
  const antrean = new Int32Array(w * h);
  const ukuran = [0];
  let n = 0;
  for (let s = 0; s < w * h; s++) {
    if (!mask[s] || label[s]) continue;
    n++;
    let kepala = 0, ekor = 0, jumlah = 0;
    antrean[ekor++] = s;
    label[s] = n;
    while (kepala < ekor) {
      const p = antrean[kepala++];
      jumlah++;
      const x = p % w, y = (p - x) / w;
      if (x > 0 && mask[p - 1] && !label[p - 1]) { label[p - 1] = n; antrean[ekor++] = p - 1; }
      if (x < w - 1 && mask[p + 1] && !label[p + 1]) { label[p + 1] = n; antrean[ekor++] = p + 1; }
      if (y > 0 && mask[p - w] && !label[p - w]) { label[p - w] = n; antrean[ekor++] = p - w; }
      if (y < h - 1 && mask[p + w] && !label[p + w]) { label[p + w] = n; antrean[ekor++] = p + w; }
    }
    ukuran.push(jumlah);
  }
  return { label, ukuran, n };
}

function lebarkan(mask, w, h, r) {
  // pelebaran kotak (dua lintasan) agar tepi lembut di sekitar tubuh tetap ikut
  const tmp = new Uint8Array(w * h), out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    let hitung = 0;
    const baris = y * w;
    for (let x = -r; x < w; x++) {
      if (x + r < w && mask[baris + x + r]) hitung++;
      if (x - r - 1 >= 0 && mask[baris + x - r - 1]) hitung--;
      if (x >= 0) tmp[baris + x] = hitung > 0 ? 1 : 0;
    }
  }
  for (let x = 0; x < w; x++) {
    let hitung = 0;
    for (let y = -r; y < h; y++) {
      if (y + r < h && tmp[(y + r) * w + x]) hitung++;
      if (y - r - 1 >= 0 && tmp[(y - r - 1) * w + x]) hitung--;
      if (y >= 0) out[y * w + x] = hitung > 0 ? 1 : 0;
    }
  }
  return out;
}

function rapikanMatte(a, w, h, benih) {
  const n = w * h;
  const mask = new Uint8Array(n);
  for (let i = 0; i < n; i++) mask[i] = a[i] > 0.5 ? 1 : 0;
  const { label, ukuran, n: jumlah } = labelKomponen(mask, w, h);
  if (!jumlah) return null;
  let pilih = 0;
  if (benih) {
    // cari piksel berlabel terdekat dari titik tengah wajah
    const bx = Math.round(benih.x), by = Math.round(benih.y);
    for (let r = 0; r < Math.max(w, h) / 6 && !pilih; r += 2) {
      for (let dy = -r; dy <= r && !pilih; dy += Math.max(1, r)) {
        for (let dx = -r; dx <= r; dx++) {
          const x = bx + dx, y = by + dy;
          if (x >= 0 && y >= 0 && x < w && y < h && label[y * w + x]) { pilih = label[y * w + x]; break; }
        }
      }
    }
  }
  if (!pilih) {
    let terbesar = 0;
    for (let k = 1; k <= jumlah; k++) if (ukuran[k] > terbesar) { terbesar = ukuran[k]; pilih = k; }
  }
  const tetap = new Uint8Array(n);
  let minx = w, miny = h, maxx = -1, maxy = -1;
  for (let i = 0; i < n; i++) {
    if (label[i] !== pilih) continue;
    tetap[i] = 1;
    const x = i % w, y = (i - x) / w;
    if (x < minx) minx = x; if (x > maxx) maxx = x;
    if (y < miny) miny = y; if (y > maxy) maxy = y;
  }
  const luasTubuh = ukuran[pilih] / n;
  const lebar = lebarkan(tetap, w, h, 3);
  const b = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if (!lebar[i]) continue;
    // sedikit "levels" agar sisa kabut latar di tepi hilang
    const v = (a[i] - 0.03) / 0.94;
    b[i] = v <= 0 ? 0 : v >= 1 ? 1 : v;
  }
  return { a: b, tetap, kotak: { x1: minx, y1: miny, x2: maxx + 1, y2: maxy + 1 }, luasTubuh };
}

// puncak kepala: baris teratas tubuh di sekitar kolom tengah wajah
function puncakKepala(tetap, w, h, cx, setengah) {
  const x0 = Math.max(0, Math.floor(cx - setengah)), x1 = Math.min(w - 1, Math.ceil(cx + setengah));
  for (let y = 0; y < h; y++) {
    let hit = 0;
    for (let x = x0; x <= x1; x++) if (tetap[y * w + x]) hit++;
    if (hit >= Math.max(2, (x1 - x0 + 1) * 0.04)) return y;
  }
  return 0;
}

// Perkiraan wajah dari bentuk tubuh bila detektor wajah tidak menemukan apa-apa
function wajahDariTubuh(tetap, w, h, kotak) {
  const tinggi = kotak.y2 - kotak.y1;
  let lebarMaks = 0, jumlahCx = 0, n = 0;
  for (let y = kotak.y1; y < kotak.y1 + Math.max(4, tinggi * 0.2); y++) {
    let kiri = -1, kanan = -1;
    for (let x = kotak.x1; x < kotak.x2; x++) if (tetap[y * w + x]) { if (kiri < 0) kiri = x; kanan = x; }
    if (kiri < 0) continue;
    lebarMaks = Math.max(lebarMaks, kanan - kiri + 1);
    jumlahCx += (kiri + kanan) / 2;
    n++;
  }
  if (!n) return null;
  const cx = jumlahCx / n, lw = lebarMaks * 0.8;
  const atas = kotak.y1 + lebarMaks * 0.28;
  return { x1: cx - lw / 2, x2: cx + lw / 2, y1: atas, y2: atas + lebarMaks * 1.05, perkiraan: true };
}

// ---------- perbesar matte ke resolusi kerja (bilinear) ----------
function perbesar(a, aw, ah, W, H) {
  const out = new Uint8ClampedArray(W * H);
  const x0 = new Int32Array(W), x1 = new Int32Array(W), fx = new Float32Array(W);
  for (let x = 0; x < W; x++) {
    let u = (x + 0.5) * aw / W - 0.5;
    if (u < 0) u = 0;
    const i = Math.min(aw - 1, Math.floor(u));
    x0[x] = i; x1[x] = Math.min(aw - 1, i + 1); fx[x] = u - i;
  }
  for (let y = 0; y < H; y++) {
    let v = (y + 0.5) * ah / H - 0.5;
    if (v < 0) v = 0;
    const j = Math.min(ah - 1, Math.floor(v)), j1 = Math.min(ah - 1, j + 1), fy = v - j;
    const r0 = j * aw, r1 = j1 * aw, baris = y * W;
    for (let x = 0; x < W; x++) {
      const a0 = a[r0 + x0[x]] + (a[r0 + x1[x]] - a[r0 + x0[x]]) * fx[x];
      const a1 = a[r1 + x0[x]] + (a[r1 + x1[x]] - a[r1 + x0[x]]) * fx[x];
      out[baris + x] = (a0 + (a1 - a0) * fy) * 255 + 0.5;
    }
  }
  return out;
}

// ---------- bersihkan warna latar lama di tepi rambut ----------
function blurKotak(arr, w, h, r) {
  const tmp = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    let s = 0;
    const b = y * w;
    for (let x = -r; x < w; x++) {
      if (x + r < w) s += arr[b + x + r];
      if (x - r - 1 >= 0) s -= arr[b + x - r - 1];
      if (x >= 0) tmp[b + x] = s;
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let y = -r; y < h; y++) {
      if (y + r < h) s += tmp[(y + r) * w + x];
      if (y - r - 1 >= 0) s -= tmp[(y - r - 1) * w + x];
      if (y >= 0) arr[y * w + x] = s;
    }
  }
}

function rataBerbobot(rgba, W, H, s, sw, sh, bobot, r) {
  // rata-rata warna berbobot pada resolusi 1/s, lalu dihaluskan (dua lintasan blur kotak)
  const m = sw * sh;
  const R = new Float32Array(m), G = new Float32Array(m), B = new Float32Array(m), Wt = new Float32Array(m);
  let gR = 0, gG = 0, gB = 0, gW = 0;
  for (let y = 0; y < H; y++) {
    const ky = ((y / s) | 0) * sw;
    for (let x = 0; x < W; x++) {
      const i = y * W + x, w = bobot(i);
      if (w <= 0) continue;
      const j = i * 4, k = ky + ((x / s) | 0);
      R[k] += rgba[j] * w; G[k] += rgba[j + 1] * w; B[k] += rgba[j + 2] * w; Wt[k] += w;
      gR += rgba[j] * w; gG += rgba[j + 1] * w; gB += rgba[j + 2] * w; gW += w;
    }
  }
  if (gW < 1) return null;
  for (let lintas = 0; lintas < 2; lintas++) for (const arr of [R, G, B, Wt]) blurKotak(arr, sw, sh, r);
  const rR = gR / gW, rG = gG / gW, rB = gB / gW;
  for (let k = 0; k < m; k++) {
    if (Wt[k] > 0.5) { R[k] /= Wt[k]; G[k] /= Wt[k]; B[k] /= Wt[k]; } else { R[k] = rR; G[k] = rG; B[k] = rB; }
  }
  return [R, G, B];
}

function lepasWarnaLatar(rgba, alpha, W, H) {
  const s = Math.max(2, Math.round(Math.max(W, H) / 360));
  const sw = Math.ceil(W / s), sh = Math.ceil(H / s);
  // warna latar lama di sekitar setiap titik, dan warna rambut/kulit di dekatnya
  const latar = rataBerbobot(rgba, W, H, s, sw, sh, (i) => { const b = 1 - alpha[i] / 255, w = b * b; return w >= 0.01 ? w : 0; }, 4);
  if (!latar) return; // hampir tak ada latar
  const depan = rataBerbobot(rgba, W, H, s, sw, sh, (i) => { const a = alpha[i] / 255; return a > 0.6 ? a * a * a * a : 0; }, 3);
  const ambil = (arr, u, v) => {
    if (sw < 2 || sh < 2) return arr[0];
    u = Math.min(sw - 1, Math.max(0, u)); v = Math.min(sh - 1, Math.max(0, v));
    const i = Math.min(sw - 2, Math.floor(u)), j = Math.min(sh - 2, Math.floor(v));
    const fx = Math.min(1, u - i), fy = Math.min(1, v - j);
    const a = arr[j * sw + i] + (arr[j * sw + i + 1] - arr[j * sw + i]) * fx;
    const b = arr[(j + 1) * sw + i] + (arr[(j + 1) * sw + i + 1] - arr[(j + 1) * sw + i]) * fx;
    return a + (b - a) * fy;
  };
  // cincin luar: titik tepi yang berbatasan langsung dengan latar
  const latarMask = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) latarMask[i] = alpha[i] < 13 ? 1 : 0;
  const pinggir = lebarkan(latarMask, W, H, Math.max(2, Math.round(Math.max(W, H) / 400)));
  const [LR, LG, LB] = latar;
  for (let y = 0; y < H; y++) {
    const v = (y + 0.5) / s - 0.5;
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      let a8 = alpha[i];
      if (a8 <= 5 || a8 >= 250) continue;
      const u = (x + 0.5) / s - 0.5, j = i * 4;
      const bR = ambil(LR, u, v), bG = ambil(LG, u, v), bB = ambil(LB, u, v);
      const I0 = rgba[j], I1 = rgba[j + 1], I2 = rgba[j + 2];
      if (depan && pinggir[i]) {
        // titik yang warnanya lebih mirip latar lama daripada rambut: kurangi alfanya (hilangkan halo)
        const d0 = ambil(depan[0], u, v) - bR, d1 = ambil(depan[1], u, v) - bG, d2 = ambil(depan[2], u, v) - bB;
        const dd = d0 * d0 + d1 * d1 + d2 * d2;
        const yakin = Math.min(1, Math.max(0, (Math.sqrt(dd) - 25) / 50));
        if (yakin > 0) {
          const t = Math.min(1, Math.max(0, ((I0 - bR) * d0 + (I1 - bG) * d1 + (I2 - bB) * d2) / Math.max(dd, 1e-3)));
          const al = a8 / 255;
          const baru = Math.max(al * 0.35, al - yakin * Math.max(0, al - t));
          a8 = alpha[i] = Math.round(baru * 255);
          if (a8 <= 5) continue;
        }
      }
      const al = a8 / 255, den = Math.max(al, 0.15), sisa = 1 - al;
      rgba[j] = (I0 - sisa * bR) / den;
      rgba[j + 1] = (I1 - sisa * bG) / den;
      rgba[j + 2] = (I2 - sisa * bB) / den;
    }
  }
}

async function proses(p) {
  const { kerja, jaring, wajah: masukWajah } = p;
  const nw = jaring.w, nh = jaring.h, np = nw * nh, d = jaring.data;
  const x = new Float32Array(3 * np);
  for (let i = 0, j = 0; i < np; i++, j += 4) {
    x[i] = d[j] / 127.5 - 1;
    x[np + i] = d[j + 1] / 127.5 - 1;
    x[2 * np + i] = d[j + 2] / 127.5 - 1;
  }
  kirim({ jenis: 'tahap', tahap: 'pisah' });
  const t0 = performance.now();
  const keluar = await sesi.matte.run({ input: new ort.Tensor('float32', x, [1, 3, nh, nw]) });
  const mentah = keluar.output.data;
  const t1 = performance.now();

  const W = kerja.w, H = kerja.h;
  const daftar = await cariWajah(masukWajah);
  const t2 = performance.now();
  let wajah = null;
  if (daftar.length) {
    // wajah utama: besar, yakin, dan dekat tengah
    let skor = -1;
    for (const f of daftar) {
      const luas = (f.x2 - f.x1) * (f.y2 - f.y1);
      const tengah = 1 - 0.5 * Math.abs((f.x1 + f.x2) / 2 - W / 2) / (W / 2);
      const s = luas * f.p * tengah;
      if (s > skor) { skor = s; wajah = f; }
    }
  }
  const kx = nw / W, ky = nh / H;
  const benih = wajah ? { x: ((wajah.x1 + wajah.x2) / 2) * kx, y: ((wajah.y1 + wajah.y2) / 2) * ky } : null;
  const rapi = rapikanMatte(mentah, nw, nh, benih);
  if (!rapi || rapi.luasTubuh < 0.01) return { galat: 'TANPA_ORANG' };

  let wajahNet = wajah ? { x1: wajah.x1 * kx, y1: wajah.y1 * ky, x2: wajah.x2 * kx, y2: wajah.y2 * ky } : wajahDariTubuh(rapi.tetap, nw, nh, rapi.kotak);
  if (!wajahNet) return { galat: 'TANPA_ORANG' };
  const cxNet = (wajahNet.x1 + wajahNet.x2) / 2;
  const puncakNet = puncakKepala(rapi.tetap, nw, nh, cxNet, Math.max(3, (wajahNet.x2 - wajahNet.x1) * 0.5));

  const alpha = perbesar(rapi.a, nw, nh, W, H);
  const rgba = new Uint8ClampedArray(kerja.data.buffer);
  lepasWarnaLatar(rgba, alpha, W, H);
  for (let i = 0, j = 3; i < W * H; i++, j += 4) rgba[j] = alpha[i];

  const keKerja = (k) => ({ x1: k.x1 / kx, y1: k.y1 / ky, x2: k.x2 / kx, y2: k.y2 / ky });
  return {
    potongan: rgba, w: W, h: H,
    wajah: wajah ? { ...wajah } : { ...keKerja(wajahNet), perkiraan: true },
    jumlahWajah: daftar.length,
    puncak: puncakNet / ky,
    tubuh: keKerja(rapi.kotak),
    waktu: { utas: sesi.utas, matte: Math.round(t1 - t0), wajah: Math.round(t2 - t1), pasca: Math.round(performance.now() - t2) },
  };
}

self.onmessage = async (e) => {
  const { id, jenis } = e.data;
  try {
    if (jenis === 'mulai') {
      if (!siap) siap = mulai(e.data.berkas, e.data.utas);
      await siap;
      kirim({ id, jenis: 'selesai' });
    } else if (jenis === 'proses') {
      await siap;
      const h = await proses(e.data);
      if (h.galat) kirim({ id, jenis: 'galat', kode: h.galat });
      else kirim({ id, jenis: 'selesai', hasil: h }, [h.potongan.buffer]);
    }
  } catch (err) {
    if (jenis === 'mulai') siap = null;
    kirim({ id, jenis: 'galat', kode: String((err && err.message) || err) });
  }
};
