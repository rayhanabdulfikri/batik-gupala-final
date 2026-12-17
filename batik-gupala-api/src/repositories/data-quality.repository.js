// Angka untuk halaman Kualitas Data.
import { pool } from "../config/db.js";
import { POLA_INGGRIS_SQL } from "../lib/cleaning/wilayah.js";

export async function batchStats(jenis) {
  const { rows } = await pool.query(
    `SELECT count(*)::int AS total_batch,
            coalesce(sum(diterima), 0)::int AS diterima,
            coalesce(sum(duplikat), 0)::int AS duplikat,
            coalesce(sum(ditolak), 0)::int AS ditolak,
            count(*) FILTER (WHERE status <> 'Gagal')::int AS batch_sesuai_skema,
            max(waktu) AS pembaruan_terakhir
       FROM riwayat_impor
      WHERE $1::text IS NULL OR jenis = $1`,
    [jenis ?? null],
  );
  return rows[0];
}

// Jenis file yang pernah berhasil diimpor.
export async function importedKinds() {
  const { rows } = await pool.query(
    "SELECT DISTINCT jenis FROM riwayat_impor WHERE jenis IS NOT NULL AND status <> 'Gagal'",
  );
  return rows.map((r) => r.jenis);
}

// Masalah yang terlihat dari data tersimpan, bukan dari riwayat impor.
export async function dataIssues() {
  const { rows } = await pool.query(
    `SELECT
       (SELECT count(*) FROM pesanan WHERE provinsi IS NULL)::int AS provinsi_kosong,
       (SELECT count(*) FROM pesanan WHERE kota ~* $1 OR provinsi ~* $1)::int AS wilayah_belum_baku,
       (SELECT count(*) FROM item_pesanan WHERE kelompok_status = 'Lainnya')::int AS status_perlu_dicek,
       (SELECT count(*) FROM katalog_produk WHERE hpp = 0 OR hpp_dummy)::int AS produk_tanpa_hpp`,
    [POLA_INGGRIS_SQL],
  );
  return rows[0];
}

// Profil kualitas (riwayat_impor.kualitas) dari batch terakhir yang tidak gagal.
export async function latestProfile(jenis) {
  const { rows } = await pool.query(
    `SELECT id, jenis, nama_file, waktu, kualitas
       FROM riwayat_impor
      WHERE status <> 'Gagal' AND ($1::text IS NULL OR jenis = $1)
      ORDER BY waktu DESC, id DESC
      LIMIT 1`,
    [jenis ?? null],
  );
  return rows[0] ?? null;
}
