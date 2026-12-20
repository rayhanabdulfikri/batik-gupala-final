import { pool } from "../config/db.js";

// Semua query memakai parameter ($1, $2, ...), tidak pernah menyambung string input.
// waktu_dibuat disimpan dalam WIB, jadi filter tanggal cukup dibandingkan langsung.
function buildWhere({ status, dateFrom, dateTo, q }) {
  const where = [];
  const params = [];
  if (status) {
    params.push(status);
    where.push(`p.status = $${params.length}`);
  }
  if (dateFrom) {
    params.push(dateFrom);
    where.push(`p.waktu_dibuat >= $${params.length}::date`);
  }
  if (dateTo) {
    params.push(dateTo);
    where.push(`p.waktu_dibuat < $${params.length}::date + 1`);
  }
  if (q) {
    params.push(`%${q}%`);
    where.push(`p.id_pesanan LIKE $${params.length}`);
  }
  return { sql: where.length ? `WHERE ${where.join(" AND ")}` : "", params };
}

export async function findAll({ status, dateFrom, dateTo, q, limit, offset }) {
  const where = buildWhere({ status, dateFrom, dateTo, q });
  const n = where.params.length;

  const [{ rows }, { rows: countRows }] = await Promise.all([
    pool.query(
      `SELECT p.id_pesanan, p.status, p.substatus, p.jenis_pesanan, p.metode_pembayaran,
              p.nilai_pesanan, p.ongkir_setelah_diskon, p.waktu_dibuat, p.waktu_dibayar,
              p.waktu_dibatalkan, p.jasa_kirim, p.provinsi, p.kota,
              i.jumlah_sku, i.jumlah_barang, i.jumlah_retur, i.subtotal_setelah_diskon,
              i.kanal_pesanan, i.creator_handle, i.kelompok_status
         FROM pesanan p
         LEFT JOIN LATERAL (
           SELECT count(*)::int AS jumlah_sku,
                  sum(jumlah)::int AS jumlah_barang,
                  sum(jumlah_retur)::int AS jumlah_retur,
                  sum(subtotal_setelah_diskon) AS subtotal_setelah_diskon,
                  min(kanal_pesanan) AS kanal_pesanan,
                  max(creator_handle) AS creator_handle,
                  array_agg(DISTINCT kelompok_status) FILTER (WHERE kelompok_status IS NOT NULL)
                    AS kelompok_status
             FROM item_pesanan
            WHERE id_pesanan = p.id_pesanan
         ) i ON true
         ${where.sql}
        ORDER BY p.waktu_dibuat DESC, p.id_pesanan DESC
        LIMIT $${n + 1} OFFSET $${n + 2}`,
      [...where.params, limit, offset],
    ),
    pool.query(`SELECT count(*)::int AS total FROM pesanan p ${where.sql}`, where.params),
  ]);

  return { rows, total: countRows[0].total };
}
