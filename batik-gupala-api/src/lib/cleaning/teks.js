// Port fungsi pembersihan teks, angka, dan ID dari folder "cleaning data":
// bersihkan_teks dan bersihkan_angka (bersihkan_pesanan.py), bersihkan_id (wrangling.py).

// "/" dipakai ekspor TikTok untuk nilai kosong, sisanya placeholder dari pandas.
const NILAI_KOSONG = new Set(["", "nan", "none", "-", "/"]);

// Rapikan spasi berlebih. Nilai kosong/placeholder menjadi string kosong.
export function bersihkanTeks(nilai) {
  const teks = String(nilai ?? "").replace(/\s+/g, " ").trim();
  return NILAI_KOSONG.has(teks.toLowerCase()) ? "" : teks;
}

export const teksAtauNull = (nilai) => bersihkanTeks(nilai) || null;

// Buang "Rp" dan pemisah ribuan koma lalu ubah ke angka.
// Kosong atau tidak terbaca menjadi 0 (sama dengan fillna(0) di script Python),
// kecuali kosongJadiNull = true.
export function bersihkanAngka(nilai, { kosongJadiNull = false } = {}) {
  const kosong = kosongJadiNull ? null : 0;
  if (typeof nilai === "number") return Number.isFinite(nilai) ? nilai : kosong;
  const teks = bersihkanTeks(nilai)
    .replace(/rp\s*/gi, "")
    .replace(/,/g, "")
    .replace(/\s/g, "");
  if (!teks) return kosong;
  const angka = Number(teks);
  if (Number.isFinite(angka)) return angka;
  // Cadangan seperti client: ambil digit, titik, dan minus saja.
  const cadangan = Number(teks.replace(/[^\d.-]/g, ""));
  return Number.isFinite(cadangan) && /\d/.test(teks) ? cadangan : kosong;
}

// ID 18-19 digit: buang akhiran ".0" dari Excel. Notasi ilmiah (5.76E+17) berarti
// ID sudah rusak karena file pernah dibuka dan disimpan ulang di Excel.
export function bersihkanId(nilai) {
  const teks = bersihkanTeks(nilai).replace(/\.0$/, "");
  if (!teks) return { id: "", rusak: false };
  return { id: teks, rusak: /e[+-]?\d+$/i.test(teks) };
}

// Setara str.title() di Python: huruf pertama tiap kata kapital, sisanya kecil.
export function titleCase(teks) {
  return String(teks)
    .toLowerCase()
    .replace(/(^|[^a-zà-ÿ])([a-zà-ÿ])/g, (_, awal, huruf) => awal + huruf.toUpperCase());
}
