import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Migrasi awal memakai db/schema.sql sebagai satu-satunya sumber.
// Perubahan skema berikutnya: buat migrasi baru (npm run migrate:create <nama>),
// jangan edit file ini setelah dijalankan di staging.
const schemaPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../db/schema.sql",
);

export const up = (pgm) => {
  pgm.sql(readFileSync(schemaPath, "utf8"));
};

export const down = (pgm) => {
  pgm.sql(`
    DROP TABLE IF EXISTS csv_chunk, file_csv, insight, laporan, notifikasi, aktivitas,
      baris_ditolak_impor, riwayat_impor, kampanye, pengeluaran, invoice_iklan, onhold_unsettled,
      snapshot_onhold, income_detail, ringkasan_pendapatan, riwayat_penarikan, item_pesanan, pesanan,
      sku, performa_produk, laporan_produk, produk, katalog_produk, kategori_produk, pengaturan_toko,
      preferensi_pengguna, verification, account, session, "user" CASCADE;
  `);
};
