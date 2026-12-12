// Penulis PDF kecil untuk lembar cetak: satu halaman, satu gambar JPEG yang dipakai berulang,
// garis potong tipis, dan catatan kecil dengan huruf Helvetica bawaan PDF.
const pt = (mm) => (mm * 72) / 25.4;
const f = (n) => (Math.round(n * 1000) / 1000).toString();
const lolos = (s) => s.replace(/[\\()]/g, (c) => '\\' + c).replace(/[^\x20-\x7e]/g, '');

export function buatPdf({ jpeg, lebarPx, tinggiPx, halamanMm, kotakMm, catatan }) {
  const enc = new TextEncoder();
  const bagian = [];
  const posisi = [];
  let panjang = 0;
  const tulis = (x) => {
    const b = typeof x === 'string' ? enc.encode(x) : x;
    bagian.push(b);
    panjang += b.length;
  };
  const objek = (n, isi) => {
    posisi[n] = panjang;
    tulis(`${n} 0 obj\n${isi}\nendobj\n`);
  };
  const W = pt(halamanMm.w), H = pt(halamanMm.h);

  tulis('%PDF-1.4\n%âãÏÓ\n');
  objek(1, '<< /Type /Catalog /Pages 2 0 R >>');
  objek(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  objek(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f(W)} ${f(H)}] /Resources << /XObject << /Im1 4 0 R >> /Font << /F1 6 0 R >> >> /Contents 5 0 R >>`);

  posisi[4] = panjang;
  tulis(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${lebarPx} /Height ${tinggiPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`);
  tulis(jpeg);
  tulis('\nendstream\nendobj\n');

  let isi = '';
  for (const k of kotakMm) {
    const x = pt(k.x), w = pt(k.w), h = pt(k.h), y = H - pt(k.y) - h;
    isi += `q ${f(w)} 0 0 ${f(h)} ${f(x)} ${f(y)} cm /Im1 Do Q\n`;
  }
  isi += '0.7 G 0.35 w\n';
  for (const k of kotakMm) {
    const x = pt(k.x), w = pt(k.w), h = pt(k.h), y = H - pt(k.y) - h;
    isi += `${f(x)} ${f(y)} ${f(w)} ${f(h)} re S\n`;
  }
  if (catatan) isi += `BT /F1 7 Tf 0.45 g ${f(pt(10))} ${f(pt(5))} Td (${lolos(catatan)}) Tj ET\n`;
  objek(5, `<< /Length ${isi.length} >>\nstream\n${isi}endstream`);
  objek(6, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');

  const awalXref = panjang;
  let xref = 'xref\n0 7\n0000000000 65535 f \n';
  for (let n = 1; n <= 6; n++) xref += `${String(posisi[n]).padStart(10, '0')} 00000 n \n`;
  tulis(xref);
  tulis(`trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n${awalXref}\n%%EOF\n`);

  const hasil = new Uint8Array(panjang);
  let o = 0;
  for (const b of bagian) { hasil.set(b, o); o += b.length; }
  return hasil;
}
