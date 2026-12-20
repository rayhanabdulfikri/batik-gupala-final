// Snapshot data bisnis untuk menghidrasi dashboard dari PostgreSQL.
// Bentuk baris disamakan dengan hasil importer client (batik-gupala-app/src/utils/importers.js)
// supaya kalkulator client (utils/metrics.js) menghasilkan angka yang sama dengan Laporan Keuangan.
import { pool } from "../config/db.js";
import { INCOME_FEE_COLUMNS, PLATFORM_FEE_COMPONENTS } from "../lib/importers/fees.js";
import { parseSellerSku } from "../lib/importers/sku.js";
import { findWithdrawals } from "./funds.repository.js";
import {
  findCategories,
  findLatestFeeSummary,
} from "./reports.repository.js";

const toNumber = (v) => (v === null || v === undefined ? 0 : Number(v));
const persen = (v) => (v === null || v === undefined ? null : Number(v) / 100);

const MONTHS_ID = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
];

const KIND_LABEL = {
  orders: "Semua pesanan",
  earnings: "Pendapatan",
  unsettled: "Status pembayaran",
  productList: "Product List",
  invoice: "Biaya Iklan",
};

const SUMBER_CHANNEL = {
  "LIVE penjual": "sellerLive",
  "Video penjual": "sellerVideo",
  Afiliasi: "creatorAffiliate",
  "Kartu produk penjual": "productCards",
};

const INCOME_COLUMNS = Object.entries(INCOME_FEE_COLUMNS);
const ONHOLD_COLUMNS = PLATFORM_FEE_COMPONENTS;

// Sama dengan parseOrderDate di batik-gupala-app/src/utils/importers.js.
function parseIsoDate(value) {
  if (!value) return null;
  const text = String(value).trim();
  let match = text.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (match) return `${match[3]}-${match[2]}-${match[1]}`;
  match = text.match(/^(\d{4})[/-](\d{2})[/-](\d{2})/);
  if (match) return `${match[1]}-${match[2]}-${match[3]}`;
  return null;
}

// Sama dengan normalizeSize di batik-gupala-app/src/utils/normalizers.js.
function normalizeSize(variation = "") {
  const last = String(variation).split(",").pop().trim().toUpperCase();
  const match = last.match(/^(S|M|L|XL|XXL|XXXL|XXXXL|XXXXXL)\b/);
  if (match) return match[1];
  if (last.includes("2L")) return "XXL";
  if (last.includes("3L")) return "XXXL";
  if (last.includes("4L")) return "XXXXL";
  if (last.includes("5L")) return "XXXXXL";
  return last === "KAIN" ? "Kain" : "All size";
}

// Label periode Product List, sama dengan parseReportingPeriod di client.
function periodLabel(start, end) {
  const format = (iso) => {
    const [year, month, day] = iso.split("-").map(Number);
    return `${day} ${MONTHS_ID[month - 1] || month} ${year}`;
  };
  return `${format(start)} – ${format(end)}`;
}

// ---------------------------------------------------------------- Semua pesanan

