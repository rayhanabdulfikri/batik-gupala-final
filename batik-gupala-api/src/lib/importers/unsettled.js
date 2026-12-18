// Parser ekspor "Status pembayaran" (Onhold/Unsettled): file asli ("Pesanan yang belum ...") atau hasil cleaning.
import { profilKualitas } from "../cleaning/kualitas.js";
import { bersihkanAngka, bersihkanId, bersihkanTeks, teksAtauNull } from "../cleaning/teks.js";
import { parseDate, parseDateTime } from "./dates.js";
import { extractFeeComponents, PLATFORM_FEE_COMPONENTS } from "./fees.js";
import { findUnsettledSheet, headerAt, rowsToObjects, sheetRows } from "./workbook.js";

const SELECTED_COLUMNS = [
  "Jenis transaksi", "ID Pesanan/Penyesuaian", "ID pesanan terkait", "Waktu pembuatan transaksi",
  "Estimasi jumlah penyelesaian pembayaran", "Estimasi waktu penyelesaian pembayaran",
  "Alasan penunggakan penyelesaian pembayaran", "Waktu pemesanan", "ID SKU", "Nama produk",
  "Jumlah", "Total Pendapatan",
];

// Waktu pengunduhan ada di atas tabel pada ekspor asli ("Waktu pengunduhan: ...") dan di sheet
// "Metadata" pada file hasil cleaning ("Downloaded at (downloadedAt)").
function findDownloadedAt(wb, rows) {
  const isLabel = (r) => /^(waktu pengunduhan|downloaded at)/i.test(String(r?.[0] ?? "").trim());
  const diSheet = rows.find(isLabel);
  if (diSheet) return diSheet[1];
  const metadata = wb.SheetNames.find((n) => n.toLowerCase() === "metadata");
  return metadata ? sheetRows(wb.Sheets[metadata]).find(isLabel)?.[1] : undefined;
}

export function parseUnsettled(wb) {
  const rows = sheetRows(wb.Sheets[findUnsettledSheet(wb)]);
  // Header dicari lewat "Jenis transaksi"; sheet Onhold_unsettle_order bisa tanpa kolom itu,
  // jadi cadangannya "ID Pesanan/Penyesuaian" (sama dengan client).
  const adaKolom = (nama) => (r) => (r || []).some((c) => String(c ?? "").trim() === nama);
  let headerIndex = rows.findIndex(adaKolom("Jenis transaksi"));
  if (headerIndex < 0) headerIndex = rows.findIndex(adaKolom("ID Pesanan/Penyesuaian"));
  if (headerIndex < 0) {
    return {
      fatal: "Header tabel (Jenis transaksi atau ID Pesanan/Penyesuaian) tidak ditemukan pada file Status pembayaran.",
    };
  }
  const waktuTeks = findDownloadedAt(wb, rows) ?? null;

  const objects = rowsToObjects(rows, headerIndex);
  const records = [];
  const rejected = [];
  for (const o of objects) {
    const jenis = bersihkanTeks(o["Jenis transaksi"]) || "Pesanan";
    const idTransaksi = bersihkanId(o["ID Pesanan/Penyesuaian"]).id;
    const idTerkait = bersihkanId(o["ID pesanan terkait"]).id;
    const idPesanan =
      idTerkait || (jenis.toLowerCase() === "pesanan" ? idTransaksi : "") || idTransaksi;
    if (!idPesanan) {
      rejected.push({ baris: o.__row, alasan: "ID pesanan kosong" });
      continue;
    }
    const fees = extractFeeComponents(o);
    records.push({
      id_transaksi: idTransaksi || null,
      jenis_transaksi: jenis,
      id_pesanan: idPesanan,
      id_pesanan_terkait: idTerkait || null,
      id_sku: bersihkanId(o["ID SKU"]).id || null,
      nama_produk: teksAtauNull(o["Nama produk"]),
      nama_sku: teksAtauNull(o["Nama SKU"]),
      waktu_pembuatan_transaksi: parseDate(o["Waktu pembuatan transaksi"]),
      estimasi_jumlah_penyelesaian: bersihkanAngka(o["Estimasi jumlah penyelesaian pembayaran"]),
      estimasi_waktu_penyelesaian: teksAtauNull(o["Estimasi waktu penyelesaian pembayaran"]),
      alasan_penunggakan: bersihkanTeks(o["Alasan penunggakan penyelesaian pembayaran"]) || "Menunggu",
      waktu_pemesanan: parseDate(o["Waktu pemesanan"]),
      waktu_pengiriman: parseDate(o["Waktu pengiriman pesanan"]),
      tanggal_pengantaran: parseDate(o["Tanggal pengantaran pesanan"]),
      jumlah: Math.round(bersihkanAngka(o.Jumlah)),
      total_pendapatan: bersihkanAngka(o["Total Pendapatan"]),
      ...Object.fromEntries(PLATFORM_FEE_COMPONENTS.map(([label, kolom]) => [kolom, fees[label] ?? 0])),
    });
  }

  return {
    records,
    rejected,
    waktuPengunduhan: parseDateTime(waktuTeks),
    kualitas: {
      ...profilKualitas(objects, headerAt(rows, headerIndex), {
        kolomTerpilih: SELECTED_COLUMNS,
        kolomId: "ID Pesanan/Penyesuaian",
        kolomStatus: ["Jenis transaksi", "Alasan penunggakan penyelesaian pembayaran"],
      }),
      waktuPengunduhan: waktuTeks ? String(waktuTeks) : null,
    },
  };
}
