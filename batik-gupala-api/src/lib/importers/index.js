// Titik masuk parser: baca file, deteksi jenisnya, lalu jalankan parser yang sesuai.
// Hasilnya selalu { kind, fatal?, rejected, kualitas, ...data per jenis }.
import { parseEarnings } from "./earnings.js";
import { parseInvoices } from "./invoice.js";
import { parseOrders } from "./orders.js";
import { parseProductListRows } from "./product-list.js";
import { parseUnsettled } from "./unsettled.js";
import { detectFileKind, readWorkbook, sheetRows } from "./workbook.js";

export class UnreadableFileError extends Error {}

const SUMBER_CHANNEL = {
  sellerLive: "LIVE penjual",
  sellerVideo: "Video penjual",
  creatorAffiliate: "Afiliasi",
  productCards: "Kartu produk penjual",
};

const bulat = (v) => (v == null ? null : Math.round(v));
// Parser Product List mengembalikan rasio (5,10% -> 0.051). Skema menyimpan persen (5.10).
const persen = (v) => (v == null ? null : Math.round(v * 1_000_000) / 10_000);
const tanpaNull = (obj) =>
  Object.fromEntries(Object.entries(obj).filter(([, v]) => v != null));

function metrikFunnel(m, atc) {
  return {
    impresi_produk: bulat(m.impressions),
    klik_produk: bulat(m.clicks),
    ctr: persen(m.ctr),
    tambah_keranjang: bulat(m.atc),
    persen_tambah_keranjang: persen(m.atcRate),
    ctor: persen(m.ctor),
    impresi_unik: bulat(m.uniqueImpressions),
    klik_unik: bulat(m.uniqueClicks),
    ctr_unik: persen(m.uniqueCtr),
    pembeli_tambah_keranjang: bulat(atc),
    persen_atc_unik: persen(m.uniqueAtcRate),
    ctor_unik: persen(m.uniqueCtor),
  };
}

function toPerformaRows(p) {
  const rows = [
    {
      id_produk: p.productId,
      sumber: "Semua",
      gmv: p.gmv,
      pesanan: bulat(p.orders),
      pesanan_sku: bulat(p.skuOrders),
      unit_terjual: bulat(p.unitsSold),
      est_pembeli: bulat(p.estBuyers),
      aov: p.aov,
      pengembalian_dana: p.refund,
      ...metrikFunnel(p, p.uniqueAtcBuyers),
      metrik_lain: tanpaNull({
        liveGmv: p.liveGmv,
        videoGmv: p.videoGmv,
        creatorGmv: p.creatorGmv,
        productCardGmv: p.productCardGmv,
        gmvWithTax: p.gmvWithTax,
        tax: p.tax,
        gmvSubsidy: p.gmvSubsidy,
        shippingFees: p.shippingFees,
        refundUnits: p.refundUnits,
        refundBuyers: p.refundBuyers,
        ...(Object.values(p.storeTab).some((v) => v != null) && { storeTab: tanpaNull(p.storeTab) }),
      }),
    },
  ];

  for (const [key, sumber] of Object.entries(SUMBER_CHANNEL)) {
    const ch = p.channelMetrics?.[key];
    if (!ch || Object.values(ch).every((v) => v == null)) continue;
    const {
      gmv, reportedGmv, orders, skuOrders, units, estBuyers, aov, uniqueAtc,
      impressions, clicks, ctr, atc, atcRate, ctor, uniqueImpressions, uniqueClicks,
      uniqueCtr, uniqueAtcRate, uniqueCtor, ...lain
    } = ch;
    rows.push({
      id_produk: p.productId,
      sumber,
      // Kolom "Perolehan GMV" per sumber; GMV dari blok utama disimpan di metrik_lain.
      gmv: reportedGmv ?? gmv,
      pesanan: bulat(orders),
      pesanan_sku: bulat(skuOrders),
      unit_terjual: bulat(units),
      est_pembeli: bulat(estBuyers),
      aov,
      pengembalian_dana: null,
      ...metrikFunnel(ch, uniqueAtc),
      metrik_lain: tanpaNull({ ...lain, ...(reportedGmv != null && { gmv }) }),
    });
  }
  return rows;
}

function parseProductList(wb, fileName) {
  const sheetName = wb.SheetNames.includes("Sheet1") ? "Sheet1" : wb.SheetNames[0];
  const rows = sheetRows(wb.Sheets[sheetName], { raw: true });
  const result = parseProductListRows(rows, fileName, sheetName);
  if (result.fatal) return { fatal: result.fatal };
  if (!result.reportStartDate || !result.reportEndDate) {
    return { fatal: "Periode laporan di sel A1 tidak terbaca (format: DD/MM/YYYY~DD/MM/YYYY)." };
  }

  const rejected = result.rejected.map((r) => ({ baris: r.row, alasan: r.reason }));
  const produk = new Map();
  for (const p of result.products) {
    if (!p.productId) {
      rejected.push({ baris: p.excelRow, alasan: "ID Produk kosong" });
      continue;
    }
    produk.set(p.productId, p); // ID yang sama dua kali: baris terakhir dipakai
  }
  return {
    laporan: {
      periode_mulai: result.reportStartDate,
      periode_selesai: result.reportEndDate,
      jumlah_hari: result.reportDays,
      nama_sheet: sheetName,
      jumlah_kolom: result.columnCount,
      peringatan_skema: result.schemaWarning,
    },
    produk: [...produk.values()].map((p) => ({
      id_produk: p.productId,
      nama: p.name,
      rentang_gmv: p.classification || null,
    })),
    performa: [...produk.values()].flatMap(toPerformaRows),
    rejected,
    kualitas: {
      totalBaris: result.products.length + result.rejected.length,
      produkUnik: produk.size,
      idProdukGanda: result.products.filter((p) => p.productId).length - produk.size,
      jumlahKolom: result.columnCount,
      peringatanSkema: result.schemaWarning,
      persenLebihDari100: result.pctOver100Count,
      periodeLaporan: result.reportingPeriod,
    },
  };
}

export function parseImportFile(buffer, fileName) {
  let wb;
  try {
    wb = readWorkbook(buffer, fileName);
  } catch {
    throw new UnreadableFileError("File tidak bisa dibaca. Pastikan file .xlsx atau .csv tidak rusak.");
  }
  const kind = detectFileKind(wb);
  const parsers = {
    orders: () => parseOrders(wb),
    earnings: () => parseEarnings(wb),
    unsettled: () => parseUnsettled(wb),
    invoice: () => parseInvoices(wb),
    productList: () => parseProductList(wb, fileName),
  };
  if (!parsers[kind]) {
    throw new UnreadableFileError(
      'Struktur file tidak dikenali. Unggah ekspor "Semua pesanan", "Pendapatan", ' +
        '"Status pembayaran", "Product List", atau invoice "Biaya Iklan" dari TikTok Shop.',
    );
  }
  const result = parsers[kind]();
  return { kind, rejected: [], kualitas: {}, ...result };
}
