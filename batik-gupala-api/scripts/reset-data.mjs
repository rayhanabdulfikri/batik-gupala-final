/*
 * Mengosongkan seluruh data di database, menyisakan HANYA akun login
 * ("user", account, verification) dan catatan migrasi (pgmigrations).
 *
 * Default (tanpa --keep-master):
 *   kategori_produk, ai_knowledge_chunk, pengaturan_toko, session, dan semua data bisnis dihapus.
 *
 * Dengan --keep-master:
 *   kategori bawaan KMJ/HEM/KAIN, ai_knowledge_chunk, dan pengaturan_toko dipertahankan.
 *
 * Jalankan tanpa --yes untuk melihat jumlah baris (dry run, tidak mengubah apa pun):
 *   node --env-file=.env scripts/reset-data.mjs
 *
 * Setelah yakin:
 *   node --env-file=.env scripts/reset-data.mjs --yes
 *
 * Di produksi:
 *   docker compose exec api node scripts/reset-data.mjs --yes
 */
import { pool } from "../src/config/db.js";

// Tabel data yang selalu dihapus.
const TABEL_BISNIS = [
  "aktivitas",
  "baris_ditolak_impor",
  "csv_chunk",
  "file_csv",
  "income_detail",
  "insight",
  "invoice_iklan",
  "item_pesanan",
  "kampanye",
  "katalog_produk",
  "laporan",
  "laporan_produk",
  "notifikasi",
  "onhold_unsettled",
  "pengeluaran",
  "performa_produk",
  "pesanan",
  "preferensi_pengguna",
  "produk",
  "ringkasan_pendapatan",
  "riwayat_impor",
  "riwayat_penarikan",
  "session",
  "sku",
  "snapshot_onhold",
];

// Tabel master yang hanya disimpan bila --keep-master dipakai.
const TABEL_MASTER = ["kategori_produk", "ai_knowledge_chunk", "pengaturan_toko"];

const TABEL_DIPERTAHANKAN = ["user", "account", "verification", "pgmigrations"];
const KATEGORI_BAWAAN = ["KMJ", "HEM", "KAIN"];

const ya = process.argv.includes("--yes");
const simpanMaster = process.argv.includes("--keep-master");
const tabelDihapus = simpanMaster ? TABEL_BISNIS : [...TABEL_BISNIS, ...TABEL_MASTER];

async function hitung(tabel) {
  const { rows } = await pool.query(`SELECT count(*)::int AS n FROM ${tabel}`);
  return rows[0].n;
}

const sebelum = {};
for (const tabel of tabelDihapus) sebelum[tabel] = await hitung(tabel);
const totalData = Object.values(sebelum).reduce((a, b) => a + b, 0);
const akun = await hitung('"user"');

console.log(`Mode: ${ya ? "EKSEKUSI" : "DRY RUN (tidak mengubah data)"}`);
console.log(`Master: ${simpanMaster ? "dipertahankan" : "dihapus (hanya akun login tersisa)"}`);
console.log(`Akun login dipertahankan: ${akun}`);
console.log(`Total baris yang dihapus: ${totalData}\n`);

console.log("Akan dihapus:");
for (const [tabel, n] of Object.entries(sebelum)) {
  if (n > 0) console.log(`  ${tabel.padEnd(22)} ${n}`);
}

console.log(`\nDipertahankan: ${TABEL_DIPERTAHANKAN.join(", ")}`);
if (simpanMaster) {
  console.log(`Master dipertahankan: kategori ${KATEGORI_BAWAAN.join(", ")}, ai_knowledge_chunk, pengaturan_toko`);
}

if (!ya) {
  console.log("\nJalankan ulang dengan --yes untuk benar-benar mengosongkan.");
  await pool.end();
  process.exit(0);
}

const client = await pool.connect();
try {
  await client.query("BEGIN");
  await client.query(`TRUNCATE TABLE ${tabelDihapus.join(", ")} RESTART IDENTITY`);
  if (simpanMaster) {
    // Hanya kategori bawaan yang tersisa (sama seperti endpoint Kosongkan Data).
    await client.query(
      `DELETE FROM kategori_produk WHERE kode <> ALL($1::text[])`,
      [KATEGORI_BAWAAN],
    );
    await client.query(
      "UPDATE pengaturan_toko SET sumber_data = 'empty', diperbarui_pada = now()",
    );
  }
  await client.query("COMMIT");
  console.log("\nSelesai. Database sudah bersih.");
} catch (error) {
  await client.query("ROLLBACK");
  console.error(`\nGagal, tidak ada yang berubah: ${error.message}`);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
