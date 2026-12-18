import { pool } from "../config/db.js";
import { INCOME_FEE_COLUMNS, PLATFORM_FEE_COMPONENTS } from "../lib/importers/fees.js";

// Bentuk baris di sini sama dengan hasil importer client (utils/importers.js), karena
// perhitungannya memakai kalkulator yang disalin dari client (lib/reports/financial.js).
// Tanggal diformat di SQL supaya tidak bergeser oleh zona waktu proses Node.

const toNumber = (v) => (v === null || v === undefined ? 0 : Number(v));

/** Tanggal pesanan paling awal dan paling akhir: batas pilihan periode laporan. */
export async function findOrderBounds(db = pool) {
  const { rows } = await db.query(`
    SELECT to_char(min(waktu_dibuat), 'YYYY-MM-DD') AS min,
           to_char(max(waktu_dibuat), 'YYYY-MM-DD') AS max
    FROM pesanan`);
  return rows[0];
}

/**
 * Baris pesanan per SKU pada periode (tanggal dibuat). `days` = daftar tanggal tertentu.
 * HPP dan kategori diambil dari katalog produk lewat Seller SKU.
 */
export async function findReportOrderLines({ from, to, days }, db = pool) {
  const { rows } = await db.query(
    `SELECT p.id_pesanan || '|' || i.id_sku AS key,
            p.id_pesanan AS "orderId",
            to_char(p.waktu_dibuat, 'YYYY-MM-DD') AS date,
            p.status,
            i.jenis_batal_retur AS "cancelType",
            s.seller_sku AS "sellerSku",
            k.kode_kategori AS "typeCode",
            COALESCE(k.hpp, 0)::float8 AS hpp,
            i.jumlah AS qty,
            i.jumlah_retur AS "returnQty",
            COALESCE(i.subtotal_sebelum_diskon, 0)::float8 AS gross,
            COALESCE(i.diskon_penjual, 0)::float8 AS "sellerDiscount",
            COALESCE(i.diskon_platform, 0)::float8 AS "platformDiscount",
            COALESCE(i.subtotal_setelah_diskon, 0)::float8 AS net,
            COALESCE(p.nilai_pesanan, 0)::float8 AS "orderAmount"
     FROM pesanan p
     JOIN item_pesanan i USING (id_pesanan)
     LEFT JOIN sku s ON s.id_sku = i.id_sku
     LEFT JOIN katalog_produk k ON k.seller_sku = s.seller_sku
     WHERE ($1::date IS NULL OR p.waktu_dibuat::date >= $1::date)
       AND ($2::date IS NULL OR p.waktu_dibuat::date <= $2::date)
       AND ($3::date[] IS NULL OR p.waktu_dibuat::date = ANY($3::date[]))
     ORDER BY p.waktu_dibuat DESC, p.id_pesanan, i.id_sku`,
    [from ?? null, to ?? null, days ?? null],
  );
  return rows;
}

const INCOME_COLUMN_LIST = Object.entries(INCOME_FEE_COLUMNS);

/** Baris Detail pesanan (file Pendapatan) untuk Order ID tertentu, lengkap dengan 41 komponen biaya. */
export async function findEarningRecords(orderIds, db = pool) {
  if (!orderIds.length) return [];
  const { rows } = await db.query(
    `SELECT id_transaksi AS "orderId",
            jumlah_penyelesaian::float8 AS settlement,
            COALESCE(total_biaya, 0)::float8 AS "totalFee",
            ${INCOME_COLUMN_LIST.map(([, kolom]) => `${kolom}::float8 AS "${kolom}"`).join(", ")},
            biaya_lain
     FROM income_detail
     WHERE id_transaksi = ANY($1::text[])`,
    [orderIds],
  );
  return rows.map((row) => {
    const fees = {};
    for (const [label, kolom] of INCOME_COLUMN_LIST) {
      const nilai = toNumber(row[kolom]);
      if (nilai !== 0) fees[label] = nilai;
    }
    for (const [label, nilai] of Object.entries(row.biaya_lain || {})) {
      if (Number(nilai) !== 0) fees[label] = (fees[label] || 0) + Number(nilai);
    }
    return { orderId: row.orderId, settlement: row.settlement, totalFee: row.totalFee, fees };
  });
}

/** Apakah file Pendapatan (Detail pesanan) sudah pernah diimpor. */
export async function hasEarningRecords(db = pool) {
  const { rows } = await db.query("SELECT EXISTS (SELECT 1 FROM income_detail) AS ada");
  return rows[0].ada;
}

/**
 * Baris snapshot Status Pembayaran untuk Order ID tertentu, dengan 41 komponen biaya.
 * Total biaya = jumlah 41 komponen (file status pembayaran tidak menyimpan kolom Total Biaya).
 */
export async function findUnsettledFeeRecords(snapshotId, orderIds, db = pool) {
  if (!snapshotId || !orderIds.length) return [];
  const { rows } = await db.query(
    `SELECT id_pesanan AS "orderId",
            ${PLATFORM_FEE_COMPONENTS.map(([, kolom]) => `${kolom}::float8 AS "${kolom}"`).join(", ")}
     FROM onhold_unsettled
     WHERE id_snapshot = $1 AND id_pesanan = ANY($2::text[])
     ORDER BY id`,
    [snapshotId, orderIds],
  );
  return rows.map((row) => {
    const fees = {};
    let totalFee = 0;
    for (const [label, kolom] of PLATFORM_FEE_COMPONENTS) {
      const nilai = toNumber(row[kolom]);
      if (nilai !== 0) {
        fees[label] = nilai;
        totalFee += nilai;
      }
    }
    return { orderId: row.orderId, totalFee, fees };
  });
}

/** Sheet Laporan file Pendapatan periode terbaru, beserta tingkat barisnya. */
export async function findLatestFeeSummary(db = pool) {
  const { rows } = await db.query(`
    SELECT r.label, r.tingkat AS level, r.nilai::float8 AS value
    FROM ringkasan_pendapatan r
    JOIN (SELECT periode_mulai, periode_selesai FROM ringkasan_pendapatan
          ORDER BY periode_selesai DESC, periode_mulai DESC LIMIT 1) t
      USING (periode_mulai, periode_selesai)
    ORDER BY r.urutan`);
  return rows;
}

/** Kampanye iklan yang dicatat manual (cadangan bila belum ada invoice iklan). */
export async function findCampaigns(db = pool) {
  const { rows } = await db.query(`
    SELECT to_char(tanggal_mulai, 'YYYY-MM-DD') AS start,
           to_char(tanggal_selesai, 'YYYY-MM-DD') AS "end",
           biaya::float8 AS spend
    FROM kampanye`);
  return rows;
}

/** Kategori produk; kategori bawaan (KMJ, HEM, KAIN) lebih dulu, sama dengan client. */
export async function findCategories(db = pool) {
  const { rows } = await db.query(`
    SELECT kode AS code, label
    FROM kategori_produk
    ORDER BY array_position(ARRAY['KMJ', 'HEM', 'KAIN'], kode) NULLS LAST, kode`);
  return rows;
}

/** Nama bisnis (Pengaturan) dan waktu impor terakhir untuk kop laporan. */
export async function findReportHeader(db = pool) {
  const { rows } = await db.query(`
    SELECT (SELECT nama_bisnis FROM pengaturan_toko LIMIT 1) AS "businessName",
           (SELECT waktu FROM riwayat_impor WHERE status <> 'Gagal'
             ORDER BY waktu DESC LIMIT 1) AS "updatedAt"`);
  return rows[0];
}