export async function findOrders(db = pool) {
  const { rows } = await db.query(`
    SELECT p.id_pesanan || '|' || i.id_sku AS key,
           p.id_pesanan AS "orderId",
           i.id_sku AS "skuId",
           s.id_produk AS "productId",
           COALESCE(s.nama_produk, pr.nama) AS "productListingName",
           s.variasi AS "skuVariation",
           to_char(p.waktu_dibuat, 'YYYY-MM-DD') AS date,
           p.status,
           p.substatus,
           i.jenis_batal_retur AS "cancelType",
           p.jenis_pesanan AS "orderType",
           COALESCE(s.seller_sku, '') AS "sellerSku",
           COALESCE(p.id_pelacakan, '') AS tracking,
           k.kode_kategori AS "typeCode",
           kp.label AS type,
           k.motif,
           i.jumlah AS qty,
           i.jumlah_retur AS "returnQty",
           COALESCE(i.harga_satuan, 0)::float8 AS "unitPrice",
           COALESCE(i.subtotal_sebelum_diskon, 0)::float8 AS gross,
           COALESCE(i.diskon_penjual, 0)::float8 AS "sellerDiscount",
           COALESCE(i.diskon_platform, 0)::float8 AS "platformDiscount",
           COALESCE(i.subtotal_setelah_diskon, 0)::float8 AS net,
           COALESCE(p.ongkir_setelah_diskon, 0)::float8 AS "shipFee",
           COALESCE(p.nilai_pesanan, 0)::float8 AS "orderAmount",
           to_char(p.waktu_dibayar, 'YYYY-MM-DD') AS "paidTime",
           to_char(p.waktu_siap_kirim, 'YYYY-MM-DD') AS "rtsTime",
           to_char(p.waktu_dikirim, 'YYYY-MM-DD') AS "shippedTime",
           to_char(p.waktu_diterima, 'YYYY-MM-DD') AS "deliveredTime",
           to_char(p.waktu_dibatalkan, 'YYYY-MM-DD') AS "cancelledTime",
           to_char(p.waktu_dibatalkan, 'YYYY-MM-DD HH24:MI:SS') AS "cancelledAt",
           p.dibatalkan_oleh AS "cancelBy",
           p.alasan_batal AS "cancelReason",
           COALESCE(p.provinsi, 'Tidak diketahui') AS province,
           COALESCE(i.kanal_pesanan, 'Lainnya') AS channel,
           i.creator_handle AS "creatorHandle",
           NULLIF(p.jasa_kirim, '') AS courier,
           NULLIF(p.metode_pembayaran, '') AS payment
      FROM item_pesanan i
      JOIN pesanan p ON p.id_pesanan = i.id_pesanan
      LEFT JOIN sku s ON s.id_sku = i.id_sku
      LEFT JOIN produk pr ON pr.id_produk = s.id_produk
      LEFT JOIN katalog_produk k ON k.seller_sku = s.seller_sku
      LEFT JOIN kategori_produk kp ON kp.kode = k.kode_kategori
     ORDER BY p.waktu_dibuat DESC, p.id_pesanan, i.id_sku`);

  return rows.map((row) => {
    const parsed = parseSellerSku(row.sellerSku);
    const typeCode = row.typeCode || parsed.typeCode;
    const motif = row.motif || parsed.motif;
    const type = row.type || parsed.type;
    return {
      key: row.key,
      orderId: row.orderId,
      skuId: row.skuId,
      productId: row.productId,
      productListingName: row.productListingName,
      skuVariation: row.skuVariation,
      date: row.date,
      status: row.status,
      substatus: row.substatus,
      cancelType: row.cancelType,
      orderType: row.orderType,
      sellerSku: row.sellerSku,
      productKey: `${typeCode}|${motif}`,
      productName: `${motif} · ${type}`,
      motif,
      type,
      size: normalizeSize(row.skuVariation),
      tracking: row.tracking ?? "",
      qty: row.qty,
      returnQty: row.returnQty,
      unitPrice: row.unitPrice,
      gross: row.gross,
      sellerDiscount: row.sellerDiscount,
      platformDiscount: row.platformDiscount,
      discount: row.sellerDiscount + row.platformDiscount,
      net: row.net,
      shipFee: row.shipFee,
      orderAmount: row.orderAmount,
      paidTime: row.paidTime,
      rtsTime: row.rtsTime,
      shippedTime: row.shippedTime,
      deliveredTime: row.deliveredTime,
      cancelledTime: row.cancelledTime,
      cancelledAt: row.cancelledAt,
      cancelBy: row.cancelBy,
      cancelReason: row.cancelReason,
      province: row.province,
      channel: row.channel,
      creatorHandle: row.creatorHandle,
      courier: row.courier,
      payment: row.payment,
    };
  });
}

// ---------------------------------------------------------------- Pendapatan

function feesFromJson(feeRow, columns) {
  const fees = {};
  for (const [label, column] of columns) {
    const value = toNumber(feeRow?.[column]);
    if (value !== 0) fees[label] = value;
  }
  return fees;
}

