#!/usr/bin/env python3
"""Membangun situs statis PasFotoku (GitHub Pages: urusanku.id/pasfotoku/).

Jalankan dari akar repo:  python3 _src/build.py
Halaman dibuat dari daftar HALAMAN di bawah; aset diberi nomor versi dari isi berkasnya.
"""
import hashlib, html, json, os, re, datetime

AKAR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITUS = "https://urusanku.id/pasfotoku/"
SAWERIA = "https://saweria.co/raditsalju"
HARI_INI = datetime.date.today().isoformat()
ORT = "assets/vendor/ort-1.31.1"

SAUDARA = [
    ("https://urusanku.id/alatku/", "Alatku", "Kompres PDF dan foto, ubah ukuran gambar"),
    ("https://urusanku.id/cvku/", "CVku", "Buat CV ATS dan surat lamaran"),
    ("https://urusanku.id/siapcpns/", "SiapCPNS", "Latihan soal dan simulasi CAT"),
    ("https://urusanku.id/hitungku/", "Hitungku", "Kalkulator gaji, PPh 21, dan THR"),
    ("https://urusanku.id/psikotesku/", "Psikotesku", "Latihan psikotes Kraepelin dan Pauli"),
    ("https://urusanku.id/suratku/", "Suratku", "Surat izin, nota dinas, dan kuitansi"),
    ("https://urusanku.id/tanahku/", "Tanahku", "Hitung luas tanah dan satuan daerah"),
    ("https://urusanku.id/pangkatku/", "Pangkatku", "Angka kredit, kenaikan pangkat, dan pensiun PNS"),
    ("https://urusanku.id/bendaharaku/", "Bendaharaku", "Hitung pajak belanja dan honorarium"),
]


def baca(p, mode="r"):
    with open(os.path.join(AKAR, p), mode) as f:
        return f.read()


def tulis(p, isi):
    full = os.path.join(AKAR, p)
    os.makedirs(os.path.dirname(full) or AKAR, exist_ok=True)
    with open(full, "wb" if isinstance(isi, bytes) else "w", encoding=None if isinstance(isi, bytes) else "utf-8") as f:
        f.write(isi)


def sidik(p):
    return hashlib.sha1(baca(p, "rb")).hexdigest()[:10]


# ---------------------------------------------------------------- versi aset
V_PDF = sidik("assets/js/pdf.js")
app = baca("assets/js/app.js")
app = re.sub(r"from './pdf\.js(\?v=[0-9a-f]+)?'", f"from './pdf.js?v={V_PDF}'", app)
tulis("assets/js/app.js", app)
V = {
    "css": sidik("assets/css/style.css"),
    "app": sidik("assets/js/app.js"),
    "pdf": V_PDF,
    "worker": sidik("assets/js/worker.js"),
    "matte": sidik("assets/models/modnet-pasfoto.onnx"),
    "wajah": sidik("assets/models/wajah.onnx"),
}
UKURAN_BERKAS = {
    "wasm": os.path.getsize(os.path.join(AKAR, ORT, "ort-wasm-simd-threaded.wasm.gz")),
    "matte": os.path.getsize(os.path.join(AKAR, "assets/models/modnet-pasfoto.onnx")),
    "wajah": os.path.getsize(os.path.join(AKAR, "assets/models/wajah.onnx")),
}
VERSI_SITUS = hashlib.sha1(json.dumps(V, sort_keys=True).encode()).hexdigest()[:10]
UNDUH_AI_MB = round(sum(UKURAN_BERKAS.values()) / 1048576)

# ---------------------------------------------------------------- hitungan ukuran (sama dengan app.js)
DPI = 300
UKURAN = [
    ("2x3", 20, 30), ("3x4", 30, 40), ("4x6", 40, 60), ("3,5x4,5", 35, 45), ("5x5", 50.8, 50.8),
]
LEMBAR = {"4R": (101.6, 152.4, 3, 2), "A4": (210, 297, 10, 3)}


def px(mm, dpi=DPI):
    return round(mm / 25.4 * dpi)


