import { pool } from "../config/db.js";

// Bentuk baris di sini sengaja sama dengan hasil importer client (utils/importers.js),
// karena perhitungannya memakai kalkulator yang disalin dari client (lib/funds).
// Tanggal diformat di SQL supaya tidak bergeser oleh zona waktu proses Node.

const RETURN_PATTERN = "(return|retur|refund|pengembalian)";

// ---------- Piutang ----------

/** Snapshot Status Pembayaran, dari yang terlama. Yang terakhir = posisi piutang saat ini. */
export async function findSnapshots(db = pool) {
  const { rows } = await db.query(`
    SELECT s.id,
           to_char(s.waktu_pengunduhan, 'YYYY-MM-DD HH24:MI:SS') AS "downloadedAt",
           s.nama_file AS "fileName",
           COALESCE(sum(o.estimasi_jumlah_penyelesaian), 0)::float8 AS "totalAmount",
           count(DISTINCT o.id_pesanan)::int AS "orderCount"
    FROM snapshot_onhold s
    LEFT JOIN onhold_unsettled o ON o.id_snapshot = s.id
    GROUP BY s.id
    ORDER BY s.waktu_pengunduhan ASC NULLS FIRST, s.id ASC`);
  return rows;
}

/** Baris dana tertahan pada satu snapshot. */
export async function findUnsettledRows(snapshotId, db = pool) {
  const { rows } = await db.query(
    `SELECT id_transaksi AS "transactionId",
            COALESCE(id_pesanan_terkait, '') AS "relatedOrderId",
            id_pesanan AS "orderId",
            COALESCE(estimasi_jumlah_penyelesaian, 0)::float8 AS "estSettlement",
            estimasi_waktu_penyelesaian AS "estSettlementRaw",
            COALESCE(alasan_penunggakan, 'Menunggu') AS reason,
            to_char(waktu_pemesanan, 'YYYY-MM-DD') AS "orderDate",
            to_char(waktu_pengiriman, 'YYYY-MM-DD') AS "shippedTime",
            to_char(tanggal_pengantaran, 'YYYY-MM-DD') AS "deliveredTime",
            COALESCE(id_sku, '') AS "skuId",
            COALESCE(jumlah, 0) AS qty,
            COALESCE(nama_produk, '') AS "productName",
            COALESCE(nama_sku, '') AS "skuName"
     FROM onhold_unsettled
     WHERE id_snapshot = $1
     ORDER BY id`,
    [snapshotId],
  );
  return rows;
}

/**
 * Baris pesanan (per SKU) yang mungkin menjadi piutang atau retur. Pesanan Selesai, Dibatalkan, dan
 * Belum dibayar tanpa retur tidak pernah masuk daftar, jadi tidak dimuat; kecuali ada di snapshot,
 * karena dipakai untuk menandai baris Status Pembayaran yang punya pasangan (bukan Unmatched).
 */
export async function findReceivableOrderLines(snapshotId, db = pool) {
  const { rows } = await db.query(
    `SELECT p.id_pesanan AS "orderId",
            to_char(p.waktu_dibuat, 'YYYY-MM-DD') AS date,
            p.status,
            p.substatus,
            i.jenis_batal_retur AS "cancelType",
            to_char(p.waktu_dikirim, 'YYYY-MM-DD') AS "shippedTime",
            to_char(p.waktu_diterima, 'YYYY-MM-DD') AS "deliveredTime",
            p.metode_pembayaran AS payment,
            p.jasa_kirim AS courier,
            COALESCE(p.nilai_pesanan, 0)::float8 AS "orderAmount",
            COALESCE(i.subtotal_setelah_diskon, 0)::float8 AS net,
            i.jumlah AS qty,
            i.id_sku AS "skuId",
            s.seller_sku AS "sellerSku"
     FROM pesanan p
     JOIN item_pesanan i USING (id_pesanan)
     LEFT JOIN sku s ON s.id_sku = i.id_sku
     WHERE lower(trim(p.status)) NOT IN ('selesai', 'dibatalkan', 'belum dibayar')
        OR EXISTS (SELECT 1 FROM item_pesanan x
                   WHERE x.id_pesanan = p.id_pesanan AND x.jenis_batal_retur ~* $2)
        OR ($1::bigint IS NOT NULL AND EXISTS (
              SELECT 1 FROM onhold_unsettled u WHERE u.id_snapshot = $1 AND u.id_pesanan = p.id_pesanan))
     ORDER BY p.id_pesanan, i.id_sku`,
    [snapshotId, RETURN_PATTERN],
  );
  return rows;
}