export async function findEarnings(db = pool) {
  const { rows } = await db.query(`
    SELECT id_transaksi AS "orderId",
           jenis_transaksi AS type,
           to_char(waktu_pemesanan, 'YYYY-MM-DD') AS date,
           to_char(waktu_pembayaran, 'YYYY-MM-DD') AS "paidDate",
           COALESCE(jumlah_penyelesaian, 0)::float8 AS settlement,
           COALESCE(total_pendapatan, 0)::float8 AS revenue,
           COALESCE(total_pengembalian_dana, 0)::float8 AS refund,
           COALESCE(total_biaya, 0)::float8 AS "totalFee",
           COALESCE(biaya_komisi_platform, 0)::float8 AS commission,
           COALESCE(biaya_layanan_pre_order, 0)::float8 AS "preorderFee",
           COALESCE(ongkir, 0)::float8 AS shipping,
           to_jsonb(i) AS "feeRow"
      FROM income_detail i
     ORDER BY waktu_pembayaran DESC, id_transaksi, jenis_transaksi`);

  return rows.map((row) => {
    const fees = feesFromJson(row.feeRow, INCOME_COLUMNS);
    for (const [label, value] of Object.entries(row.feeRow?.biaya_lain || {})) {
      const nilai = toNumber(value);
      if (nilai !== 0) fees[label] = (fees[label] || 0) + nilai;
    }
    return {
      orderId: row.orderId,
      type: row.type,
      date: row.date,
      paidDate: row.paidDate,
      settlement: row.settlement,
      revenue: row.revenue,
      refund: row.refund,
      totalFee: row.totalFee,
      commission: row.commission,
      preorderFee: row.preorderFee,
      shipping: row.shipping,
      fees,
    };
  });
}

// ---------------------------------------------------------------- Status pembayaran

export async function findUnsettled(db = pool) {
  const {
    rows: [snapshot],
  } = await db.query(`
    SELECT id, to_char(waktu_pengunduhan, 'YYYY-MM-DD HH24:MI:SS') AS "downloadedAt"
      FROM snapshot_onhold
     ORDER BY waktu_pengunduhan DESC NULLS LAST, diimpor_pada DESC
     LIMIT 1`);

  if (!snapshot) {
    return { records: [], downloadedAt: null };
  }

  const { rows } = await db.query(
    `SELECT COALESCE(jenis_transaksi, 'Pesanan') AS "transactionType",
            COALESCE(id_transaksi, '') AS "transactionId",
            COALESCE(id_pesanan_terkait, '') AS "relatedOrderId",
            id_pesanan AS "orderId",
            to_char(waktu_pembuatan_transaksi, 'YYYY-MM-DD') AS "transactionDate",
            COALESCE(estimasi_jumlah_penyelesaian, 0)::float8 AS "estSettlement",
            estimasi_waktu_penyelesaian AS "estSettlementDate",
            COALESCE(alasan_penunggakan, 'Menunggu') AS reason,
            to_char(waktu_pemesanan, 'YYYY-MM-DD') AS "orderDate",
            to_char(waktu_pengiriman, 'YYYY-MM-DD') AS "shippedTime",
            to_char(tanggal_pengantaran, 'YYYY-MM-DD') AS "deliveredTime",
            COALESCE(id_sku, '') AS "skuId",
            COALESCE(jumlah, 0) AS qty,
            COALESCE(nama_produk, '') AS "productName",
            COALESCE(nama_sku, '') AS "skuName",
            COALESCE(total_pendapatan, 0)::float8 AS revenue,
            to_jsonb(o) AS "feeRow"
       FROM onhold_unsettled o
      WHERE id_snapshot = $1
      ORDER BY id`,
    [snapshot.id],
  );

  const records = rows.map((row) => {
    const fees = feesFromJson(row.feeRow, ONHOLD_COLUMNS);
    const totalFee = Object.values(fees).reduce((sum, value) => sum + value, 0);
    return {
      transactionType: row.transactionType,
      transactionId: row.transactionId,
      relatedOrderId: row.relatedOrderId,
      orderId: row.orderId,
      transactionDate: row.transactionDate,
      estSettlement: row.estSettlement,
      estSettlementDate: parseIsoDate(row.estSettlementDate),
      reason: row.reason,
      orderDate: row.orderDate,
      shippedTime: row.shippedTime,
      deliveredTime: row.deliveredTime,
      skuId: row.skuId,
      qty: row.qty,
      productName: row.productName,
      skuName: row.skuName,
      revenue: row.revenue,
      estFee: totalFee,
      totalFee,
      fees,
    };
  });

  return { records, downloadedAt: snapshot.downloadedAt };
}

