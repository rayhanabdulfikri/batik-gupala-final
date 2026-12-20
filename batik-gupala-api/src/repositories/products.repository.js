import { pool } from "../config/db.js";

// Katalog produk per SKU ID (satu baris per id_sku), dihitung sama dengan halaman Produk di client:
// - hargaJual: transaksi terbaru SKU tersebut (harga satuan − diskon penjual per unit), bila belum ada pakai harga katalog
// - terjual  : jumlah − retur SKU tersebut, tanpa baris Batal dan Retur / Refund (hasil cleaning data)
// - margin   : (hargaJual − hpp) / hargaJual, hanya bila HPP dan harga sudah ada
// SKU ID dengan Seller SKU sama tetap ditampilkan terpisah, tidak digabung.
const PRODUK_CTE = `
  WITH harga_terakhir AS (
    SELECT DISTINCT ON (ip.id_sku)
           ip.id_sku,
           round(ip.harga_satuan - COALESCE(ip.diskon_penjual, 0) / ip.jumlah) AS harga
      FROM item_pesanan ip
      JOIN pesanan p ON p.id_pesanan = ip.id_pesanan
     WHERE ip.id_sku IS NOT NULL AND ip.jumlah > 0 AND ip.harga_satuan > 0
     ORDER BY ip.id_sku, p.waktu_dibuat DESC, p.id_pesanan DESC
  ),
  penjualan AS (
    SELECT ip.id_sku, sum(ip.jumlah - ip.jumlah_retur)::int AS terjual
      FROM item_pesanan ip
     WHERE ip.id_sku IS NOT NULL
       AND ip.kelompok_status IS DISTINCT FROM 'Batal'
       AND ip.kelompok_status IS DISTINCT FROM 'Retur / Refund'
     GROUP BY ip.id_sku
  ),
  dasar AS (
    SELECT k.seller_sku, s.id_sku,
           k.kode_kategori, kp.label AS kategori, k.motif,
           k.harga_jual AS harga_jual_katalog,
           COALESCE(h.harga, k.harga_jual) AS harga_jual,
           h.harga IS NOT NULL AS dari_transaksi,
           k.hpp, k.hpp_dummy, k.aktif, k.diperbarui_pada,
           COALESCE(j.terjual, 0) AS terjual
      FROM katalog_produk k
      JOIN kategori_produk kp ON kp.kode = k.kode_kategori
      LEFT JOIN sku s ON s.seller_sku = k.seller_sku
      LEFT JOIN harga_terakhir h ON h.id_sku = s.id_sku
      LEFT JOIN penjualan j ON j.id_sku = s.id_sku
  ),
  produk AS (
    SELECT *,
           CASE WHEN hpp > 0 AND harga_jual > 0
                THEN round((harga_jual - hpp) / harga_jual, 4) END AS margin
      FROM dasar
  )`;

const SORT_COLUMNS = {
  terjual: "terjual",
  sellerSku: "seller_sku",
  hargaJual: "harga_jual",
  hpp: "hpp",
  margin: "margin",
};

function buildWhere({ q, kategori, statusHpp, aktif, hargaMin, hargaMax, hppMin, hppMax }) {
  const where = [];
  const params = [];
  const add = (sql, value) => {
    params.push(value);
    where.push(sql.replace("?", `$${params.length}`));
  };
  if (q) add("seller_sku ILIKE ?", `%${q.replace(/[\\%_]/g, "\\$&")}%`);
  if (kategori?.length) add("kode_kategori = ANY(?::text[])", kategori);
  if (statusHpp === "terisi") where.push("hpp > 0");
  if (statusHpp === "kosong") where.push("hpp = 0");
  if (aktif !== undefined) add("aktif = ?", aktif);
  if (hargaMin !== undefined) add("harga_jual >= ?", hargaMin);
  if (hargaMax !== undefined) add("harga_jual <= ?", hargaMax);
  if (hppMin !== undefined) add("hpp >= ?", hppMin);
  if (hppMax !== undefined) add("hpp <= ?", hppMax);
  return { sql: where.length ? `WHERE ${where.join(" AND ")}` : "", params };
}

export async function findAll({ limit, offset, urut, arah, ...filters }) {
  const where = buildWhere(filters);
  const n = where.params.length;
  const direction = (arah ?? (urut === "sellerSku" ? "asc" : "desc")).toUpperCase();
  const { rows } = await pool.query(
    `${PRODUK_CTE}
     SELECT *, count(*) OVER ()::int AS total
       FROM produk
       ${where.sql}
      ORDER BY ${SORT_COLUMNS[urut]} ${direction} NULLS LAST, seller_sku ASC, id_sku ASC NULLS LAST
      LIMIT $${n + 1} OFFSET $${n + 2}`,
    [...where.params, limit, offset],
  );
  // Halaman di luar jangkauan tidak punya baris, jadi total dihitung terpisah.
  if (rows.length === 0 && offset > 0) {
    const { rows: c } = await pool.query(
      `${PRODUK_CTE} SELECT count(*)::int AS total FROM produk ${where.sql}`,
      where.params,
    );
    return { rows, total: c[0].total };
  }
  return { rows, total: rows[0]?.total ?? 0 };
}

