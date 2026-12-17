// Parser invoice iklan TikTok (header "Invoice No.").
import { profilKualitas } from "../cleaning/kualitas.js";
import { bersihkanAngka, bersihkanTeks, teksAtauNull } from "../cleaning/teks.js";
import { parseDate } from "./dates.js";
import { headerAt, rowsToObjects, sheetRows } from "./workbook.js";

const SELECTED_COLUMNS = [
  "Invoice No.", "Issue date", "Invoice amount (w/o tax)", "Total tax amount",
  "Invoice amount (w/ tax)", "Account name", "Currency", "Invoice status", "Payment status",
];

export function parseInvoices(wb) {
  const rows = sheetRows(wb.Sheets[wb.SheetNames[0]]);
  const headerIndex = rows.findIndex((r) => (r || []).includes("Invoice No."));
  if (headerIndex < 0) {
    return { fatal: "Header Invoice No. tidak ditemukan pada file invoice." };
  }
  const objects = rowsToObjects(rows, headerIndex);
  const records = [];
  const rejected = [];
  for (const o of objects) {
    const noInvoice = bersihkanTeks(o["Invoice No."]);
    const tanggal = parseDate(o["Issue date"]);
    if (!noInvoice) {
      rejected.push({ baris: o.__row, alasan: "Invoice No. kosong" });
      continue;
    }
    if (!tanggal) {
      rejected.push({ baris: o.__row, alasan: `Issue date tidak valid (${bersihkanTeks(o["Issue date"]) || "kosong"})` });
      continue;
    }
    const tanpaPajak = bersihkanAngka(o["Invoice amount (w/o tax)"]);
    const pajak = bersihkanAngka(o["Total tax amount"]);
    records.push({
      no_invoice: noInvoice,
      tanggal_terbit: tanggal,
      jumlah_tanpa_pajak: tanpaPajak,
      total_pajak: pajak,
      jumlah_dengan_pajak: bersihkanAngka(o["Invoice amount (w/ tax)"]) || tanpaPajak + pajak,
      nama_akun: teksAtauNull(o["Account name"]),
      mata_uang: bersihkanTeks(o.Currency) || "IDR",
      status_invoice: teksAtauNull(o["Invoice status"]),
      status_pembayaran: teksAtauNull(o["Payment status"]),
      sisa_tagihan: bersihkanAngka(o["Unpaid amount"], { kosongJadiNull: true }),
      id_grup_invoice: teksAtauNull(o["Invoice group ID"]),
      no_laporan_transaksi: teksAtauNull(o["Linked transaction report No."]),
    });
  }
  return {
    records,
    rejected,
    kualitas: profilKualitas(objects, headerAt(rows, headerIndex), {
      kolomTerpilih: SELECTED_COLUMNS,
      kolomId: "Invoice No.",
      kolomStatus: ["Invoice status", "Payment status"],
    }),
  };
}
