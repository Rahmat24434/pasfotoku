# PasFotoku

Ganti latar pas foto jadi merah, biru, atau putih langsung di browser: https://rahmat24434.github.io/pasfotoku/

- AI pemisah latar (MODNet) dan pendeteksi wajah (Ultra-Light Face Detector) berjalan di perangkat pengguna lewat ONNX Runtime Web. Foto tidak diunggah ke server.
- Ukuran 2x3, 3x4, 4x6, 3,5x4,5, atau ukuran bebas (mm/piksel); unduh JPG 300 dpi dengan batas ukuran berkas.
- Lembar cetak 4R (JPG) dan A4 (PDF) dengan garis potong.

## Struktur

- `_src/build.py` membuat semua halaman, `sitemap.xml`, `manifest.webmanifest`, dan `sw.js` (dari `_src/sw.template.js`).
- `_src/gambar.py` membuat ikon dan `assets/img/og.png`.
- `assets/js/app.js` antarmuka, `assets/js/worker.js` pekerja AI, `assets/js/pdf.js` penulis PDF lembar cetak.
- `assets/models/modnet-pasfoto.onnx`: MODNet dengan bobot besar disimpan int8 dan sisanya float16 (hitungan tetap float32); hasilnya praktis sama dengan model asli.

Jalankan `python3 _src/build.py` setiap kali mengubah isi halaman atau aset.

## Lisensi pihak ketiga

Lihat folder `LISENSI/`: MODNet (Apache 2.0), Ultra-Light Face Detector (MIT), onnxruntime-web (MIT), Instrument Sans (SIL OFL 1.1).