export async function summary() {
  const { rows } = await pool.query(
    `${PRODUK_CTE}
     SELECT count(*)::int AS total_produk,
            count(*) FILTER (WHERE aktif)::int AS produk_aktif,
            count(*) FILTER (WHERE hpp > 0)::int AS hpp_terisi,
            round(avg(margin), 4) AS rata_rata_margin
       FROM produk`,
  );
  return rows[0];
}

export async function findOne(sellerSku, db = pool) {
  // Detail produk tetap menampilkan seluruh SKU ID milik Seller SKU tersebut.
  const { rows } = await db.query(
    `${PRODUK_CTE}
     SELECT p.*,
            (SELECT array_agg(s.id_sku ORDER BY s.id_sku)
               FROM sku s
              WHERE s.seller_sku = p.seller_sku) AS sku_ids
       FROM produk p
      WHERE p.seller_sku = $1
      ORDER BY p.id_sku ASC NULLS LAST
      LIMIT 1`,
    [sellerSku],
  );
  return rows[0] ?? null;
}

export async function findVariants(sellerSku) {
  const { rows } = await pool.query(
    `SELECT s.id_sku, s.variasi,
            COALESCE(sum(ip.jumlah - ip.jumlah_retur) FILTER (
              WHERE ip.kelompok_status IS DISTINCT FROM 'Batal'
                AND ip.kelompok_status IS DISTINCT FROM 'Retur / Refund'), 0)::int AS terjual
       FROM sku s
       LEFT JOIN item_pesanan ip ON ip.id_sku = s.id_sku
      WHERE s.seller_sku = $1
      GROUP BY s.id_sku, s.variasi
      ORDER BY s.id_sku`,
    [sellerSku],
  );
  return rows;
}

export async function lockCatalogRow(db, sellerSku) {
  const { rows } = await db.query(
    "SELECT seller_sku, kode_kategori, motif FROM katalog_produk WHERE seller_sku = $1 FOR UPDATE",
    [sellerSku],
  );
  return rows[0] ?? null;
}

export async function exists(db, sellerSku) {
  const { rowCount } = await db.query("SELECT 1 FROM katalog_produk WHERE seller_sku = $1", [sellerSku]);
  return rowCount > 0;
}

// Mengganti seller_sku ikut memperbarui sku.seller_sku (ON UPDATE CASCADE),
// jadi pesanan lama tetap tersambung ke produk dan HPP-nya.
export async function update(db, sellerSku, changes) {
  const kolom = {
    seller_sku: changes.sellerSku,
    kode_kategori: changes.kodeKategori,
    motif: changes.motif,
    harga_jual: changes.hargaJual,
    hpp: changes.hpp,
    aktif: changes.aktif,
  };
  const set = [];
  const params = [sellerSku];
  for (const [col, value] of Object.entries(kolom)) {
    if (value === undefined) continue;
    params.push(value);
    set.push(`${col} = $${params.length}`);
  }
  // HPP yang diisi penjual bukan lagi data demo.
  if (changes.hpp !== undefined) set.push("hpp_dummy = false");
  set.push("diperbarui_pada = now()");
  await db.query(`UPDATE katalog_produk SET ${set.join(", ")} WHERE seller_sku = $1`, params);
}

export async function remove(db, sellerSku) {
  const { rowCount } = await db.query("DELETE FROM katalog_produk WHERE seller_sku = $1", [sellerSku]);
  return rowCount > 0;
}

// ---------- kategori ----------
// Peta SKU ID -> produk Product List. Dipakai dashboard agar ranking produk bisa
// memakai nama produk asli, bukan gabungan kode kategori + motif.
export async function findSkuProductMap() {
  const { rows } = await pool.query(
    `SELECT s.id_sku, s.seller_sku, s.id_produk, s.variasi, p.nama AS nama_produk
       FROM sku s
       LEFT JOIN produk p ON p.id_produk = s.id_produk
      WHERE s.id_sku IS NOT NULL
      ORDER BY s.seller_sku, s.id_sku`,
  );
  return rows;
}

export async function findCategories() {
  const { rows } = await pool.query(
    `SELECT kp.kode, kp.label, count(k.seller_sku)::int AS jumlah_produk
       FROM kategori_produk kp
       LEFT JOIN katalog_produk k ON k.kode_kategori = kp.kode
      GROUP BY kp.kode, kp.label
      ORDER BY kp.kode`,
  );
  return rows;
}

export async function categoryExists(db, kode) {
  const { rowCount } = await db.query("SELECT 1 FROM kategori_produk WHERE kode = $1", [kode]);
  return rowCount > 0;
}

export async function createCategory(db, { kode, label }) {
  const { rows } = await db.query(
    `INSERT INTO kategori_produk (kode, label) VALUES ($1, $2)
     ON CONFLICT (kode) DO NOTHING
     RETURNING kode, label`,
    [kode, label],
  );
  return rows[0] ?? null;
}

export async function countCategoryProducts(db, kode) {
  const { rows } = await db.query(
    "SELECT count(*)::int AS jumlah FROM katalog_produk WHERE kode_kategori = $1",
    [kode],
  );
  return rows[0].jumlah;
}

export async function removeCategory(db, kode) {
  const { rowCount } = await db.query("DELETE FROM kategori_produk WHERE kode = $1", [kode]);
  return rowCount > 0;
}