export async function findUnsettledSnapshots(db = pool) {
  const { rows } = await db.query(`
    SELECT s.id,
           to_char(s.waktu_pengunduhan, 'YYYY-MM-DD HH24:MI:SS') AS "downloadedAt",
           s.nama_file AS "fileName",
           s.diimpor_pada AS "importedAt",
           COALESCE(sum(o.estimasi_jumlah_penyelesaian), 0)::float8 AS "totalAmount",
           count(DISTINCT o.id_pesanan)::int AS "orderCount",
           count(o.id)::int AS "rowCount"
      FROM snapshot_onhold s
      LEFT JOIN onhold_unsettled o ON o.id_snapshot = s.id
     GROUP BY s.id
     ORDER BY s.waktu_pengunduhan ASC NULLS FIRST, s.id ASC`);
  return rows.map((row) => ({
    ...row,
    id: row.downloadedAt || row.fileName,
  }));
}

// ---------------------------------------------------------------- Produk

export async function findProducts(db = pool) {
  const { rows } = await db.query(`
    SELECT k.seller_sku,
           k.kode_kategori,
           kp.label,
           k.motif,
           k.harga_jual::float8 AS harga_jual,
           k.hpp::float8 AS hpp,
           k.hpp_dummy,
           k.aktif,
           (SELECT min(s.id_sku) FROM sku s WHERE s.seller_sku = k.seller_sku) AS sku_id
      FROM katalog_produk k
      JOIN kategori_produk kp ON kp.kode = k.kode_kategori
     ORDER BY k.seller_sku`);

  return rows.map((row) => ({
    key: row.seller_sku,
    name: row.seller_sku,
    sellerSku: row.seller_sku,
    skuId: row.sku_id || "",
    motif: row.motif,
    type: row.label,
    typeCode: row.kode_kategori,
    price: row.harga_jual,
    hpp: row.hpp,
    hppDummy: row.hpp_dummy,
    active: row.aktif,
  }));
}

// ---------------------------------------------------------------- Product List

function buildProductRow(rows) {
  const utama = rows.find((row) => row.sumber === "Semua");
  if (!utama) return null;
  const metrik = utama.metrikLain || {};
  const product = {
    productId: utama.productId,
    name: utama.name || "(Tanpa nama)",
    classification: utama.classification || "",
    gmv: utama.gmv,
    liveGmv: metrik.liveGmv ?? null,
    videoGmv: metrik.videoGmv ?? null,
    creatorGmv: metrik.creatorGmv ?? null,
    productCardGmv: metrik.productCardGmv ?? null,
    orders: utama.orders,
    skuOrders: utama.skuOrders,
    unitsSold: utama.unitsSold,
    estBuyers: utama.estBuyers,
    aov: utama.aov,
    impressions: utama.impressions,
    clicks: utama.clicks,
    ctr: persen(utama.ctr),
    atc: utama.atc,
    atcRate: persen(utama.atcRate),
    ctor: persen(utama.ctor),
    uniqueImpressions: utama.uniqueImpressions,
    uniqueClicks: utama.uniqueClicks,
    uniqueCtr: persen(utama.uniqueCtr),
    uniqueAtcBuyers: utama.uniqueAtc,
    uniqueAtcRate: persen(utama.uniqueAtcRate),
    uniqueCtor: persen(utama.uniqueCtor),
    gmvWithTax: metrik.gmvWithTax ?? null,
    tax: metrik.tax ?? null,
    gmvSubsidy: metrik.gmvSubsidy ?? null,
    shippingFees: metrik.shippingFees ?? null,
    refund: utama.refund,
    refundUnits: metrik.refundUnits ?? null,
    refundBuyers: metrik.refundBuyers ?? null,
    storeTab: metrik.storeTab ?? null,
    channelMetrics: {},
  };

  for (const row of rows) {
    const key = SUMBER_CHANNEL[row.sumber];
    if (!key) continue;
    const metrikChannel = { ...(row.metrikLain || {}) };
    // Kolom gmv berisi "Perolehan GMV" (reportedGmv) bila ada; GMV utama disimpan di
    // metrik_lain.gmv. Kembalikan ke bentuk hasil parser Product List.
    const hasOriginalGmv = metrikChannel.gmv !== null && metrikChannel.gmv !== undefined;
    const reportedGmv = hasOriginalGmv ? row.gmv : null;
    const gmv = hasOriginalGmv ? metrikChannel.gmv : row.gmv;
    delete metrikChannel.gmv;
    product.channelMetrics[key] = {
      ...metrikChannel,
      gmv,
      reportedGmv,
      orders: row.orders,
      skuOrders: row.skuOrders,
      units: row.unitsSold,
      estBuyers: row.estBuyers,
      aov: row.aov,
      impressions: row.impressions,
      clicks: row.clicks,
      ctr: persen(row.ctr),
      atc: row.atc,
      atcRate: persen(row.atcRate),
      ctor: persen(row.ctor),
      uniqueImpressions: row.uniqueImpressions,
      uniqueClicks: row.uniqueClicks,
      uniqueCtr: persen(row.uniqueCtr),
      uniqueAtc: row.uniqueAtc,
      uniqueAtcRate: persen(row.uniqueAtcRate),
      uniqueCtor: persen(row.uniqueCtor),
    };
  }

  return product;
}

