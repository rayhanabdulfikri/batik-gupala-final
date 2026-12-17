// Mengosongkan data bisnis. Akun, pengaturan, laporan tersimpan, dan insight tidak disentuh.
import { PRODUCT_TYPES } from "../constants.js";

export const BUSINESS_TABLES = [
  "item_pesanan",
  "pesanan",
  "sku",
  "katalog_produk",
  "performa_produk",
  "laporan_produk",
  "produk",
  "income_detail",
  "riwayat_penarikan",
  "ringkasan_pendapatan",
  "onhold_unsettled",
  "snapshot_onhold",
  "invoice_iklan",
  "pengeluaran",
  "kampanye",
  "baris_ditolak_impor",
  "riwayat_impor",
];

export async function clearBusinessData(db) {
  await db.query(`TRUNCATE ${BUSINESS_TABLES.join(", ")} RESTART IDENTITY`);
  // Kategori tambahan penjual dihapus, kategori awal dipertahankan (sama dengan client).
  await db.query("DELETE FROM kategori_produk WHERE kode <> ALL($1::text[])", [
    Object.keys(PRODUCT_TYPES),
  ]);
  await db.query("UPDATE pengaturan_toko SET sumber_data = 'empty', diperbarui_pada = now()");
}
