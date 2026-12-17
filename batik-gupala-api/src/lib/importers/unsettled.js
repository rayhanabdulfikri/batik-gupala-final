// Parser ekspor "Status pembayaran" (Onhold/Unsettled, sheet "Pesanan yang belum ...").
import { profilKualitas } from "../cleaning/kualitas.js";
import { bersihkanAngka, bersihkanId, bersihkanTeks, teksAtauNull } from "../cleaning/teks.js";
import { parseDate, parseDateTime } from "./dates.js";
import { extractFeeComponents, PLATFORM_FEE_COMPONENTS } from "./fees.js";
import { headerAt, rowsToObjects, sheetRows } from "./workbook.js";

const SELECTED_COLUMNS = [
  "Jenis transaksi", "ID Pesanan/Penyesuaian", "ID pesanan terkait", "Waktu pembuatan transaksi",
  "Estimasi jumlah penyelesaian pembayaran", "Estimasi waktu penyelesaian pembayaran",
  "Alasan penunggakan penyelesaian pembayaran", "Waktu pemesanan", "ID SKU", "Nama produk",
  "Jumlah", "Total Pendapatan",
];

export function parseUnsettled(wb) {
  const sheetName = wb.SheetNames.find((n) => n.startsWith("Pesanan yang belum"));
  const rows = sheetRows(wb.Sheets[sheetName]);
  const headerIndex = rows.findIndex((r) => String(r[0] ?? "").trim() === "Jenis transaksi");
  if (headerIndex < 0) {
    return { fatal: "Header tabel (Jenis transaksi) tidak ditemukan pada file Status pembayaran." };
  }
  const downloaded = rows.find((r) =>
    String(r[0] ?? "").trim().toLowerCase().startsWith("waktu pengunduhan"),
  );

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

  const waktuTeks = downloaded ? downloaded[1] : null;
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