const PCT_FIELDS = ["ctr", "atcRate", "ctor", "uniqueCtr", "uniqueAtcRate", "uniqueCtor"];

function pctOver100(rows) {
  let total = 0;
  for (const row of rows) {
    // Kolom persen di performa_produk disimpan sebagai persen (4.04 berarti 4,04%),
    // sedangkan metrik_lain menyimpan rasio hasil parser (0.0404 berarti 4,04%).
    for (const field of PCT_FIELDS) {
      if (row[field] !== null && row[field] > 100) total += 1;
    }
    const metrik = row.metrikLain || {};
    for (const field of PCT_FIELDS) {
      const value = metrik[field];
      if (value !== null && value !== undefined && value > 1) total += 1;
    }
    const storeTab = metrik.storeTab || {};
    for (const value of [storeTab.ctr, storeTab.ctor]) {
      if (value !== null && value !== undefined && value > 1) total += 1;
    }
  }
  return total;
}

export async function findProductListReports(db = pool) {
  const [{ rows: reports }, { rows: performa }] = await Promise.all([
    db.query(`
      SELECT id,
             to_char(periode_mulai, 'YYYY-MM-DD') AS mulai,
             to_char(periode_selesai, 'YYYY-MM-DD') AS selesai,
             jumlah_hari,
             nama_file,
             nama_sheet,
             jumlah_kolom,
             peringatan_skema,
             diimpor_pada
        FROM laporan_produk
       ORDER BY periode_selesai DESC, periode_mulai DESC, id DESC`),
    db.query(`
      SELECT p.id_laporan AS "reportId",
             p.id_produk AS "productId",
             pr.nama AS name,
             pr.rentang_gmv AS classification,
             p.sumber,
             p.gmv::float8 AS gmv,
             p.pesanan AS orders,
             p.pesanan_sku AS "skuOrders",
             p.unit_terjual AS "unitsSold",
             p.est_pembeli AS "estBuyers",
             p.aov::float8 AS aov,
             p.pengembalian_dana::float8 AS refund,
             p.impresi_produk::float8 AS impressions,
             p.klik_produk::float8 AS clicks,
             p.ctr::float8 AS ctr,
             p.tambah_keranjang AS atc,
             p.persen_tambah_keranjang::float8 AS "atcRate",
             p.ctor::float8 AS ctor,
             p.impresi_unik::float8 AS "uniqueImpressions",
             p.klik_unik::float8 AS "uniqueClicks",
             p.ctr_unik::float8 AS "uniqueCtr",
             p.pembeli_tambah_keranjang AS "uniqueAtc",
             p.persen_atc_unik::float8 AS "uniqueAtcRate",
             p.ctor_unik::float8 AS "uniqueCtor",
             p.metrik_lain AS "metrikLain"
        FROM performa_produk p
        JOIN produk pr ON pr.id_produk = p.id_produk
       ORDER BY p.id_laporan, pr.nama, p.sumber`),
  ]);

  const rowsByReport = new Map();
  for (const row of performa) {
    if (!rowsByReport.has(row.reportId)) rowsByReport.set(row.reportId, []);
    rowsByReport.get(row.reportId).push(row);
  }

  return reports.map((report) => {
    const rows = rowsByReport.get(report.id) || [];
    const byProduct = new Map();
    for (const row of rows) {
      if (!byProduct.has(row.productId)) byProduct.set(row.productId, []);
      byProduct.get(row.productId).push(row);
    }
    const products = [...byProduct.values()]
      .map(buildProductRow)
      .filter(Boolean);
    return {
      reportId: `pl-${report.mulai}-${report.selesai}`,
      sourceFileName: report.nama_file,
      sheetName: report.nama_sheet,
      reportingPeriod: periodLabel(report.mulai, report.selesai),
      reportStartDate: report.mulai,
      reportEndDate: report.selesai,
      reportDays: report.jumlah_hari,
      importedAt: report.diimpor_pada,
      rowCount: products.length,
      columnCount: report.jumlah_kolom,
      schemaWarning: report.peringatan_skema,
      pctOver100Count: pctOver100(rows),
      products,
    };
  });
}

