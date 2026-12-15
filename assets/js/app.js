// PasFotoku: antarmuka alat ganti latar pas foto.
import { buatPdf } from './pdf.js?v=98799ceaf1';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const cfg = JSON.parse($('#cfg').textContent);

const WARNA = {
  merah: '#DB1514',
  biru: '#0090FF',
  'biru-tua': '#1B4F9C',
  putih: '#FFFFFF',
};
// kepala = tinggi kepala (puncak rambut sampai dagu) dibanding tinggi foto; atas = jarak puncak kepala ke tepi atas
const UKURAN = {
  '2x3': { w: 20, h: 30, kepala: 0.5, atas: 0.085 },
  '3x4': { w: 30, h: 40, kepala: 0.54, atas: 0.09 },
  '4x6': { w: 40, h: 60, kepala: 0.47, atas: 0.08 },
  '3,5x4,5': { w: 35, h: 45, kepala: 0.7, atas: 0.07 },
};
const LEMBAR = {
  '4R': { w: 101.6, h: 152.4, tepi: 3, jarak: 2, nama: '4R' },
  A4: { w: 210, h: 297, tepi: 10, jarak: 3, nama: 'A4' },
};
const DPI = 300;

const pxDari = (mm) => Math.round((mm / 25.4) * DPI);
const batas = (v, a, b) => Math.min(b, Math.max(a, v));
const angka = (n) => (Math.round(n * 10) / 10).toString().replace('.', ',');
const kb = (b) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${angka(b / 1024 / 1024)} MB`);
const kanvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

const S = {
  warna: WARNA.merah, namaWarna: 'merah', ukuran: '3x4', lain: { w: 30, h: 40, satuan: 'mm' },
  maksKB: 0, zoom: 1, dx: 0, dy: 0, asli: false, foto: null, lembar: '4R', jumlah: 0, mepet: false,
};

const alat = $('#alat');

// ---------------------------------------------------------------- pekerja AI
let pekerja = null, nomor = 0, siapAI = null, tanpaUtas = false, disentuh = false;
const tunggu = new Map();
function pekerjaAI() {
  if (!pekerja) {
    pekerja = new Worker(new URL(cfg.worker, document.baseURI), { type: 'module' });
    pekerja.onmessage = (e) => {
      const m = e.data;
      if (m.jenis === 'unduh') return tampilUnduh(m.didapat, m.total);
      if (m.jenis === 'tahap') return tampilTahap(m.tahap);
      const t = tunggu.get(m.id);
      if (!t) return;
      tunggu.delete(m.id);
      if (m.jenis === 'galat') t.gagal(m.kode); else t.beres(m.hasil);
    };
    pekerja.onerror = (e) => {
      e.preventDefault?.();
      for (const t of tunggu.values()) t.gagal('BROWSER_LAMA');
      tunggu.clear();
      pekerja = null;
      siapAI = null;
    };
  }
  return pekerja;
}
function minta(jenis, data = {}, transfer = []) {
  const id = ++nomor;
  return new Promise((beres, gagal) => {
    tunggu.set(id, { beres, gagal });
    pekerjaAI().postMessage({ id, jenis, ...data }, transfer);
  });
}
function siapkanAI() {
  if (!siapAI) {
    const berkas = cfg.berkas.map((b) => ({ url: new URL(b.url, document.baseURI).href, size: b.size }));
    const utas = tanpaUtas ? 1 : Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
    siapAI = minta('mulai', { berkas, utas }).catch((e) => {
      siapAI = null;
      if (!tanpaUtas && String(e).startsWith('UTAS_GAGAL')) {
        // multi-utas gagal di browser ini: ulangi dengan pekerja baru satu utas
        tanpaUtas = true;
        pekerja?.terminate();
        pekerja = null;
        return siapkanAI();
      }
      throw e;
    });
  }
  return siapAI;
}

// ---------------------------------------------------------------- alat
let el = {};
function mulaiAlat() {
  el = {
    berkas: $('#berkas'), kamera: $('#berkas-kamera'), pilih: $('#tombol-pilih'), ambil: $('#tombol-kamera'),
    bingkai: $('#bingkai'), kanvas: $('#pratinjau'), ket: $('#keterangan'), atur: $('#atur-posisi'),
    zoom: $('#zoom'), otomatis: $('#otomatis'), asli: $('#asli'), status: $('#status'), maju: $('#kemajuan'),
    unduh: $('#unduh'), unduhLembar: $('#unduh-lembar'), jumlah: $('#jumlah'), infoLembar: $('#info-lembar'),
    hasil: $('#hasil'), dukung: $('#dukung'), maksKB: $('#maks-kb'), warnaLain: $('#warna-lain'),
    ukuranLain: $('#ukuran-lain'), lebarLain: $('#lebar-lain'), tinggiLain: $('#tinggi-lain'), satuan: $('#satuan'),
  };
  const awalWarna = alat.dataset.warna || 'merah';
  const awalUkuran = alat.dataset.ukuran || '3x4';
  pilihWarna(awalWarna, false);
  pilihUkuran(awalUkuran, false);

  const niatPakai = () => { disentuh = true; siapkanAI().catch(() => {}); };
  el.pilih.addEventListener('pointerdown', niatPakai, { once: true });
  el.pilih.addEventListener('click', () => el.berkas.click());
  el.ambil?.addEventListener('pointerdown', niatPakai, { once: true });
  el.ambil?.addEventListener('click', () => el.kamera.click());
  el.berkas.addEventListener('change', () => { muatFoto(el.berkas.files[0]); el.berkas.value = ''; });
  el.kamera?.addEventListener('change', () => { muatFoto(el.kamera.files[0]); el.kamera.value = ''; });

  for (const r of $$('input[name="warna"]')) r.addEventListener('change', () => pilihWarna(r.value));
  el.warnaLain.addEventListener('input', () => pilihWarna('lain'));
  for (const r of $$('input[name="ukuran"]')) r.addEventListener('change', () => pilihUkuran(r.value));
  for (const i of [el.lebarLain, el.tinggiLain, el.satuan]) i.addEventListener('input', () => { bacaUkuranLain(); perbarui(); });
  el.maksKB.addEventListener('change', () => { S.maksKB = +el.maksKB.value || 0; });
  for (const r of $$('input[name="lembar"]')) r.addEventListener('change', () => { S.lembar = r.value; S.jumlah = 0; perbaruiLembar(); });
  el.jumlah.addEventListener('input', () => { S.jumlah = parseInt(el.jumlah.value, 10) || 0; perbaruiLembar(false); });

  el.zoom.addEventListener('input', () => { S.zoom = +el.zoom.value; gambarUlang(); });
  el.otomatis.addEventListener('click', () => { S.zoom = 1; S.dx = 0; S.dy = 0; el.zoom.value = 1; gambarUlang(); });
  el.asli.addEventListener('click', () => { S.asli = !S.asli; el.asli.setAttribute('aria-pressed', String(S.asli)); gambarUlang(); });
  el.unduh.addEventListener('click', () => jalankan(unduhPasFoto));
  el.unduhLembar.addEventListener('click', () => jalankan(unduhLembar));

  // seret-lepas dan tempel
  for (const target of [alat]) {
    target.addEventListener('dragover', (e) => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); alat.classList.add('seret'); } });
    target.addEventListener('dragleave', (e) => { if (e.target === alat || !alat.contains(e.relatedTarget)) alat.classList.remove('seret'); });
    target.addEventListener('drop', (e) => { e.preventDefault(); alat.classList.remove('seret'); const f = e.dataTransfer.files[0]; if (f) { siapkanAI().catch(() => {}); muatFoto(f); } });
  }
  window.addEventListener('paste', (e) => {
    const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith('image/'));
    if (f) { siapkanAI().catch(() => {}); muatFoto(f); }
  });

  pasangInteraksi();
  new ResizeObserver(() => ukurKanvas()).observe(el.bingkai);
  perbarui();
}

function pilihWarna(nama, gambar = true) {
  const r = $(`input[name="warna"][value="${nama}"]`);
  if (r) r.checked = true;
  if (nama === 'lain') {
    S.warna = el.warnaLain.value.toUpperCase();
    S.namaWarna = S.warna.slice(1);
    $('#titik-lain')?.style.setProperty('--c', S.warna);
  }
  else { S.warna = WARNA[nama] || WARNA.merah; S.namaWarna = nama; }
  el.bingkai.style.setProperty('--latar', S.warna);
  if (gambar) gambarUlang();
}

function bacaUkuranLain() {
  const n = (v) => parseFloat(String(v).replace(',', '.')) || 0;
  S.lain = { w: n(el.lebarLain.value), h: n(el.tinggiLain.value), satuan: el.satuan.value };
}

function pilihUkuran(nama, gambar = true) {
  const r = $(`input[name="ukuran"][value="${nama}"]`);
  if (r) r.checked = true;
  S.ukuran = nama;
  el.ukuranLain.hidden = nama !== 'lain';
  if (nama === 'lain') bacaUkuranLain();
  S.jumlah = 0;
  if (gambar) perbarui();
}

function ukuranAktif() {
  if (S.ukuran !== 'lain') {
    const u = UKURAN[S.ukuran];
    return { ...u, label: S.ukuran, px: { w: pxDari(u.w), h: pxDari(u.h) } };
  }
  const param = (r) => (r >= 0.72 ? { kepala: 0.54, atas: 0.09 } : { kepala: 0.48, atas: 0.08 });
  let { w, h, satuan } = S.lain;
  if (satuan === 'px') {
    w = Math.round(batas(w || 400, 60, 4000)); h = Math.round(batas(h || 600, 60, 4000));
    const mm = { w: (w / DPI) * 25.4, h: (h / DPI) * 25.4 };
    return { ...mm, ...param(w / h), px: { w, h }, label: `${w}x${h}px` };
  }
  w = batas(w || 30, 10, 150); h = batas(h || 40, 10, 200);
  return { w, h, ...param(w / h), px: { w: pxDari(w), h: pxDari(h) }, label: `${angka(w)}x${angka(h)}mm` };
}

function perbarui() {
  const uk = ukuranAktif();
  el.bingkai.style.setProperty('--rasio', `${uk.w} / ${uk.h}`);
  const mm = S.ukuran === 'lain' && S.lain.satuan === 'px' ? '' : `${angka(uk.w)} × ${angka(uk.h)} mm, `;
  el.ket.textContent = `${mm}${uk.px.w} × ${uk.px.h} piksel (300 dpi)`;
  perbaruiLembar();
  requestAnimationFrame(() => { ukurKanvas(); });
}

// ---------------------------------------------------------------- status
function status(teks, jenis = '') {
  el.status.textContent = teks;
  el.status.dataset.jenis = jenis;
}
function tampilUnduh(didapat, total) {
  el.maju.hidden = false;
  el.maju.max = total;
  el.maju.value = didapat;
  status(`Menyiapkan AI untuk pertama kali: ${angka(didapat / 1048576)} dari ${angka(total / 1048576)} MB. Berikutnya tidak perlu unduh lagi.`);
}
function tampilTahap(tahap) {
  if (tahap === 'siapkan') { el.maju.removeAttribute('value'); status('Menyalakan AI…'); }
  if (tahap === 'pisah') { el.maju.hidden = false; el.maju.removeAttribute('value'); status('Memisahkan latar dari foto…'); }
}
function sibuk(ya) {
  alat.classList.toggle('sibuk', ya);
  el.pilih.disabled = ya;
  if (el.ambil) el.ambil.disabled = ya;
  if (ya) { el.unduh.disabled = true; el.unduhLembar.disabled = true; }
  else { el.maju.hidden = true; el.unduh.disabled = !S.foto; perbaruiLembar(false); }
}
function pesanGalat(kode) {
  kode = String(kode || '');
  if (kode === 'TANPA_ORANG') return 'Orang di foto tidak terdeteksi. Pakai foto yang memperlihatkan wajah dan bahu dengan jelas.';
  if (kode === 'BROWSER_LAMA' || /wasm|webassembly|simd|module/i.test(kode)) return 'Browser ini belum bisa menjalankan AI di perangkat. Coba Chrome atau Safari versi terbaru.';
  if (/UNDUH_GAGAL|fetch|network|load/i.test(kode)) return 'Bahan AI gagal diunduh. Periksa koneksi internet, lalu pilih foto lagi.';
  return `Foto gagal diproses (${kode.slice(0, 80)}). Coba lagi atau pakai foto lain.`;
}

// ---------------------------------------------------------------- muat & proses foto
function bukaGambar(file) {
  return new Promise((beres, gagal) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); beres(img); };
    img.onerror = () => { URL.revokeObjectURL(url); gagal(new Error('decode')); };
    img.src = url;
  });
}

function kecilkan(sumber, sx, sy, sw, sh, w, h) {
  // perkecil bertahap (separuh demi separuh) agar hasil tetap tajam dan tidak bergerigi
  let f = sw / w, k = 0;
  while (f / 2 ** (k + 1) >= 1) k++;
  let cw = Math.round(w * 2 ** k), ch = Math.round(h * 2 ** k);
  let t = kanvas(cw, ch);
  let c = t.getContext('2d');
  c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
  gambarTerpotong(c, sumber, { x: sx, y: sy, w: sw, h: sh }, cw, ch);
  while (k-- > 0) {
    const nw = Math.max(1, Math.round(cw / 2)), nh = Math.max(1, Math.round(ch / 2));
    const u = kanvas(nw, nh);
    c = u.getContext('2d'); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    c.drawImage(t, 0, 0, nw, nh);
    t = u; cw = nw; ch = nh;
  }
  if (cw !== w || ch !== h) {
    const u = kanvas(w, h);
    c = u.getContext('2d'); c.imageSmoothingQuality = 'high';
    c.drawImage(t, 0, 0, w, h);
    t = u;
  }
  return t;
}

function gambarTerpotong(ctx, sumber, p, dw, dh) {
  const sx0 = Math.max(0, p.x), sy0 = Math.max(0, p.y);
  const sx1 = Math.min(sumber.width, p.x + p.w), sy1 = Math.min(sumber.height, p.y + p.h);
  if (sx1 <= sx0 || sy1 <= sy0) return;
  const kx = dw / p.w, ky = dh / p.h;
  ctx.drawImage(sumber, sx0, sy0, sx1 - sx0, sy1 - sy0, (sx0 - p.x) * kx, (sy0 - p.y) * ky, (sx1 - sx0) * kx, (sy1 - sy0) * ky);
}

async function muatFoto(file) {
  if (!file || alat.classList.contains('sibuk')) return;
  disentuh = true;
  if (file.type && !file.type.startsWith('image/')) return status('Pilih berkas gambar, misalnya JPG atau PNG.', 'galat');
  status('Membuka foto…');
  let img;
  try { img = await bukaGambar(file); }
  catch { return status('Foto ini tidak bisa dibuka di browser ini. Simpan ulang sebagai JPG lalu coba lagi. Di iPhone: Pengaturan, Kamera, Format, pilih Paling Kompatibel.', 'galat'); }
  const w0 = img.naturalWidth, h0 = img.naturalHeight;
  if (w0 < 160 || h0 < 160) return status('Foto terlalu kecil. Pakai foto minimal 300 piksel di sisi pendeknya.', 'galat');

  const sk = Math.min(1, 1600 / Math.max(w0, h0));
  const W = Math.round(w0 * sk), H = Math.round(h0 * sk);
  const asli = kanvas(W, H);
  const ac = asli.getContext('2d');
  ac.imageSmoothingQuality = 'high';
  ac.drawImage(img, 0, 0, W, H);

  let rw, rh;
  if (W >= H) { rh = 512; rw = Math.round((W / H) * 512); } else { rw = 512; rh = Math.round((H / W) * 512); }
  rw -= rw % 32; rh -= rh % 32;
  const jaring = kecilkan(asli, 0, 0, W, H, rw, rh).getContext('2d').getImageData(0, 0, rw, rh);

  const skW = Math.min(320 / W, 240 / H), lw = W * skW, lh = H * skW, padX = (320 - lw) / 2, padY = (240 - lh) / 2;
  const kw = kanvas(320, 240), wc = kw.getContext('2d');
  wc.fillStyle = 'rgb(127,127,127)'; wc.fillRect(0, 0, 320, 240);
  wc.drawImage(kecilkan(asli, 0, 0, W, H, Math.max(1, Math.round(lw)), Math.max(1, Math.round(lh))), padX, padY, lw, lh);
  const dataWajah = wc.getImageData(0, 0, 320, 240).data;
  const dataKerja = ac.getImageData(0, 0, W, H);

  sibuk(true);
  try {
    await siapkanAI();
    const h = await minta('proses', {
      kerja: { w: W, h: H, data: dataKerja.data },
      jaring: { w: rw, h: rh, data: jaring.data },
      wajah: { data: dataWajah, skala: skW, padX, padY },
    }, [dataKerja.data.buffer, jaring.data.buffer, dataWajah.buffer]);
    const potong = kanvas(W, H);
    potong.getContext('2d').putImageData(new ImageData(h.potongan, W, H), 0, 0);
    S.foto = { W, H, asli, potong, info: h };
    if (h.waktu) console.info(`PasFotoku: AI ${h.waktu.matte} ms, wajah ${h.waktu.wajah} ms, rapikan ${h.waktu.pasca} ms, ${h.waktu.utas} utas`);
    S.zoom = 1; S.dx = 0; S.dy = 0; S.asli = false;
    el.zoom.value = 1;
    el.asli.setAttribute('aria-pressed', 'false');
    alat.classList.add('ada-foto');
    el.atur.hidden = false;
    el.pilih.textContent = 'Ganti foto';
    ukurKanvas();
    let pesan = 'Selesai. Geser foto atau ubah perbesaran bila perlu, lalu unduh.';
    if (h.wajah.perkiraan) pesan = 'Selesai, tetapi wajah tidak terdeteksi otomatis. Geser dan perbesar foto sampai kepala pas di bingkai.';
    else if (h.jumlahWajah > 1) pesan = 'Ada lebih dari satu wajah di foto. Yang paling besar dipakai; geser bila kurang pas.';
    if (S.mepet) pesan += ' Bagian bawah foto terlalu mepet; foto yang memperlihatkan bahu akan lebih rapi.';
    status(pesan, 'ok');
  } catch (kode) {
    status(pesanGalat(kode), 'galat');
  } finally {
    sibuk(false);
  }
}

// ---------------------------------------------------------------- potong & gambar
function potongOtomatis() {
  const { info, H } = S.foto;
  const uk = ukuranAktif();
  const w = info.wajah;
  const puncak = Math.min(info.puncak, w.y1);
  const tinggiKepala = Math.max(w.y2 - puncak, (w.y2 - w.y1) * 1.15);
  let h = tinggiKepala / uk.kepala;
  let atas = puncak - uk.atas * h;
  S.mepet = false;
  if (atas + h > H) {
    const h2 = (H - puncak) / (1 - uk.atas);
    if (h2 >= tinggiKepala / 0.8) { h = h2; atas = puncak - uk.atas * h; } else S.mepet = true;
  }
  return { cx: (w.x1 + w.x2) / 2, cy: atas + h / 2, h, rasio: uk.w / uk.h };
}
function potonganAktif() {
  const o = potongOtomatis();
  const h = o.h / S.zoom, w = h * o.rasio;
  return { x: o.cx + S.dx - w / 2, y: o.cy + S.dy - h / 2, w, h };
}

function gambarHasil(ctx, w, h, asli = false) {
  ctx.fillStyle = asli ? '#FFFFFF' : S.warna;
  ctx.fillRect(0, 0, w, h);
  const p = potonganAktif();
  const sumber = asli ? S.foto.asli : S.foto.potong;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (p.w / w < 2) gambarTerpotong(ctx, sumber, p, w, h);
  else ctx.drawImage(kecilkan(sumber, p.x, p.y, p.w, p.h, w, h), 0, 0);
}

let jadwal = 0;
function gambarUlang() {
  if (jadwal) return;
  jadwal = requestAnimationFrame(() => {
    jadwal = 0;
    if (!S.foto) return;
    const c = el.kanvas;
    gambarHasil(c.getContext('2d'), c.width, c.height, S.asli);
  });
}
function ukurKanvas() {
  if (!el.kanvas) return;
  const r = el.bingkai.getBoundingClientRect();
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
  if (el.kanvas.width !== w || el.kanvas.height !== h) { el.kanvas.width = w; el.kanvas.height = h; }
  gambarUlang();
}

function pasangInteraksi() {
  const c = el.kanvas;
  const titik = new Map();
  let awal = null;
  const mulaiGeser = () => {
    const [a, b] = [...titik.values()];
    if (titik.size === 1) awal = { x: a.x, y: a.y, dx: S.dx, dy: S.dy, skala: potonganAktif().w / c.clientWidth };
    else if (titik.size === 2) awal = { jarak: Math.hypot(a.x - b.x, a.y - b.y) || 1, zoom: S.zoom };
  };
  c.addEventListener('pointerdown', (e) => {
    if (!S.foto) return;
    c.setPointerCapture(e.pointerId);
    titik.set(e.pointerId, { x: e.clientX, y: e.clientY });
    mulaiGeser();
  });
  c.addEventListener('pointermove', (e) => {
    if (!titik.has(e.pointerId) || !awal) return;
    titik.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (titik.size === 1 && awal.skala) {
      S.dx = awal.dx - (e.clientX - awal.x) * awal.skala;
      S.dy = awal.dy - (e.clientY - awal.y) * awal.skala;
    } else if (titik.size === 2 && awal.jarak) {
      const [a, b] = [...titik.values()];
      S.zoom = batas(awal.zoom * (Math.hypot(a.x - b.x, a.y - b.y) / awal.jarak), 0.5, 2.5);
      el.zoom.value = S.zoom;
    }
    gambarUlang();
  });
  const lepas = (e) => { titik.delete(e.pointerId); awal = null; if (titik.size) mulaiGeser(); };
  c.addEventListener('pointerup', lepas);
  c.addEventListener('pointercancel', lepas);
  c.addEventListener('keydown', (e) => {
    if (!S.foto) return;
    const p = potonganAktif(), langkah = e.shiftKey ? 0.1 : 0.02;
    const aksi = {
      ArrowLeft: () => { S.dx += p.w * langkah; }, ArrowRight: () => { S.dx -= p.w * langkah; },
      ArrowUp: () => { S.dy += p.h * langkah; }, ArrowDown: () => { S.dy -= p.h * langkah; },
      '+': () => { S.zoom = batas(S.zoom + 0.05, 0.5, 2.5); }, '=': () => { S.zoom = batas(S.zoom + 0.05, 0.5, 2.5); },
      '-': () => { S.zoom = batas(S.zoom - 0.05, 0.5, 2.5); }, '0': () => { S.zoom = 1; S.dx = 0; S.dy = 0; },
    }[e.key];
    if (!aksi) return;
    e.preventDefault();
    aksi();
    el.zoom.value = S.zoom;
    gambarUlang();
  });
}

// ---------------------------------------------------------------- simpan
async function keJpeg(c, q, dpi = DPI) {
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', q));
  const b = new Uint8Array(await blob.arrayBuffer());
  const d = Math.max(1, Math.min(65535, Math.round(dpi)));
  if (b[2] === 0xff && b[3] === 0xe0 && b[6] === 0x4a && b[7] === 0x46 && b[8] === 0x49 && b[9] === 0x46 && b[10] === 0) {
    b[13] = 1; b[14] = d >> 8; b[15] = d & 255; b[16] = d >> 8; b[17] = d & 255;
    return new Blob([b], { type: 'image/jpeg' });
  }
  // tidak ada penanda JFIF: sisipkan supaya aplikasi cetak tahu ukuran fisiknya
  const app0 = new Uint8Array([0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 1, d >> 8, d & 255, d >> 8, d & 255, 0, 0]);
  return new Blob([b.subarray(0, 2), app0, b.subarray(2)], { type: 'image/jpeg' });
}

async function jpegBerbatas(c, maksKB) {
  const batasB = maksKB * 1024;
  const pertama = await keJpeg(c, 0.92);
  if (!maksKB || pertama.size <= batasB) return { blob: pertama, w: c.width, h: c.height };
  let lo = 0.4, hi = 0.92, terbaik = null;
  for (let i = 0; i < 7; i++) {
    const q = (lo + hi) / 2, b = await keJpeg(c, q);
    if (b.size <= batasB) { terbaik = b; lo = q; } else hi = q;
  }
  if (terbaik) return { blob: terbaik, w: c.width, h: c.height };
  for (let s = 0.85; s > 0.15; s *= 0.85) {
    const w = Math.round(c.width * s), h = Math.round(c.height * s);
    const k = kanvas(w, h), kc = k.getContext('2d');
    kc.imageSmoothingQuality = 'high';
    kc.drawImage(c, 0, 0, w, h);
    const b = await keJpeg(k, 0.75, DPI * s);
    if (b.size <= batasB) return { blob: b, w, h, kecil: true };
  }
  return null;
}

function simpanBerkas(blob, nama) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = nama;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
const namaBerkas = (uk) => `pasfoto-${uk.label.replace(/,/g, '.')}-${S.namaWarna}`;

async function jalankan(fn) {
  if (!S.foto) return;
  el.unduh.disabled = true; el.unduhLembar.disabled = true;
  try { await fn(); } catch (e) { status('Gagal membuat berkas: ' + (e.message || e), 'galat'); }
  finally { el.unduh.disabled = false; perbaruiLembar(false); }
}

function fotoUkuranAsli() {
  const uk = ukuranAktif();
  const c = kanvas(uk.px.w, uk.px.h);
  gambarHasil(c.getContext('2d'), c.width, c.height);
  return { c, uk };
}

async function unduhPasFoto() {
  const { c, uk } = fotoUkuranAsli();
  const h = await jpegBerbatas(c, S.maksKB);
  if (!h) return status(`Batas ${S.maksKB} KB terlalu kecil untuk foto ini. Pilih batas yang lebih besar.`, 'galat');
  const nama = namaBerkas(uk) + '.jpg';
  simpanBerkas(h.blob, nama);
  el.hasil.textContent = `Tersimpan: ${nama} (${kb(h.blob.size)}, ${h.w} × ${h.h} piksel${h.kecil ? ', diperkecil agar muat batas ukuran' : ''}).`;
  tampilDukung();
}

function tataLetak(namaLembar, uk) {
  const L = LEMBAR[namaLembar];
  const kol = Math.max(0, Math.floor((L.w - 2 * L.tepi + L.jarak) / (uk.w + L.jarak)));
  const bar = Math.max(0, Math.floor((L.h - 2 * L.tepi + L.jarak) / (uk.h + L.jarak)));
  const isiW = kol * uk.w + (kol - 1) * L.jarak, isiH = bar * uk.h + (bar - 1) * L.jarak;
  const x0 = (L.w - isiW) / 2, y0 = (L.h - isiH) / 2;
  return {
    L, kol, bar, maks: kol * bar,
    posisi: (i) => ({ x: x0 + (i % kol) * (uk.w + L.jarak), y: y0 + Math.floor(i / kol) * (uk.h + L.jarak), w: uk.w, h: uk.h }),
  };
}

function perbaruiLembar(ubahJumlah = true) {
  if (!el.jumlah) return;
  const uk = ukuranAktif();
  const t = tataLetak(S.lembar, uk);
  if (!t.maks) {
    el.infoLembar.textContent = `Ukuran ini terlalu besar untuk kertas ${t.L.nama}.`;
    el.jumlah.disabled = true; el.unduhLembar.disabled = true;
    return;
  }
  el.jumlah.disabled = false;
  el.jumlah.max = t.maks;
  if (ubahJumlah || !S.jumlah) S.jumlah = t.maks;
  S.jumlah = batas(S.jumlah, 1, t.maks);
  if (ubahJumlah || document.activeElement !== el.jumlah) el.jumlah.value = S.jumlah;
  el.infoLembar.textContent = `Kertas ${t.L.nama} muat ${t.maks} foto ${uk.label.replace(/px|mm$/, '')}.`;
  el.unduhLembar.disabled = !S.foto || alat.classList.contains('sibuk');
}

async function unduhLembar() {
  const { c, uk } = fotoUkuranAsli();
  const t = tataLetak(S.lembar, uk);
  const n = batas(S.jumlah || t.maks, 1, t.maks);
  const dasar = `lembar-${namaBerkas(uk)}-${t.L.nama}`;
  if (S.lembar === '4R') {
    const W = 1200, H = 1800, k = W / t.L.w;
    const lembar = kanvas(W, H), lc = lembar.getContext('2d');
    lc.fillStyle = '#FFFFFF'; lc.fillRect(0, 0, W, H);
    lc.imageSmoothingQuality = 'high';
    lc.strokeStyle = '#B9BEC6'; lc.lineWidth = 1;
    for (let i = 0; i < n; i++) {
      const p = t.posisi(i);
      const x = Math.round(p.x * k), y = Math.round(p.y * k), w = Math.round(p.w * k), h = Math.round(p.h * k);
      lc.drawImage(c, x, y, w, h);
      lc.strokeRect(x - 0.5, y - 0.5, w + 1, h + 1);
    }
    const blob = await keJpeg(lembar, 0.93);
    simpanBerkas(blob, dasar + '.jpg');
    el.hasil.textContent = `Tersimpan: ${dasar}.jpg berisi ${n} foto (${kb(blob.size)}). Cetak sebagai foto 4R tanpa diperbesar atau dipotong.`;
  } else {
    const jpeg = new Uint8Array(await (await keJpeg(c, 0.93)).arrayBuffer());
    const kotak = Array.from({ length: n }, (_, i) => t.posisi(i));
    const pdf = buatPdf({
      jpeg, lebarPx: c.width, tinggiPx: c.height, halamanMm: { w: t.L.w, h: t.L.h }, kotakMm: kotak,
      catatan: `PasFotoku - ${n} foto ${uk.label.replace(',', '.')} - cetak dengan skala 100% (ukuran sebenarnya), lalu potong di garis abu-abu.`,
    });
    const blob = new Blob([pdf], { type: 'application/pdf' });
    simpanBerkas(blob, dasar + '.pdf');
    el.hasil.textContent = `Tersimpan: ${dasar}.pdf berisi ${n} foto (${kb(blob.size)}). Saat mencetak, pilih skala 100% atau ukuran sebenarnya.`;
  }
  tampilDukung();
}

function tampilDukung() {
  if (el.dukung) el.dukung.hidden = false;
}

// ---------------------------------------------------------------- warna menurut tahun lahir (KTP/KIA)
function kalkulatorTahun() {
  for (const kotak of $$('[data-tahun]')) {
    const input = $('input', kotak), keluaran = $('output', kotak), tombol = $('button', kotak);
    input.addEventListener('input', () => {
      const t = parseInt(input.value, 10);
      if (!(t >= 1900 && t <= 2100)) { keluaran.textContent = ''; tombol.hidden = true; return; }
      const ganjil = t % 2 === 1;
      keluaran.textContent = ganjil ? `${t} tahun ganjil, jadi latarnya merah.` : `${t} tahun genap, jadi latarnya biru.`;
      tombol.dataset.warna = ganjil ? 'merah' : 'biru';
      tombol.textContent = ganjil ? 'Pakai latar merah' : 'Pakai latar biru';
      tombol.hidden = !alat;
    });
    tombol.addEventListener('click', () => {
      pilihWarna(tombol.dataset.warna);
      alat.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    });
  }
}

// ---------------------------------------------------------------- mulai (di akhir agar semua deklarasi sudah siap)
if (alat) mulaiAlat();
kalkulatorTahun();
if ('serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => {
    // Kunjungan pertama belum terisolasi. Begitu service worker mengambil alih, muat ulang sekali
    // agar AI bisa memakai beberapa utas, asalkan pengguna belum mulai memakai alat.
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!alat || window.crossOriginIsolated || disentuh || S.foto) return;
      try { if (sessionStorage.getItem('pasfotoku-isolasi')) return; sessionStorage.setItem('pasfotoku-isolasi', '1'); } catch { return; }
      location.reload();
    });
    navigator.serviceWorker.register(cfg.sw).catch(() => {});
  });
}

// Statistik kunjungan anonim (GoatCounter, tanpa cookie, tanpa isian). Kodenya: /alatku/assets/stat.js
;(function () { try { if (location.hostname === 'rahmat24434.github.io' && !window.__rStatMuat) { window.__rStatMuat = 1; var s = document.createElement('script'); s.src = '/alatku/assets/stat.js?v=1'; s.async = true; (document.head || document.documentElement).appendChild(s); } } catch (e) { /* abaikan */ } })();
