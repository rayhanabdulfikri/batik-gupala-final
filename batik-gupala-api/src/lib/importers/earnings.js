// Parser ekspor "Pendapatan": sheet Detail pesanan, Laporan, dan Riwayat penarikan.
import { profilKualitas } from "../cleaning/kualitas.js";
import { bersihkanAngka, bersihkanId, bersihkanTeks, teksAtauNull } from "../cleaning/teks.js";
import { parseDate, parseDateTime, parseReportPeriod } from "./dates.js";
import { extractFeeComponents, INCOME_FEE_COLUMNS } from "./fees.js";
import { firstNonBlankIndex, headerAt, rowsToObjects, sheetRows } from "./workbook.js";

const DETAIL_COLUMNS = [
  "ID Pesanan/Penyesuaian", "Jenis transaksi", "Waktu pemesanan", "Waktu pembayaran pesanan",
  "Jumlah penyelesaian pembayaran", "Total Pendapatan", "Total pengembalian dana setelah diskon",
  "Total Biaya", "Biaya komisi platform", "Ongkir",
];

function splitFees(row) {
  const fees = extractFeeComponents(row);
  const kolom = {};
  const biayaLain = {};
  for (const [label, nilai] of Object.entries(fees)) {
    const nama = INCOME_FEE_COLUMNS[label];
    if (nama) kolom[nama] = nilai;
    else biayaLain[label] = nilai;
  }
  return { kolom, biayaLain };
}

export function parseEarnings(wb) {
  const withdrawalSheet = wb.Sheets["Riwayat penarikan"];
  if (!withdrawalSheet) {
    return { fatal: 'Sheet wajib "Riwayat penarikan" tidak ditemukan pada file Pendapatan.' };
  }

  const detailRows = sheetRows(wb.Sheets["Detail pesanan"]);
  const detailHeader = firstNonBlankIndex(detailRows);
  const detail = rowsToObjects(detailRows, detailHeader);
  const records = [];
  const rejected = [];

  for (const o of detail) {
    const reject = (alasan) => rejected.push({ baris: o.__row, alasan, sheet: "Detail pesanan" });
    const { id, rusak } = bersihkanId(o["ID Pesanan/Penyesuaian"]);
    const jenis = bersihkanTeks(o["Jenis transaksi"]);
    const waktuPembayaran = parseDate(o["Waktu pembayaran pesanan"]);
    if (!id) { reject("ID pesanan kosong"); continue; }
    if (rusak) { reject(`ID pesanan rusak (${id})`); continue; }
    if (!jenis) { reject("Jenis transaksi kosong"); continue; }
    if (!waktuPembayaran) {
      reject(`Waktu pembayaran pesanan tidak valid (${bersihkanTeks(o["Waktu pembayaran pesanan"]) || "kosong"})`);
      continue;
    }
    const { kolom, biayaLain } = splitFees(o);
    records.push({
      id_transaksi: id,
      jenis_transaksi: jenis,
      waktu_pembayaran: waktuPembayaran,
      waktu_pemesanan: parseDate(o["Waktu pemesanan"]),
      jumlah_penyelesaian: bersihkanAngka(o["Jumlah penyelesaian pembayaran"]),
      total_pendapatan: bersihkanAngka(o["Total Pendapatan"], { kosongJadiNull: true }),
      total_pengembalian_dana: bersihkanAngka(o["Total pengembalian dana setelah diskon"], { kosongJadiNull: true }),
      total_biaya: bersihkanAngka(o["Total Biaya"], { kosongJadiNull: true }),
      ongkir: bersihkanAngka(o.Ongkir, { kosongJadiNull: true }),
      ...Object.fromEntries(Object.values(INCOME_FEE_COLUMNS).map((k) => [k, kolom[k] ?? null])),
      biaya_lain: biayaLain,
    });
  }

  // Sheet Laporan: ringkasan bertingkat, kolom B-E = label per tingkat, kolom F = nilai.
  const summary = [];
  let periodeTeks = null;
  for (const r of sheetRows(wb.Sheets.Laporan)) {
    if (r[1] === "Periode") periodeTeks = r[5];
    const label = r[1] || r[2] || r[3] || r[4];
    const tingkat = r[1] ? 0 : r[2] ? 1 : r[3] ? 2 : 3;
    if (label && !["Periode", "Zona waktu", "Mata uang"].includes(label) && r[5] != null) {
      summary.push({ label: String(label).trim(), tingkat, nilai: bersihkanAngka(r[5]) });
    }
  }

  const withdrawals = [];
  const wdRows = sheetRows(withdrawalSheet);
  for (const w of rowsToObjects(wdRows, firstNonBlankIndex(wdRows))) {
    const reject = (alasan) => rejected.push({ baris: w.__row, alasan, sheet: "Riwayat penarikan" });
    const idReferensi = bersihkanId(w["ID referensi"]).id;
    const waktuPermintaan = parseDateTime(w["Waktu permintaan"]);
    if (!idReferensi) { reject("ID referensi penarikan kosong"); continue; }
    if (!waktuPermintaan) { reject("Waktu permintaan penarikan tidak valid"); continue; }
    const total = bersihkanAngka(w.Total);
    withdrawals.push({
      id_referensi: idReferensi,
      // Jenis kosong atau placeholder ("/", "-") ditentukan dari tanda nominal, sama dengan
      // aturan kalkulator Dana TikTok: Withdrawal selalu negatif, jadi nilai >= 0 adalah Earnings.
      jenis_transaksi: bersihkanTeks(w["Jenis transaksi"]) || (total >= 0 ? "Earnings" : "Withdrawal"),
      waktu_permintaan: waktuPermintaan,
      waktu_keberhasilan: parseDateTime(w["Waktu keberhasilan"]),
      total,
      status: bersihkanTeks(w.Status) || "Selesai",
      rekening_bank: teksAtauNull(w["Rekening bank"]),
    });
  }

  return {
    records,
    withdrawals,
    summary,
    periode: parseReportPeriod(periodeTeks),
    rejected,
    kualitas: {
      ...profilKualitas(detail, headerAt(detailRows, detailHeader), {
        kolomTerpilih: DETAIL_COLUMNS,
        kolomId: "ID Pesanan/Penyesuaian",
        kolomStatus: ["Jenis transaksi"],
      }),
      jumlahPenarikan: withdrawals.length,
      barisRingkasan: summary.length,
      periodeLaporan: periodeTeks ? String(periodeTeks) : null,
    },
  };
}