// ---------------------------------------------------------------- Invoice, pengeluaran, kampanye

export async function findInvoices(db = pool) {
  const { rows } = await db.query(`
    SELECT no_invoice AS id,
           no_invoice AS "invoiceNo",
           to_char(tanggal_terbit, 'YYYY-MM-DD') AS date,
           COALESCE(nama_akun, '') AS "accountName",
           COALESCE(mata_uang, 'IDR') AS currency,
           jumlah_tanpa_pajak::float8 AS "amountNoTax",
           total_pajak::float8 AS tax,
           jumlah_dengan_pajak::float8 AS "amountWithTax",
           COALESCE(status_invoice, '') AS status,
           COALESCE(status_pembayaran, '') AS "paymentStatus",
           COALESCE(sisa_tagihan, 0)::float8 AS unpaid,
           COALESCE(id_grup_invoice, '') AS "invoiceGroupId",
           COALESCE(no_laporan_transaksi, '') AS "linkedTransactionNo"
      FROM invoice_iklan
     ORDER BY tanggal_terbit DESC, no_invoice DESC`);
  return rows;
}

export async function findExpenses(db = pool) {
  const { rows } = await db.query(`
    SELECT id,
           to_char(tanggal, 'YYYY-MM-DD') AS date,
           kategori AS category,
           keterangan AS description,
           jumlah::float8 AS amount,
           is_dummy AS "isDummy"
      FROM pengeluaran
     ORDER BY tanggal DESC, id DESC`);
  return rows.map((row) => ({ ...row, id: `exp-${row.id}` }));
}

export async function findCampaigns(db = pool) {
  const { rows } = await db.query(`
    SELECT id,
           nama AS name,
           channel,
           status,
           to_char(tanggal_mulai, 'YYYY-MM-DD') AS start,
           to_char(tanggal_selesai, 'YYYY-MM-DD') AS "end",
           biaya::float8 AS spend,
           pendapatan_iklan::float8 AS revenue,
           is_dummy AS "isDummy"
      FROM kampanye
     ORDER BY tanggal_mulai DESC, id DESC`);
  return rows.map((row) => ({ ...row, id: `cmp-${row.id}` }));
}

// ---------------------------------------------------------------- Riwayat impor, aktivitas, sumber data

export async function findImportHistory(db = pool) {
  const { rows } = await db.query(`
    SELECT id,
           waktu,
           jenis,
           nama_file,
           diterima,
           duplikat,
           ditolak,
           status
      FROM riwayat_impor
     ORDER BY waktu DESC, id DESC
     LIMIT 30`);
  return rows.map((row) => ({
    id: `imp-${row.id}`,
    time: row.waktu,
    kind: KIND_LABEL[row.jenis] || row.jenis || "Lainnya",
    fileName: row.nama_file,
    accepted: row.diterima,
    duplicates: row.duplikat,
    rejected: row.ditolak,
    status: row.status,
  }));
}

export async function findActivity(db = pool) {
  const { rows } = await db.query(`
    SELECT id, waktu, judul, detail, level
      FROM aktivitas
     ORDER BY waktu DESC, id DESC
     LIMIT 30`);
  return rows.map((row) => ({
    id: `log-${row.id}`,
    title: row.judul,
    detail: row.detail,
    time: row.waktu,
    level: row.level,
  }));
}

export async function findDataSource(db = pool) {
  // Sumber data mengikuti isi database, bukan hanya kolom pengaturan yang bisa
  // tertinggal 'empty' pada data hasil impor lama.
  const { rows } = await db.query(`
    SELECT CASE
             WHEN EXISTS (SELECT 1 FROM pesanan)
               OR EXISTS (SELECT 1 FROM income_detail)
               OR EXISTS (SELECT 1 FROM onhold_unsettled)
               OR EXISTS (SELECT 1 FROM laporan_produk)
             THEN 'import'
             WHEN EXISTS (
               SELECT 1 FROM pengaturan_toko WHERE sumber_data = 'dummy'
             ) THEN 'dummy'
             ELSE 'empty'
           END AS "dataSource"`);
  return rows[0]?.dataSource || "empty";
}

export { findCategories, findLatestFeeSummary, findWithdrawals };