/** ID pesanan/penyesuaian yang sudah cair di file Pendapatan. */
export async function findSettledOrderIds(db = pool) {
  const { rows } = await db.query(
    `SELECT DISTINCT id_transaksi AS "orderId" FROM income_detail WHERE jumlah_penyelesaian > 0`,
  );
  return rows.map((r) => r.orderId);
}

// ---------- Penarikan & Settlement ----------

export async function findWithdrawals(db = pool) {
  const { rows } = await db.query(`
    SELECT id_referensi AS id,
           COALESCE(jenis_transaksi, '') AS type,
           to_char(waktu_permintaan, 'YYYY-MM-DD') AS "requestDate",
           to_char(waktu_permintaan, 'YYYY-MM-DD HH24:MI:SS') AS "requestDateTime",
           to_char(waktu_keberhasilan, 'YYYY-MM-DD') AS "successDate",
           to_char(waktu_keberhasilan, 'YYYY-MM-DD HH24:MI:SS') AS "successDateTime",
           total::float8 AS amount,
           COALESCE(NULLIF(trim(status), ''), 'Selesai') AS status,
           COALESCE(rekening_bank, '') AS "bankAccount"
    FROM riwayat_penarikan`);
  return rows.map((r) => ({ ...r, date: r.successDate || r.requestDate }));
}

/** Sheet Laporan dari file Pendapatan dengan periode terbaru. */
export async function findLatestEarningsSummary(db = pool) {
  const { rows } = await db.query(`
    SELECT r.label, r.nilai::float8 AS value,
           to_char(r.periode_mulai, 'YYYY-MM-DD') AS "periodFrom",
           to_char(r.periode_selesai, 'YYYY-MM-DD') AS "periodTo"
    FROM ringkasan_pendapatan r
    JOIN (SELECT periode_mulai, periode_selesai FROM ringkasan_pendapatan
          ORDER BY periode_selesai DESC, periode_mulai DESC LIMIT 1) t
      USING (periode_mulai, periode_selesai)
    ORDER BY r.urutan`);
  return rows;
}

// ---------- Biaya Iklan ----------

export async function findAdInvoices(db = pool) {
  const { rows } = await db.query(`
    SELECT no_invoice AS "invoiceNo",
           to_char(tanggal_terbit, 'YYYY-MM-DD') AS date,
           COALESCE(nama_akun, '') AS "accountName",
           jumlah_tanpa_pajak::float8 AS "amountNoTax",
           total_pajak::float8 AS tax,
           jumlah_dengan_pajak::float8 AS "amountWithTax",
           COALESCE(status_invoice, '') AS status,
           COALESCE(status_pembayaran, '') AS "paymentStatus",
           COALESCE(sisa_tagihan, 0)::float8 AS unpaid
    FROM invoice_iklan
    ORDER BY tanggal_terbit DESC, no_invoice DESC`);
  return rows;
}

/** Laporan Product List terbaru, pembanding rentang biaya iklan. */
export async function findLatestProductReport(db = pool) {
  const { rows } = await db.query(`
    SELECT to_char(periode_mulai, 'YYYY-MM-DD') AS "from",
           to_char(periode_selesai, 'YYYY-MM-DD') AS "to",
           jumlah_hari AS days
    FROM laporan_produk
    ORDER BY periode_selesai DESC, diimpor_pada DESC
    LIMIT 1`);
  return rows[0] || null;
}
