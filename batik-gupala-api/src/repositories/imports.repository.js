// Riwayat impor (tabel riwayat_impor dan baris_ditolak_impor).
import { pool } from "../config/db.js";

const selectRiwayat = (extra = "") => `
  SELECT r.id, r.waktu, r.jenis, r.nama_file, r.ukuran_byte, r.diterima, r.duplikat, r.ditolak,
         r.status, r.pesan_galat, r.id_pengguna, u.name AS nama_pengguna${extra}
    FROM riwayat_impor r
    LEFT JOIN "user" u ON u.id = r.id_pengguna`;

export async function insert(db, riwayat) {
  const { rows } = await db.query(
    `INSERT INTO riwayat_impor
       (jenis, nama_file, ukuran_byte, diterima, duplikat, ditolak, status, pesan_galat, kualitas, id_pengguna)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING id, waktu`,
    [
      riwayat.jenis, riwayat.namaFile, riwayat.ukuranByte, riwayat.diterima, riwayat.duplikat,
      riwayat.ditolak, riwayat.status, riwayat.pesanGalat, riwayat.kualitas ?? {}, riwayat.idPengguna,
    ],
  );
  return rows[0];
}

export async function insertRejectedRows(db, idImpor, rejected) {
  if (!rejected.length) return;
  await db.query(
    `INSERT INTO baris_ditolak_impor (id_impor, sheet, nomor_baris, alasan)
     SELECT $2, sheet, nomor_baris, alasan
       FROM jsonb_to_recordset($1::jsonb) AS x(sheet text, nomor_baris integer, alasan text)
     ON CONFLICT DO NOTHING`,
    [
      JSON.stringify(rejected.map((r) => ({ sheet: r.sheet ?? "", nomor_baris: r.baris, alasan: r.alasan }))),
      idImpor,
    ],
  );
}

function buildWhere({ q, jenis, status }) {
  const where = [];
  const params = [];
  if (q) {
    params.push(`%${q}%`);
    where.push(`(r.id::text ILIKE $${params.length} OR r.nama_file ILIKE $${params.length})`);
  }
  if (jenis) {
    params.push(jenis);
    where.push(`r.jenis = $${params.length}`);
  }
  if (status) {
    params.push(status);
    where.push(`r.status = $${params.length}`);
  }
  return { sql: where.length ? `WHERE ${where.join(" AND ")}` : "", params };
}

export async function findAll({ q, jenis, status, limit, offset }) {
  const where = buildWhere({ q, jenis, status });
  const [{ rows }, { rows: count }] = await Promise.all([
    pool.query(
      `${selectRiwayat()} ${where.sql}
        ORDER BY r.waktu DESC, r.id DESC
        LIMIT $${where.params.length + 1} OFFSET $${where.params.length + 2}`,
      [...where.params, limit, offset],
    ),
    pool.query(`SELECT count(*)::int AS total FROM riwayat_impor r ${where.sql}`, where.params),
  ]);
  return { rows, total: count[0].total };
}

export async function findById(id) {
  const { rows } = await pool.query(
    `${selectRiwayat(", r.kualitas")} WHERE r.id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

export async function findRejectedRows(id, limit) {
  const { rows } = await pool.query(
    `SELECT sheet, nomor_baris, alasan FROM baris_ditolak_impor
      WHERE id_impor = $1 ORDER BY sheet, nomor_baris LIMIT $2`,
    [id, limit],
  );
  return rows;
}

export async function remove(id) {
  const { rowCount } = await pool.query("DELETE FROM riwayat_impor WHERE id = $1", [id]);
  return rowCount > 0;
}

// Kartu ringkasan halaman Impor Data.
export async function summary() {
  const { rows } = await pool.query(`
    SELECT count(*)::int AS total_batch,
           coalesce(sum(diterima), 0)::int AS baris_diproses,
           max(waktu) FILTER (WHERE status <> 'Gagal') AS terakhir_berhasil,
           count(*) FILTER (WHERE status = 'Gagal')::int AS impor_gagal
      FROM riwayat_impor`);
  return rows[0];
}

// Jumlah baris tersimpan dan waktu impor terakhir per jenis file.
export async function storedCounts() {
  const { rows } = await pool.query(`
    WITH terakhir AS (
      SELECT jenis, max(waktu) AS waktu FROM riwayat_impor WHERE jenis IS NOT NULL GROUP BY jenis
    ),
    snapshot_terbaru AS (
      SELECT id FROM snapshot_onhold
       ORDER BY waktu_pengunduhan DESC NULLS LAST, diimpor_pada DESC LIMIT 1
    )
    SELECT j.jenis, j.baris, t.waktu AS impor_terakhir
      FROM (VALUES
        ('orders', (SELECT count(*) FROM item_pesanan)),
        ('earnings', (SELECT count(*) FROM income_detail)),
        ('unsettled', (SELECT count(*) FROM onhold_unsettled WHERE id_snapshot IN (SELECT id FROM snapshot_terbaru))),
        ('productList', (SELECT count(*) FROM performa_produk WHERE sumber = 'Semua')),
        ('invoice', (SELECT count(*) FROM invoice_iklan))
      ) AS j(jenis, baris)
      LEFT JOIN terakhir t ON t.jenis = j.jenis`);
  return rows;
}
