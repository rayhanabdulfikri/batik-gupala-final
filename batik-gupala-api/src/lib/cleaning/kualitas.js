// Port cek_kualitas_data dari cleaning data/cek_kualitas.py.
// Hasilnya disimpan di riwayat_impor.kualitas dan ditampilkan di halaman Kualitas Data.
import { bersihkanTeks } from "./teks.js";

const bulat1 = (n) => Math.round(n * 10) / 10;

function hitungNilai(baris, kolom, batas) {
  const jumlah = new Map();
  for (const b of baris) {
    const nilai = bersihkanTeks(b[kolom]) || "(Kosong)";
    jumlah.set(nilai, (jumlah.get(nilai) ?? 0) + 1);
  }
  return [...jumlah]
    .sort((a, b) => b[1] - a[1])
    .slice(0, batas)
    .map(([nilai, n]) => ({ nilai, jumlah: n }));
}

/**
 * @param {object[]} baris      baris mentah (kunci = nama kolom di file)
 * @param {string[]} header     header yang terbaca di file
 * @param {object}   opsi
 * @param {string[]} opsi.kolomTerpilih  kolom yang diharapkan ada (SELECTED_COLUMNS)
 * @param {string}   [opsi.kolomId]      kolom ID untuk menghitung nilai unik
 * @param {string[]} [opsi.kolomStatus]  kolom yang dihitung distribusi nilainya
 * @param {string[]} [opsi.kolomWilayah] kolom wilayah, 20 variasi teratas
 */
export function profilKualitas(baris, header, opsi) {
  const { kolomTerpilih, kolomId, kolomStatus = [], kolomWilayah = [] } = opsi;
  const tersedia = new Set(header.map((h) => String(h ?? "").trim()));
  const kolomAda = kolomTerpilih.filter((k) => tersedia.has(k));
  const total = baris.length;

  const tandaBaris = new Set();
  let duplikatBarisPenuh = 0;
  for (const b of baris) {
    const tanda = JSON.stringify(kolomAda.map((k) => b[k] ?? null));
    if (tandaBaris.has(tanda)) duplikatBarisPenuh += 1;
    else tandaBaris.add(tanda);
  }

  const nilaiKosong = kolomAda.map((kolom) => {
    const jumlah = baris.filter((b) => !bersihkanTeks(b[kolom])).length;
    return { kolom, jumlah, persen: total ? bulat1((jumlah / total) * 100) : 0 };
  });

  return {
    totalBaris: total,
    kolomCocok: kolomAda.length,
    kolomDiharapkan: kolomTerpilih.length,
    kolomHilang: kolomTerpilih.filter((k) => !tersedia.has(k)),
    duplikatBarisPenuh,
    ...(kolomId && tersedia.has(kolomId) && {
      idUnik: new Set(baris.map((b) => bersihkanTeks(b[kolomId])).filter(Boolean)).size,
    }),
    nilaiKosong,
    distribusiStatus: Object.fromEntries(
      kolomStatus.filter((k) => tersedia.has(k)).map((k) => [k, hitungNilai(baris, k, 50)]),
    ),
    variasiWilayah: Object.fromEntries(
      kolomWilayah.filter((k) => tersedia.has(k)).map((k) => [k, hitungNilai(baris, k, 20)]),
    ),
  };
}

export function hitungDistribusi(nilai) {
  const jumlah = {};
  for (const n of nilai) jumlah[n] = (jumlah[n] ?? 0) + 1;
  return jumlah;
}
