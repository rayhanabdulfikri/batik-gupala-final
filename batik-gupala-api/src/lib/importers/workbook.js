// Membaca file .xlsx/.xls/.csv dan mendeteksi jenis ekspor TikTok Shop.
// Logika deteksi disamakan dengan batik-gupala-app/src/utils/importers.js.
import * as XLSX from "xlsx";
import * as cptable from "xlsx/dist/cpexcel.full.mjs";
import { isProductListMatrix } from "./product-list.js";

// Tabel codepage dibutuhkan untuk CSV non-UTF-8; tanpa ini SheetJS juga mencetak peringatan di log.
XLSX.set_cptable(cptable);

export function readWorkbook(buffer, fileName) {
  const isCsv = fileName.toLowerCase().endsWith(".csv");
  // raw:true untuk CSV supaya ID 18-19 digit tidak dibaca sebagai angka lalu dibulatkan.
  const wb = XLSX.read(buffer, { type: "buffer", raw: isCsv, codepage: 65001 });
  return normalizeWorkbook(wb);
}

// Beberapa ekspor menyimpan dimensi sheet yang salah: hitung ulang dari isi sel.
function normalizeWorkbook(wb) {
  for (const ws of Object.values(wb.Sheets)) {
    const range = { s: { r: 0, c: 0 }, e: { r: 0, c: 0 } };
    let any = false;
    for (const key of Object.keys(ws)) {
      if (key[0] === "!") continue;
      any = true;
      const cell = XLSX.utils.decode_cell(key);
      range.e.r = Math.max(range.e.r, cell.r);
      range.e.c = Math.max(range.e.c, cell.c);
    }
    if (any) ws["!ref"] = XLSX.utils.encode_range(range);
  }
  return wb;
}

// Baris kosong ikut dibaca (blankrows) supaya indeks array = nomor baris Excel - 1.
// Dengan begitu nomor baris yang ditolak selalu sama dengan yang dilihat pengguna di Excel.
export const sheetRows = (ws, { raw = false } = {}) =>
  ws ? XLSX.utils.sheet_to_json(ws, { header: 1, raw, defval: null, blankrows: true }) : [];

const isBlankRow = (r) => !r || r.every((v) => v == null || String(v).trim() === "");

export const firstNonBlankIndex = (rows) => Math.max(0, rows.findIndex((r) => !isBlankRow(r)));

export const headerAt = (rows, index) => (rows[index] || []).map((h) => String(h ?? "").trim());

// Baris array -> objek berkunci nama kolom. __row = nomor baris di Excel (mulai 1).
// skip = jumlah baris non-data tepat di bawah header (misalnya baris deskripsi kolom).
export function rowsToObjects(rows, headerIndex = 0, skip = 0) {
  const header = headerAt(rows, headerIndex);
  const objects = [];
  for (let i = headerIndex + 1 + skip; i < rows.length; i += 1) {
    const r = rows[i];
    if (isBlankRow(r)) continue;
    const obj = { __row: i + 1 };
    header.forEach((h, c) => {
      if (h) obj[h] = r[c];
    });
    objects.push(obj);
  }
  return objects;
}

// Sheet "Status pembayaran", sama dengan client: ekspor asli ("Pesanan yang belum dibayar ..."),
// sheet bernama "Onhold_unsettle_order", atau hasil cleaning (mis. "Cleaned_Data") yang
// kolomnya tetap sama dengan ekspor asli.
export function findUnsettledSheet(wb) {
  const asli = wb.SheetNames.find((n) => n.startsWith("Pesanan yang belum") || /onhold|unsettle/i.test(n));
  if (asli) return asli;
  return wb.SheetNames.find((n) =>
    sheetRows(wb.Sheets[n])
      .slice(0, 10)
      .some((r) => (r || []).includes("Jenis transaksi") && (r || []).includes("Estimasi jumlah penyelesaian pembayaran")),
  );
}

export function detectFileKind(wb) {
  const names = wb.SheetNames;
  if (names.includes("OrderSKUList")) return "orders";
  if (names.includes("Detail pesanan") && names.includes("Laporan")) return "earnings";
  if (findUnsettledSheet(wb)) return "unsettled";

  const firstRows = sheetRows(wb.Sheets[names[0]]);
  if (firstRows.slice(0, 10).some((r) => (r || []).includes("Invoice No."))) return "invoice";

  const plSheet = names.includes("Sheet1") ? "Sheet1" : names[0];
  if (isProductListMatrix(sheetRows(wb.Sheets[plSheet], { raw: true }))) {
    return "productList";
  }

  // CSV/sheet tunggal hasil ekspor "Semua pesanan" yang sudah dibersihkan.
  const header = headerAt(firstRows, firstNonBlankIndex(firstRows));
  if (names.length === 1 && header.includes("Order ID") && header.includes("Seller SKU")) {
    return "orders";
  }
  return "unknown";
}