def muat(lembar, w, h):
    L, T, tepi, jarak = LEMBAR[lembar]
    kol = int((L - 2 * tepi + jarak) // (w + jarak))
    bar = int((T - 2 * tepi + jarak) // (h + jarak))
    return max(0, kol) * max(0, bar)


def inci(mm):
    return f"{mm / 25.4:.2f}".replace(".", ",")


def koma(x):
    s = f"{x:.1f}".rstrip("0").rstrip(".")
    return s.replace(".", ",")


# ---------------------------------------------------------------- potongan HTML
LOGO = ('<svg viewBox="0 0 30 38" aria-hidden="true"><rect x="7" y="0" width="23" height="30" rx="2.5" fill="#0090FF"/>'
        '<rect x="0" y="8" width="23" height="30" rx="2.5" fill="#DB1514"/><circle cx="11.5" cy="19.5" r="5" fill="#fff"/>'
        '<path d="M2.6 38c.4-5.6 4.2-9 8.9-9s8.5 3.4 8.9 9z" fill="#fff"/></svg>')
KUNCI = ('<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="4" y="9" width="12" height="9" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/>'
         '<path d="M6.5 9V6.5a3.5 3.5 0 0 1 7 0V9" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>')
CONTOH = ('<svg class="contoh" viewBox="0 0 300 400" preserveAspectRatio="xMidYMax meet" aria-hidden="true">'
          '<rect x="130" y="214" width="40" height="92" rx="15" fill="#26314a"/>'
          '<path d="M20 400c3-62 44-98 130-102 86 4 127 40 130 102z" fill="#172033"/>'
          '<path d="M126 298l24 56 24-56z" fill="#fff"/>'
          '<ellipse cx="150" cy="148" rx="70" ry="92" fill="#26314a"/></svg>')

NAV = [("", "Ganti latar"), ("ukuran-pas-foto/", "Ukuran pas foto"), ("cetak-pas-foto/", "Cetak 4R dan A4"), ("tips-foto-hp/", "Tips foto pakai HP")]


def alat(h1, lede, warna="merah", ukuran="3x4"):
    def sw(v, label, hexa):
        return (f'<label><input class="sembunyi" type="radio" name="warna" value="{v}">'
                f'<span class="swatch"><span class="titik" style="--c:{hexa}"></span>{label}</span></label>')

    def pil(v, label=None):
        return f'<label><input class="sembunyi" type="radio" name="ukuran" value="{v}"><span class="pil">{label or v}</span></label>'

    return f"""
<section class="alat" id="alat" data-warna="{warna}" data-ukuran="{ukuran}" aria-labelledby="judul">
  <div class="alat-kepala">
    <h1 id="judul">{h1}</h1>
    <p class="lede">{lede}</p>
    <div class="ambil">
      <button type="button" class="tombol tombol-utama" id="tombol-pilih">Pilih foto</button>
      <button type="button" class="tombol" id="tombol-kamera">Ambil foto</button>
      <input type="file" id="berkas" accept="image/*" class="sembunyi" tabindex="-1" aria-hidden="true">
      <input type="file" id="berkas-kamera" accept="image/*" capture="user" class="sembunyi" tabindex="-1" aria-hidden="true">
    </div>
    <p class="catatan-privasi">{KUNCI}<span>Foto diproses di HP atau laptopmu sendiri dan tidak diunggah ke mana pun.<span class="hanya-desktop"> Foto juga bisa diseret ke sini atau ditempel dengan Ctrl+V.</span></span></p>
  </div>
  <figure class="panggung">
    <div class="bingkai" id="bingkai">
      {CONTOH}
      <canvas id="pratinjau" tabindex="0" aria-label="Pratinjau pas foto. Seret untuk menggeser, atau pakai tombol panah. Tombol plus dan minus untuk memperbesar."></canvas>
      <span class="tanda" aria-hidden="true"></span>
    </div>
    <figcaption class="keterangan" id="keterangan"></figcaption>
    <div class="atur-posisi" id="atur-posisi" hidden>
      <label for="zoom">Perbesar</label>
      <input type="range" id="zoom" min="0.5" max="2.5" step="0.01" value="1">
      <button type="button" class="tombol tombol-kecil" id="otomatis">Pas otomatis</button>
      <button type="button" class="tombol tombol-kecil" id="asli" aria-pressed="false">Bandingkan dengan asli</button>
    </div>
    <p class="status" id="status" role="status" aria-live="polite"></p>
    <progress id="kemajuan" hidden></progress>
  </figure>
  <div class="panel">
    <fieldset class="pilihan">
      <legend>Warna latar</legend>
      <div class="deret">
        {sw("merah", "Merah", "#DB1514")}
        {sw("biru", "Biru", "#0090FF")}
        {sw("biru-tua", "Biru tua", "#1B4F9C")}
        {sw("putih", "Putih", "#FFFFFF")}
        <span class="deret" style="gap:6px;align-items:center">
          <label><input class="sembunyi" type="radio" name="warna" value="lain"><span class="swatch"><span class="titik" id="titik-lain" style="--c:#7A1F2B"></span>Warna lain</span></label>
          <input type="color" id="warna-lain" value="#7a1f2b" aria-label="Pilih warna latar lain">
        </span>
      </div>
    </fieldset>
    <fieldset class="pilihan">
      <legend>Ukuran</legend>
      <div class="deret">
        {pil("2x3")}{pil("3x4")}{pil("4x6")}{pil("3,5x4,5")}{pil("lain", "Lainnya")}
      </div>
      <div class="ukuran-lain" id="ukuran-lain" hidden>
        <label>Lebar<input type="text" inputmode="decimal" id="lebar-lain" value="30"></label>
        <label>Tinggi<input type="text" inputmode="decimal" id="tinggi-lain" value="40"></label>
        <label>Satuan<select id="satuan"><option value="mm">mm</option><option value="px">piksel</option></select></label>
      </div>
    </fieldset>
    <div class="baris-pilih">
      <label class="label-baris" for="maks-kb">Batas ukuran berkas</label>
      <select id="maks-kb">
        <option value="0">Tanpa batas</option><option value="100">100 KB</option><option value="200">200 KB</option>
        <option value="300">300 KB</option><option value="500">500 KB</option><option value="1024">1 MB</option>
      </select>
    </div>
    <button type="button" class="tombol tombol-utama lebar" id="unduh" disabled>Unduh pas foto (JPG)</button>
    <fieldset class="pilihan cetak" id="cetak">
      <legend>Lembar cetak</legend>
      <div class="deret">
        <label><input class="sembunyi" type="radio" name="lembar" value="4R" checked><span class="pil">Kertas foto 4R (JPG)</span></label>
        <label><input class="sembunyi" type="radio" name="lembar" value="A4"><span class="pil">Kertas A4 (PDF)</span></label>
      </div>
      <div class="baris-pilih jumlah"><label class="label-baris" for="jumlah">Jumlah foto</label><input type="number" id="jumlah" min="1" value="9" inputmode="numeric"></div>
      <p class="info-lembar" id="info-lembar"></p>
      <button type="button" class="tombol lebar" id="unduh-lembar" disabled>Unduh lembar cetak</button>
    </fieldset>
    <p class="hasil" id="hasil" aria-live="polite"></p>
    <aside class="dukung" id="dukung" hidden>
      <p>Kalau PasFotoku menghemat ongkos ke studio, dukung lewat Saweria supaya alat ini tetap gratis dan tanpa iklan.</p>
      <a class="tombol tombol-kecil" href="{SAWERIA}" target="_blank" rel="noopener">Dukung di Saweria</a>
    </aside>
  </div>
</section>"""


def kepala_artikel(h1, lede):
    return f"""
<section class="isi" style="padding-top:44px">
  <h1>{h1}</h1>
  <p class="lede">{lede}</p>
</section>"""


def tahun_widget():
    return """
<div class="kotak tahun" data-tahun>
  <div class="baris-pilih">
    <label class="label-baris" for="tahun-lahir">Tahun lahir</label>
    <input type="number" id="tahun-lahir" inputmode="numeric" min="1900" max="2100" placeholder="misal 2012">
    <button type="button" class="tombol tombol-kecil" hidden>Pakai</button>
  </div>
  <output for="tahun-lahir" aria-live="polite"></output>
</div>"""


def langkah():
    return """
<section>
  <h2>Cara pakai</h2>
  <ol class="langkah">
    <li><div><h3>Pilih foto</h3><p>Pakai foto yang memperlihatkan wajah dan bahu dengan jelas. Latar aslinya boleh apa saja, asal wajahnya terang.</p></div></li>
    <li><div><h3>Pilih warna dan ukuran</h3><p>AI memisahkan dirimu dari latar dalam beberapa detik. Ganti warna dan ukuran sesuka hati; seret foto bila posisinya kurang pas.</p></div></li>
    <li><div><h3>Unduh atau cetak</h3><p>Simpan sebagai JPG untuk diunggah, atau unduh lembar cetak 4R dan A4 yang sudah berisi banyak foto dengan garis potong.</p></div></li>
  </ol>
</section>"""


def tabel_ukuran(baris=None):
    baris = baris or [u for u in UKURAN if u[0] != "5x5"]
    isi = "".join(
        f"<tr><td>{n}</td><td>{koma(w)} × {koma(h)} mm</td><td>{px(w)} × {px(h)}</td><td>{muat('4R', w, h)}</td><td>{muat('A4', w, h)}</td></tr>"
        for n, w, h in baris)
    return ('<div class="tabel"><table><thead><tr><th>Ukuran</th><th>Milimeter</th><th>Piksel (300 dpi)</th>'
            '<th>Isi 4R</th><th>Isi A4</th></tr></thead><tbody>' + isi + '</tbody></table></div>')


def faq(daftar):
    return "<section><h2>Pertanyaan yang sering muncul</h2>" + "".join(
        f"<details><summary>{t}</summary><p>{j}</p></details>" for t, j in daftar) + "</section>"


def saudara_html():
    return '<ul class="tautan-lain">' + "".join(
        f'<li><a href="{u}" target="_blank" rel="noopener"><strong>{n}</strong><span>{d}</span></a></li>' for u, n, d in SAUDARA) + "</ul>"


def internal(akar, daftar):
    return '<ul class="tautan-lain">' + "".join(
        f'<li><a href="{akar}{s}"><strong>{n}</strong><span>{d}</span></a></li>' for s, n, d in daftar) + "</ul>"


FAQ_UMUM = [
    ("Apakah PasFotoku gratis?", "Gratis, tanpa tanda air, tanpa daftar akun, dan tanpa batas jumlah foto."),
    ("Apakah fotoku diunggah ke server?", "Tidak. Pemisahan latar dikerjakan oleh AI yang berjalan di browser HP atau laptopmu. Foto tidak pernah meninggalkan perangkatmu."),
    ("Kenapa pemakaian pertama agak lama?", f"Pertama kali, browser mengunduh bahan AI sekitar {UNDUH_AI_MB} MB. Setelah itu bahan tersebut tersimpan di perangkat, jadi pemakaian berikutnya langsung jalan, bahkan saat sinyal lemah."),
    ("Tepi rambutku kurang rapi. Bagaimana memperbaikinya?", "Pakai foto dengan cahaya dari depan dan latar yang tidak terlalu ramai. Rambut yang menyatu dengan latar gelap paling sulit dipisahkan. Foto ulang di dekat dinding polos biasanya langsung memperbaiki hasil."),
    ("Bisa dipakai di HP?", "Bisa. PasFotoku berjalan di Chrome dan Safari versi baru, dan bisa dipasang seperti aplikasi lewat menu browser (Tambahkan ke layar utama)."),
]


# ---------------------------------------------------------------- daftar halaman
def h_beranda(akar):
    return dict(
        slug="", judul="Ganti Latar Pas Foto Online Gratis: Merah, Biru, Putih | PasFotoku",
        desk="Ubah latar pas foto jadi merah, biru, atau putih otomatis dengan AI di browser. Ukuran 2x3, 3x4, 4x6, siap cetak 4R. Gratis dan foto tidak diunggah.",
        alat=alat("Ganti latar pas foto jadi merah, biru, atau putih",
                  "Pilih foto dari HP atau laptop. AI memisahkan dirimu dari latar, lalu tinggal pilih warna dan ukuran. Hasilnya siap diunggah atau dicetak.",
                  "merah", "3x4"),
        isi=langkah() + f"""
<section>
  <h2>Merah atau biru?</h2>
  <p>Untuk foto KTP elektronik dan KIA, Dukcapil membedakan warna latar menurut tahun lahir: tahun ganjil memakai latar merah, tahun genap memakai latar biru. Untuk lamaran kerja, sekolah, atau beasiswa, ikuti warna yang tertulis di pengumuman resminya.</p>
  {tahun_widget()}
  <p>Penjelasan lengkap ada di halaman <a href="{akar}latar-merah/">pas foto latar merah</a> dan <a href="{akar}latar-biru/">pas foto latar biru</a>.</p>
</section>
<section>
  <h2>Ukuran yang tersedia</h2>
  <p>Semua ukuran dibuat pada 300 dpi, standar cetak foto. Kalau butuh ukuran piksel tertentu untuk formulir daring, pilih <strong>Lainnya</strong> lalu isi lebar dan tinggi dalam piksel.</p>
  {tabel_ukuran()}
  <p>Rincian tiap ukuran ada di halaman <a href="{akar}ukuran-pas-foto/">ukuran pas foto</a>.</p>
</section>
{faq(FAQ_UMUM)}
<section>
  <h2>Panduan lain</h2>
  {internal(akar, [("pas-foto-2x3/", "Pas foto 2x3", "Untuk KIA dan kartu pelajar"), ("pas-foto-3x4/", "Pas foto 3x4", "Ukuran paling umum untuk berkas"), ("pas-foto-4x6/", "Pas foto 4x6", "Untuk berkas yang minta foto besar"), ("latar-putih/", "Latar putih", "Untuk visa dan dokumen tertentu"), ("cetak-pas-foto/", "Cetak sendiri", "Lembar 4R dan A4 dengan garis potong"), ("tips-foto-hp/", "Tips foto pakai HP", "Supaya hasil AI rapi")])}
</section>""",
        jenis="alat",
    )


def h_merah(akar):
    return dict(
        slug="latar-merah/", judul="Pas Foto Latar Merah Online: Ganti Background Jadi Merah | PasFotoku",
        desk="Ganti background pas foto jadi merah dalam hitungan detik. Untuk KTP dan KIA tahun lahir ganjil, lamaran, dan berkas lain. Ukuran 2x3, 3x4, 4x6, gratis.",
        alat=alat("Pas foto latar merah, langsung dari HP",
                  "Ganti latar foto apa pun menjadi merah pas foto. Unduh ukuran 2x3, 3x4, atau 4x6, atau lembar cetak 4R.", "merah", "3x4"),
        isi=f"""
<section>
  <h2>Kapan latar merah dipakai?</h2>
  <p>Dukcapil menetapkan latar merah untuk foto KTP elektronik dan KIA milik penduduk yang lahir di tahun ganjil, misalnya 1999, 2005, atau 2013. Pas foto KIA untuk anak usia 5 sampai 17 tahun berukuran 2x3, jadi untuk anak yang lahir di tahun ganjil siapkan foto 2x3 berlatar merah.</p>
  <p>Di luar dokumen kependudukan, warna latar ditentukan oleh lembaga yang meminta. Banyak berkas lamaran dan pendaftaran memakai merah, tetapi aturannya bisa berbeda tiap tahun, jadi selalu cocokkan dengan pengumuman resminya.</p>
  {tahun_widget()}
</section>
<section>
  <h2>Kode warna merah</h2>
  <p>Tidak ada satu kode merah yang baku. PasFotoku memakai <span class="contoh-warna" style="background:#DB1514"></span><strong>#DB1514</strong> (RGB 219, 21, 20), merah pekat yang mirip latar studio. Kalau formulir meminta kode tertentu, misalnya #FF0000, pilih <strong>Warna lain</strong> lalu masukkan kodenya.</p>
</section>
<section>
  <h2>Baju yang cocok untuk latar merah</h2>
  <ul>
    <li>Kemeja putih dengan jas atau blazer gelap memberi kontras paling jelas.</li>
    <li>Hindari baju merah, oranye, atau merah muda karena tepinya bisa menyatu dengan latar.</li>
    <li>Kerudung berwarna gelap atau netral lebih mudah dipisahkan dari latar daripada kerudung merah.</li>
  </ul>
</section>
{faq([("Apakah latar merah dari PasFotoku diterima untuk berkas resmi?", "Hasilnya berupa pas foto biasa dengan latar merah polos. Selama wajah jelas dan ukurannya sesuai, foto ini sama saja dengan hasil studio. Lembaga tertentu bisa saja meminta foto studio, jadi tetap baca ketentuannya."), ("Bagaimana kalau diminta merah yang lebih terang?", "Pilih Warna lain dan masukkan kode warna yang diminta. Pratinjau langsung berubah sebelum kamu mengunduh.")] + FAQ_UMUM[1:3])}""",
        jenis="alat",
    )


def h_biru(akar):
    return dict(
        slug="latar-biru/", judul="Pas Foto Latar Biru Online: Ganti Background Jadi Biru | PasFotoku",
        desk="Ubah background pas foto jadi biru otomatis. Untuk KTP dan KIA tahun lahir genap, kartu pelajar, dan berkas lain. Pilih biru muda atau biru tua, gratis.",
        alat=alat("Pas foto latar biru tanpa ke studio",
                  "Ubah latar foto menjadi biru muda atau biru tua. Atur ukuran 2x3, 3x4, atau 4x6, lalu unduh atau cetak.", "biru", "3x4"),
        isi=f"""
<section>
  <h2>Kapan latar biru dipakai?</h2>
  <p>Untuk foto KTP elektronik dan KIA, Dukcapil memakai latar biru bagi penduduk yang lahir di tahun genap, misalnya 2000, 2008, atau 2014. Pas foto KIA anak usia 5 sampai 17 tahun berukuran 2x3, jadi anak yang lahir di tahun genap butuh foto 2x3 berlatar biru.</p>
  <p>Sekolah, kampus, dan kantor bisa punya aturan sendiri. Kalau pengumuman hanya menyebut "latar biru" tanpa kode warna, biru muda bawaan PasFotoku umumnya sudah sesuai.</p>
  {tahun_widget()}
</section>
<section>
  <h2>Biru muda atau biru tua?</h2>
  <p><span class="contoh-warna" style="background:#0090FF"></span><strong>Biru (#0090FF)</strong> adalah biru cerah seperti latar pas foto studio pada umumnya. <span class="contoh-warna" style="background:#1B4F9C"></span><strong>Biru tua (#1B4F9C)</strong> cocok bila diminta biru gelap atau biru dongker. Untuk kode lain, pilih <strong>Warna lain</strong>.</p>
</section>
<section>
  <h2>Baju yang cocok untuk latar biru</h2>
  <ul>
    <li>Kemeja putih atau baju berwarna hangat seperti krem dan cokelat muda terlihat paling bersih.</li>
    <li>Hindari baju biru muda atau biru tua yang warnanya mirip latar.</li>
    <li>Untuk latar biru tua, jas hitam bisa tampak menyatu; pakai kemeja terang di dalamnya.</li>
  </ul>
</section>
{faq([("Biru mana yang dipakai untuk KTP?", "Foto KTP diambil langsung di kantor Dukcapil, jadi kamu tidak perlu membawa pas foto. Pas foto latar biru biasanya dibutuhkan untuk KIA anak dan berbagai berkas lain."), ("Apakah bisa ganti dari latar merah ke biru?", "Bisa. Foto berlatar warna apa pun, termasuk pas foto merah lama, bisa diganti ke biru.")] + FAQ_UMUM[1:3])}""",
        jenis="alat",
    )


def h_putih(akar):
    return dict(
        slug="latar-putih/", judul="Pas Foto Latar Putih Online untuk Visa dan Berkas | PasFotoku",
        desk="Buat pas foto latar putih dari foto biasa, termasuk ukuran 3,5x4,5 yang sering dipakai untuk visa. Gratis, otomatis, dan foto tidak diunggah.",
        alat=alat("Pas foto latar putih untuk visa dan berkas resmi",
                  "Hapus latar yang ramai dan ganti dengan putih bersih. Ukuran 3,5x4,5 sudah tersedia, ukuran lain bisa diatur sendiri.", "putih", "3,5x4,5"),
        isi="""
<section>
  <h2>Latar putih sering diminta untuk apa?</h2>
  <p>Banyak permohonan visa meminta pas foto berlatar putih atau putih keabuan, sering kali berukuran 3,5 × 4,5 cm dengan wajah menghadap lurus ke kamera. Ketentuannya berbeda tiap negara, termasuk tinggi kepala dan jarak ke tepi foto, jadi selalu baca panduan di situs kedutaan atau pusat visanya.</p>
  <p>Pilihan ukuran 3,5x4,5 di PasFotoku memotong foto lebih dekat ke wajah, mirip foto paspor. Kalau diminta ukuran lain, misalnya 5 × 5 cm, pilih <strong>Lainnya</strong> lalu isi lebar dan tingginya.</p>
</section>
<section>
  <h2>Supaya hasil latar putih rapi</h2>
  <ul>
    <li>Jangan pakai baju putih; pilih warna gelap atau sedang supaya tepi bahu terlihat.</li>
    <li>Cahaya harus rata dari depan. Bayangan di wajah lebih terlihat di latar putih daripada di latar merah atau biru.</li>
    <li>Rambut halus yang mencuat paling terlihat di latar putih. Rapikan rambut sebelum memotret.</li>
  </ul>
</section>""" + faq(FAQ_UMUM[:3]),
        jenis="alat",
    )


def h_ukuran_halaman(slug, nama, w, h, warna, judul, desk, h1, lede, isi_khusus):
    def f(akar):
        return dict(slug=slug, judul=judul, desk=desk, alat=alat(h1, lede, warna, nama), jenis="alat", isi=f"""
<section>
  <h2>Ukuran {nama} dalam angka</h2>
  <div class="tabel"><table><tbody>
    <tr><th>Sentimeter</th><td>{koma(w / 10)} × {koma(h / 10)} cm</td></tr>
    <tr><th>Inci</th><td>{inci(w)} × {inci(h)} inci</td></tr>
    <tr><th>Piksel pada 300 dpi</th><td>{px(w)} × {px(h)} piksel</td></tr>
    <tr><th>Piksel pada 600 dpi</th><td>{px(w, 600)} × {px(h, 600)} piksel</td></tr>
    <tr><th>Satu lembar 4R muat</th><td>{muat('4R', w, h)} foto</td></tr>
    <tr><th>Satu lembar A4 muat</th><td>{muat('A4', w, h)} foto</td></tr>
  </tbody></table></div>
</section>
{isi_khusus(akar)}
{faq(FAQ_UMUM[:3])}""")
    return f


h_2x3 = h_ukuran_halaman(
    "pas-foto-2x3/", "2x3", 20, 30, "merah",
    "Pas Foto 2x3 Online: Ukuran Piksel dan Cara Membuat | PasFotoku",
    "Buat pas foto 2x3 (236 × 354 piksel) dengan latar merah atau biru dari foto HP. Cocok untuk KIA dan kartu pelajar. Unduh JPG atau cetak 16 foto di kertas 4R.",
    "Pas foto 2x3 untuk KIA dan kartu pelajar",
    "Ukuran kecil yang sering diminta untuk anak sekolah. Pilih warna latar, unduh, atau cetak satu lembar 4R berisi 16 foto.",
    lambda akar: f"""
<section>
  <h2>Untuk KIA, pakai warna sesuai tahun lahir</h2>
  <p>Pengajuan KIA untuk anak usia 5 sampai 17 tahun memakai pas foto 2x3. Warnanya mengikuti aturan Dukcapil: latar merah bila anak lahir di tahun ganjil dan latar biru bila lahir di tahun genap.</p>
  {tahun_widget()}
  <p>Foto anak paling mudah diambil saat ia duduk tegak menghadap jendela. Pastikan kedua bahunya ikut masuk agar AI bisa memotong dengan rapi.</p>
</section>""")

h_3x4 = h_ukuran_halaman(
    "pas-foto-3x4/", "3x4", 30, 40, "merah",
    "Pas Foto 3x4 Online: Ukuran 354 × 472 Piksel, Siap Unggah | PasFotoku",
    "Buat pas foto 3x4 (354 × 472 piksel) berlatar merah, biru, atau putih dari foto HP. Atur batas ukuran berkas untuk formulir daring, atau cetak 9 foto di kertas 4R.",
    "Pas foto 3x4 siap unggah dan siap cetak",
    "Ukuran yang paling sering diminta untuk berkas lamaran, kartu ujian, dan administrasi. Bisa langsung dibatasi ukuran berkasnya, misalnya maksimal 200 KB.",
    lambda akar: f"""
<section>
  <h2>Untuk formulir daring yang membatasi ukuran berkas</h2>
  <p>Banyak formulir hanya menerima JPG di bawah 200 KB atau 500 KB. Pilih batasnya di <strong>Batas ukuran berkas</strong> sebelum mengunduh. PasFotoku menurunkan kualitas kompresi sedikit demi sedikit sampai berkasnya muat, tanpa mengubah ukuran 3x4.</p>
  <p>Untuk mengecilkan berkas lain seperti scan ijazah atau KTP, pakai <a href="https://urusanku.id/alatku/" target="_blank" rel="noopener">Alatku</a>.</p>
</section>""")

h_4x6 = h_ukuran_halaman(
    "pas-foto-4x6/", "4x6", 40, 60, "merah",
    "Pas Foto 4x6 Online: Ukuran 472 × 709 Piksel | PasFotoku",
    "Buat pas foto 4x6 (472 × 709 piksel) berlatar merah, biru, atau putih dari foto HP. Gratis, otomatis, dan siap dicetak 4 foto per lembar 4R.",
    "Pas foto 4x6 untuk berkas yang minta foto besar",
    "Ukuran 4x6 memuat kepala dan bahu dengan lebih lega. Pilih warna, geser posisi bila perlu, lalu unduh atau cetak.",
    lambda akar: """
<section>
  <h2>Perbedaan 4x6 dengan 3x4</h2>
  <p>Ukuran 4x6 lebih ramping (perbandingan 2:3) daripada 3x4 (perbandingan 3:4), jadi ruang di bawah bahu lebih banyak. Karena itu jangan sekadar memperbesar foto 3x4 menjadi 4x6; potong ulang dari foto aslinya agar kepala tidak terlalu besar atau terpotong.</p>
  <p>Di PasFotoku cukup ganti ukuran ke 4x6. Potongan otomatis menyesuaikan sendiri tanpa perlu memilih foto lagi.</p>
</section>""")


def h_ukuran(akar):
    return dict(
        slug="ukuran-pas-foto/", judul="Ukuran Pas Foto 2x3, 3x4, 4x6 dalam cm dan Piksel | PasFotoku",
        desk="Tabel ukuran pas foto 2x3, 3x4, 4x6, dan 3,5x4,5 dalam milimeter, inci, dan piksel (300 dan 600 dpi), plus jumlah foto per lembar 4R dan A4.",
        alat=kepala_artikel("Ukuran pas foto dalam cm, inci, dan piksel",
                            "Satu tabel untuk semua ukuran yang umum dipakai di Indonesia, lengkap dengan jumlah foto per lembar cetak."),
        jenis="artikel",
        isi=f"""
<section>
  <h2>Tabel ukuran</h2>
  <div class="tabel"><table><thead><tr><th>Ukuran</th><th>Milimeter</th><th>Inci</th><th>300 dpi</th><th>600 dpi</th><th>Isi 4R</th><th>Isi A4</th></tr></thead><tbody>
  {"".join(f"<tr><td>{n}</td><td>{koma(w)} × {koma(h)}</td><td>{inci(w)} × {inci(h)}</td><td>{px(w)} × {px(h)}</td><td>{px(w, 600)} × {px(h, 600)}</td><td>{muat('4R', w, h)}</td><td>{muat('A4', w, h)}</td></tr>" for n, w, h in UKURAN)}
  </tbody></table></div>
  <p>Kolom 4R dan A4 menghitung foto dengan jarak potong 2 mm (4R) dan 3 mm (A4), sama seperti lembar cetak buatan PasFotoku.</p>
</section>
<section>
  <h2>Cara menghitung piksel dari sentimeter</h2>
  <p>Satu inci sama dengan 2,54 cm. Pada resolusi cetak 300 dpi (titik per inci), satu sentimeter berisi sekitar 118 piksel. Rumusnya: piksel = cm ÷ 2,54 × 300. Contohnya, lebar 3 cm menjadi 3 ÷ 2,54 × 300 ≈ 354 piksel.</p>
  <p>Formulir daring kadang meminta ukuran piksel tertentu, misalnya 400 × 600. Di PasFotoku pilih <strong>Lainnya</strong>, ganti satuannya ke piksel, lalu isi angkanya.</p>
</section>
<section>
  <h2>Ukuran kertas cetak</h2>
  <p>Kertas 4R berukuran 4 × 6 inci (10,2 × 15,2 cm). Ini ukuran cetak foto yang tersedia di hampir semua tempat cetak foto, jadi satu lembar 4R berisi banyak pas foto jauh lebih murah daripada mencetak per lembar. Untuk printer di rumah atau kantor, pakai lembar A4 dalam bentuk PDF.</p>
  <p><a class="tombol tombol-utama" href="{akar}">Buat pas foto sekarang</a></p>
</section>
{faq([("Apa beda 3x4 dan 4x6 selain ukurannya?", "Perbandingan sisinya berbeda: 3x4 adalah 3:4, sedangkan 4x6 adalah 2:3 sehingga lebih ramping. Foto 3x4 yang diperbesar tidak otomatis menjadi 4x6 yang benar."), ("Berapa dpi yang dipakai untuk mencetak?", "300 dpi adalah standar cetak foto. Semua unduhan PasFotoku menyertakan informasi 300 dpi di dalam berkas JPG, jadi aplikasi cetak tahu ukuran fisiknya.")])}""",
    )


def h_cetak(akar):
    return dict(
        slug="cetak-pas-foto/", judul="Cetak Pas Foto Sendiri: Lembar 4R dan A4 dengan Garis Potong | PasFotoku",
        desk="Buat lembar cetak pas foto: 9 foto 3x4 atau 16 foto 2x3 dalam satu kertas 4R, atau PDF A4 untuk printer rumah. Lengkap dengan garis potong, gratis.",
        alat=alat("Cetak pas foto sendiri di kertas 4R atau A4",
                  "Satu lembar 4R muat 9 foto 3x4. Buat pas fotonya, pilih lembar cetak, lalu bawa berkasnya ke tempat cetak foto atau cetak sendiri di rumah.",
                  "merah", "3x4"),
        jenis="alat",
        isi=f"""
<section>
  <h2>Cetak di tempat cetak foto (4R)</h2>
  <ol>
    <li>Buat pas foto, lalu pilih <strong>Kertas foto 4R (JPG)</strong> di bagian Lembar cetak dan unduh berkasnya.</li>
    <li>Kirim berkas ke tempat cetak foto dan minta dicetak ukuran 4R. Pesan agar tidak diperbesar atau dipotong (tanpa crop), supaya ukuran tiap foto tetap tepat.</li>
    <li>Potong mengikuti garis abu-abu tipis dengan cutter dan penggaris.</li>
  </ol>
</section>
<section>
  <h2>Cetak di printer rumah (A4)</h2>
  <ol>
    <li>Pilih <strong>Kertas A4 (PDF)</strong>, atur jumlah fotonya, lalu unduh.</li>
    <li>Saat mencetak, pilih skala 100% atau ukuran sebenarnya. Jangan pilih "sesuaikan dengan halaman" karena ukuran foto akan berubah.</li>
    <li>Kertas foto glossy atau matte memberi hasil seperti studio; kertas HVS cukup untuk berkas fotokopi.</li>
  </ol>
</section>
<section>
  <h2>Jumlah foto per lembar</h2>
  {tabel_ukuran()}
</section>
{faq([("Kenapa ukuran foto hasil cetak sedikit meleset?", "Biasanya karena pengaturan skala printer. Pastikan skala 100% (ukuran sebenarnya). Untuk 4R, minta tempat cetak tidak memotong tepi foto."), ("Bisakah satu lembar berisi beberapa ukuran?", "Saat ini satu lembar berisi satu ukuran. Untuk ukuran berbeda, buat dua lembar dan cetak keduanya.")] + FAQ_UMUM[1:2])}""",
    )


def h_tips(akar):
    return dict(
        slug="tips-foto-hp/", judul="Cara Foto Pas Foto Pakai HP Supaya Hasilnya Rapi | PasFotoku",
        desk="Panduan memotret pas foto sendiri dengan HP: cahaya, jarak, posisi kamera, pakaian, dan latar. Hasilnya lebih rapi saat latarnya diganti merah atau biru.",
        alat=kepala_artikel("Cara foto pas foto pakai HP supaya hasilnya rapi",
                            "Tidak perlu studio. Cahaya jendela, HP, dan satu orang yang membantu memotret sudah cukup."),
        jenis="artikel",
        isi=f"""
<section>
  <h2>Sebelum memotret</h2>
  <ul>
    <li><strong>Berdiri menghadap jendela.</strong> Cahaya siang dari depan membuat wajah terang dan rata. Hindari lampu dari atas kepala yang membuat bayangan di mata.</li>
    <li><strong>Jauhi dinding sekitar satu meter.</strong> Bayangan tubuh tidak jatuh ke latar, sehingga AI lebih mudah memisahkan tepi rambut.</li>
    <li><strong>Pilih baju yang kontras dengan warna latar nanti.</strong> Kemeja putih dengan jas gelap cocok untuk merah maupun biru.</li>
    <li><strong>Rapikan rambut.</strong> Helai yang mencuat tetap terlihat walau latarnya diganti.</li>
  </ul>
</section>
<section>
  <h2>Saat memotret</h2>
  <ul>
    <li><strong>Pakai kamera belakang</strong> dan minta orang lain memotret. Hasilnya lebih tajam daripada kamera depan.</li>
    <li><strong>Pegang HP setinggi mata</strong>, jangan dari bawah atau dari atas.</li>
    <li><strong>Mundur sedikit lalu zoom 2x.</strong> Wajah tidak terlihat lebar seperti foto jarak dekat.</li>
    <li><strong>Sisakan ruang.</strong> Kepala, bahu, dan sedikit dada harus masuk; PasFotoku memotong sendiri sesuai ukuran.</li>
    <li><strong>Matikan filter kecantikan</strong> dan mode potret. Keduanya bisa membuat tepi rambut kabur.</li>
  </ul>
</section>
<section>
  <h2>Setelah memotret</h2>
  <p>Buka <a href="{akar}">PasFotoku</a>, pilih fotonya, lalu pilih warna latar dan ukuran. Kalau tepi rambut kurang rapi, ulangi foto dengan cahaya yang lebih terang. Itu biasanya cara tercepat memperbaikinya.</p>
  <p><a class="tombol tombol-utama" href="{akar}">Ganti latar sekarang</a></p>
</section>""",
    )


def h_tentang(akar):
    return dict(
        slug="tentang/", judul="Tentang PasFotoku", desk="PasFotoku adalah alat gratis untuk mengganti latar pas foto langsung di browser, tanpa mengunggah foto.",
        alat=kepala_artikel("Tentang PasFotoku", "Alat gratis untuk membuat pas foto berlatar merah, biru, atau putih tanpa harus ke studio."),
        jenis="artikel",
        isi=f"""
<section>
  <p>PasFotoku dibuat supaya siapa pun bisa menyiapkan pas foto untuk berkas sekolah, kerja, atau administrasi hanya dengan HP. Semua proses berjalan di perangkatmu: foto tidak dikirim ke server mana pun.</p>
  <h2>Teknologi yang dipakai</h2>
  <ul>
    <li>MODNet, model AI pemisah orang dari latar (lisensi Apache 2.0). Bobotnya diperkecil untuk browser tanpa mengurangi ketelitian tepi.</li>
    <li>Ultra-Light Face Detector untuk mencari letak wajah (lisensi MIT).</li>
    <li>ONNX Runtime Web untuk menjalankan model di browser (lisensi MIT).</li>
    <li>Huruf Instrument Sans (SIL Open Font License).</li>
  </ul>
  <p>Teks lisensi lengkap ada di folder <a href="{akar}LISENSI/MODNet-Apache-2.0.txt">LISENSI</a>.</p>
  <h2>Dukung PasFotoku</h2>
  <p>PasFotoku gratis dan tanpa iklan. Kalau terbantu, kamu bisa memberi dukungan lewat <a href="{SAWERIA}" target="_blank" rel="noopener">Saweria</a>.</p>
  <h2>Alat lain dari pembuat yang sama</h2>
  {saudara_html()}
</section>""",
    )


def h_privasi(akar):
    return dict(
        slug="privasi/", judul="Kebijakan Privasi PasFotoku", desk="PasFotoku memproses foto sepenuhnya di perangkatmu. Foto tidak diunggah, tanpa akun, dan tanpa cookie.",
        alat=kepala_artikel("Kebijakan privasi", "Singkatnya: fotomu tidak pernah meninggalkan perangkatmu."),
        jenis="artikel",
        isi="""
<section>
  <h2>Foto</h2>
  <p>Foto yang kamu pilih dibuka dan diproses oleh browser di perangkatmu sendiri. PasFotoku tidak punya server untuk menerima foto, jadi foto tidak diunggah, tidak disimpan, dan tidak bisa dilihat oleh siapa pun selain kamu. Setelah halaman ditutup, foto hilang dari memori browser.</p>
  <h2>Bahan AI yang tersimpan</h2>
  <p>Saat pertama dipakai, browser mengunduh model AI dari situs ini lalu menyimpannya di penyimpanan browser supaya pemakaian berikutnya cepat. Kamu bisa menghapusnya kapan saja dengan menghapus data situs di pengaturan browser.</p>
  <h2>Cookie dan statistik</h2>
  <p>PasFotoku tidak memakai cookie atau iklan. Untuk mengetahui jumlah pengunjung dan fitur yang paling sering dipakai, situs ini mencatat statistik anonim lewat GoatCounter tanpa cookie: alamat halaman, situs perujuk, jenis peramban, lebar layar, dan perkiraan negara (alamat IP tidak disimpan). Foto tidak pernah ikut dikirim. Bila halaman gagal berjalan, pesan galat teknisnya dicatat tanpa isianmu. Kalau kamu menekan tombol suka atau mengirim masukan, pilihan dan tulisanmu disimpan bersama alamat halaman dan jenis perangkat di Google Sheets milik pembuat situs. Nama atau kontak hanya ada bila kamu menulisnya. Situs ini dihosting di GitHub Pages; seperti layanan hosting lain, GitHub dapat mencatat data teknis kunjungan seperti alamat IP sesuai kebijakan privasinya.</p>
  <h2>Tautan keluar</h2>
  <p>Tautan ke Saweria dan situs lain dibuka di situs tersebut dan mengikuti kebijakan privasi masing-masing.</p>
</section>""",
    )


HALAMAN = [h_beranda, h_merah, h_biru, h_putih, h_2x3, h_3x4, h_4x6, h_ukuran, h_cetak, h_tips, h_tentang, h_privasi]


# ---------------------------------------------------------------- kerangka
def kaki(akar):
    tautan = "".join(f'<li><a href="{akar}{s}">{n}</a></li>' for s, n in [
        ("latar-merah/", "Pas foto latar merah"), ("latar-biru/", "Pas foto latar biru"), ("latar-putih/", "Pas foto latar putih"),
        ("pas-foto-2x3/", "Pas foto 2x3"), ("pas-foto-3x4/", "Pas foto 3x4"), ("pas-foto-4x6/", "Pas foto 4x6")])
    panduan = "".join(f'<li><a href="{akar}{s}">{n}</a></li>' for s, n in [
        ("ukuran-pas-foto/", "Ukuran pas foto"), ("cetak-pas-foto/", "Cetak 4R dan A4"), ("tips-foto-hp/", "Tips foto pakai HP"),
        ("tentang/", "Tentang"), ("privasi/", "Privasi")])
    saudara = "".join(f'<li><a href="{u}" target="_blank" rel="noopener">{n}: {d.lower()}</a></li>' for u, n, d in SAUDARA)
    return f"""
<footer class="kaki">
  <div class="kaki-dalam">
    <div><h2>Buat pas foto</h2><ul>{tautan}</ul></div>
    <div><h2>Panduan</h2><ul>{panduan}</ul></div>
    <div><h2>Alat lain</h2><ul>{saudara}</ul></div>
    <div><h2>PasFotoku</h2><p>Gratis, tanpa iklan, dan fotomu tetap di perangkatmu.</p><p><a href="{SAWERIA}" target="_blank" rel="noopener">Dukung di Saweria</a></p></div>
  </div>
<p class="pembuat" style="margin:0;padding:6px 20px 26px;text-align:center;font-size:.92em">Bagian dari <a href="https://urusanku.id/">Urusanku</a>. <span style="white-space:nowrap">Created by <b>Rahmat Ridhatullah</b></span></p></footer>"""


def cfg(akar):
    return json.dumps({
        "worker": f"{akar}assets/js/worker.js?v={V['worker']}",
        "sw": f"{akar}sw.js",
        "berkas": [
            {"url": f"{akar}{ORT}/ort-wasm-simd-threaded.wasm.gz", "size": UKURAN_BERKAS["wasm"]},
            {"url": f"{akar}assets/models/modnet-pasfoto.onnx?v={V['matte']}", "size": UKURAN_BERKAS["matte"]},
            {"url": f"{akar}assets/models/wajah.onnx?v={V['wajah']}", "size": UKURAN_BERKAS["wajah"]},
        ],
    }, ensure_ascii=False)


def ld(h, url):
    data = [{
        "@context": "https://schema.org", "@type": "WebApplication" if h["jenis"] == "alat" else "WebPage",
        "name": h["judul"].split(" | ")[0], "url": url, "description": h["desk"], "inLanguage": "id",
    }]
    if h["jenis"] == "alat":
        data[0].update({"applicationCategory": "MultimediaApplication", "operatingSystem": "Web, Android, iOS",
                        "offers": {"@type": "Offer", "price": "0", "priceCurrency": "IDR"}, "isAccessibleForFree": True})
    if h["slug"]:
        data.append({"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "PasFotoku", "item": SITUS},
            {"@type": "ListItem", "position": 2, "name": h["judul"].split(" | ")[0].split(":")[0], "item": url}]})
    return json.dumps(data if len(data) > 1 else data[0], ensure_ascii=False)


def halaman(fn):
    probe = fn("")
    akar = "../" * probe["slug"].count("/")
    h = fn(akar)
    url = SITUS + h["slug"]
    saat_ini = ' aria-current="page"'
    nav = "".join(f'<a href="{akar}{s}"{saat_ini if s == h["slug"] else ""}>{n}</a>' for s, n in NAV)
    return h["slug"], f"""<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{html.escape(h["judul"])}</title>
<meta name="description" content="{html.escape(h["desk"])}">
<link rel="canonical" href="{url}">
<meta name="theme-color" content="#172033">
<link rel="icon" href="{akar}assets/img/favicon.svg" type="image/svg+xml">
<link rel="icon" href="{akar}assets/img/ikon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="{akar}assets/img/ikon-180.png">
<link rel="manifest" href="{akar}manifest.webmanifest">
<link rel="preload" href="{akar}assets/fonts/instrument-sans.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="{akar}assets/css/style.css?v={V['css']}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="PasFotoku">
<meta property="og:locale" content="id_ID">
<meta property="og:title" content="{html.escape(h["judul"].split(" | ")[0])}">
<meta property="og:description" content="{html.escape(h["desk"])}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{SITUS}assets/img/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">{ld(h, url)}</script>
</head>
<body>
<a class="lewati" href="#isi-utama">Langsung ke isi</a>
<header class="kepala-situs">
  <a class="merek" href="{akar}">{LOGO}<span>PasFotoku</span></a>
  <nav class="navigasi" aria-label="Menu utama">{nav}</nav>
</header>
<main id="isi-utama">
{h["alat"]}
<div class="isi">
{h["isi"]}
<section>
  <h2>Alat gratis lainnya</h2>
  {saudara_html()}
</section>
</div>
</main>
{kaki(akar)}
<script type="application/json" id="cfg">{cfg(akar)}</script>
<script type="module" src="{akar}assets/js/app.js?v={V['app']}"></script>
</body>
</html>
"""


def bangun():
    slugs = []
    for fn in HALAMAN:
        slug, isi = halaman(fn)
        tulis(slug + "index.html", isi)
        slugs.append(slug)

    # 404 (GitHub Pages bisa menyajikannya di kedalaman mana pun, jadi pakai jalur mutlak)
    akar = "/pasfotoku/"
    h404 = f"""<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Halaman tidak ditemukan | PasFotoku</title><meta name="robots" content="noindex">
<link rel="icon" href="{akar}assets/img/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="{akar}assets/css/style.css?v={V['css']}"></head>
<body><header class="kepala-situs"><a class="merek" href="{akar}">{LOGO}<span>PasFotoku</span></a></header>
<main class="isi" style="padding-top:56px"><h1>Halaman ini tidak ada</h1>
<p class="lede">Mungkin tautannya salah ketik atau halamannya sudah dipindah.</p>
<p><a class="tombol tombol-utama" href="{akar}">Buka alat ganti latar pas foto</a></p></main></body></html>
"""
    tulis("404.html", h404)

    tulis("sitemap.xml", '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "".join(
        f"  <url><loc>{SITUS}{s}</loc><lastmod>{HARI_INI}</lastmod></url>\n" for s in slugs) + "</urlset>\n")
    tulis("robots.txt", f"User-agent: *\nAllow: /\n\nSitemap: {SITUS}sitemap.xml\n")
    tulis("manifest.webmanifest", json.dumps({
        "name": "PasFotoku: ganti latar pas foto", "short_name": "PasFotoku", "lang": "id",
        "description": "Ganti latar pas foto jadi merah, biru, atau putih langsung di HP.",
        "start_url": "./", "scope": "./", "display": "standalone",
        "background_color": "#E8EBEE", "theme_color": "#172033",
        "icons": [
            {"src": "assets/img/ikon-192.png", "sizes": "192x192", "type": "image/png"},
            {"src": "assets/img/ikon-512.png", "sizes": "512x512", "type": "image/png"},
            {"src": "assets/img/ikon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"},
        ],
    }, ensure_ascii=False, indent=2))

    inti = ["./", f"assets/css/style.css?v={V['css']}", f"assets/js/app.js?v={V['app']}", f"assets/js/pdf.js?v={V['pdf']}",
            f"assets/js/worker.js?v={V['worker']}", "assets/fonts/instrument-sans.woff2", "assets/img/favicon.svg", "manifest.webmanifest"]
    ai = [f"{ORT}/ort-wasm-simd-threaded.wasm.gz", f"{ORT}/ort.wasm.bundle.min.js",
          f"assets/models/modnet-pasfoto.onnx?v={V['matte']}", f"assets/models/wajah.onnx?v={V['wajah']}"]
    sw = baca("_src/sw.template.js").replace("__VERSI__", VERSI_SITUS).replace("__INTI__", json.dumps(inti)).replace("__AI__", json.dumps(ai))
    tulis("sw.js", sw)
    print(f"{len(slugs)} halaman, versi {VERSI_SITUS}, unduhan AI {sum(UKURAN_BERKAS.values()) / 1048576:.1f} MB")


if __name__ == "__main__":
    bangun()
