// Disalin dari batik-gupala-app/src/utils/metrics.js (buildFinancialReport dan fungsi pendukungnya)
// agar angka Laporan Keuangan di API sama dengan client. Ubah aturan bisnis di kedua tempat sekaligus.
//
// Bentuk data masukan sama dengan hasil importer client:
// - lines: baris pesanan per SKU { key, orderId, date, status, cancelType, sellerSku, typeCode,
//   qty, returnQty, gross, sellerDiscount, platformDiscount, net, orderAmount }
// - earnings: baris Detail pesanan file Pendapatan { orderId, settlement, totalFee, fees }
// - unsettled: baris snapshot Status Pembayaran terbaru { orderId, totalFee, fees }
// - feeSummary: sheet Laporan file Pendapatan [{ label, level, value }]
import { PLATFORM_FEE_COMPONENTS } from "../importers/fees.js";

// Estimasi biaya platform untuk pesanan yang belum punya data biaya (sama dengan client).
export const DEFAULT_FEE_RATE = 0.187;

// Urutan kategori bawaan bila daftar kategori kosong.
const DEFAULT_CATEGORIES = [
  { code: "KMJ", label: "Kemeja" },
  { code: "HEM", label: "Hem" },
  { code: "KAIN", label: "Kain" },
];

const FEE_LABELS = PLATFORM_FEE_COMPONENTS.map(([label]) => label);

// Label sumber (file ekspor) yang berbeda dengan nama resmi komponen.
const FEE_COMPONENT_ALIASES = {
  "Biaya komisi platform": "Estimasi komisi platform",
  "Biaya Pembayaran": "Estimasi biaya pembayaran",
  "Biaya pembayaran": "Estimasi biaya pembayaran",
  "Insurance reimbursement": "Penggantian biaya asuransi",
  "Komisi Afiliasi": "Estimasi komisi afiliasi",
  "Komisi afiliasi": "Estimasi komisi afiliasi",
  "Biaya produk sesuai jarak dari Program Horison+":
    "Biaya pengiriman sesuai jarak dari Program Horison+",
};

// ---------- tanggal ----------

const pad = (n) => String(n).padStart(2, "0");

function addDays(iso, days) {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

function eachDay(from, to) {
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    out.push(d);
  }
  return out;
}

// ---------- status baris ----------

const cancelTypeText = (l) =>
  String(l?.cancelType ?? "")
    .trim()
    .toLowerCase();

// "Cancel" mengikuti Order Status bernilai "Dibatalkan".
export const isCancel = (l) => l?.status === "Dibatalkan";

// "Return/Refund" dibaca dari kolom Cancelation/Return Type. Retur yang sudah diterima penjual tetap
// berstatus "Selesai". Pre-order yang diretur ditulis "Cancel" walau Order Status-nya bukan "Dibatalkan".
export const isReturn = (l) => {
  const c = cancelTypeText(l);
  if (
    c === "return/refund" ||
    c.includes("return") ||
    c.includes("retur") ||
    c.includes("refund") ||
    c.includes("pengembalian")
  ) {
    return true;
  }
  return (c.includes("cancel") || c.includes("batal")) && l?.status !== "Dibatalkan";
};

export const isValid = (l) => !isCancel(l) && !isReturn(l);

const lineFee = (l) => Math.abs(Number(l.fee) || 0);
const lineUnits = (l) => (isValid(l) ? l.qty - l.returnQty : 0);

export const filterByRange = (rows, from, to, key = "date", days = null) => {
  const daySet = days ? new Set(days) : null;
  return rows.filter(
    (r) =>
      (!from || r[key] >= from) &&
      (!to || r[key] <= to) &&
      (!daySet || daySet.has(r[key])),
  );
};

// ---------- biaya per pesanan ----------

function buildFeeMaps(earnings, unsettled) {
  const e = {};
  const u = {};
  earnings.forEach((r) => {
    e[r.orderId] = (e[r.orderId] || 0) + r.totalFee;
  });
  unsettled.forEach((r) => {
    u[r.orderId] = (u[r.orderId] || 0) + (r.totalFee ?? r.estFee);
  });
  return { e, u };
}

// Total biaya platform per Order ID: status pembayaran > Detail pesanan > estimasi.
export function buildOrderFees(orders, earnings, unsettled) {
  const maps = buildFeeMaps(earnings, unsettled);
  const result = {};
  const seen = new Set();
  orders.forEach((l) => {
    if (seen.has(l.orderId)) {
      return;
    }
    seen.add(l.orderId);
    let raw = maps.u[l.orderId];
    if (raw === undefined) {
      raw = maps.e[l.orderId];
    }
    let estimated = false;
    if (raw === undefined) {
      raw = -(l.orderAmount || l.net) * DEFAULT_FEE_RATE;
      estimated = true;
    }
    result[l.orderId] = { fee: Math.abs(raw), estimated };
  });
  return result;
}

// Fee order dibagi ke setiap baris SKU secara proporsional terhadap subtotal setelah diskon.
export function attachFees(orders, feesByOrder) {
  const groups = new Map();
  orders.forEach((l) => {
    if (!groups.has(l.orderId)) {
      groups.set(l.orderId, []);
    }
    groups.get(l.orderId).push(l);
  });
  const allocations = new Map();
  groups.forEach((lines, orderId) => {
    const record = feesByOrder[orderId];
    const fee = record?.fee || 0;
    // Pesanan batal tanpa data biaya aktual tidak dikenai estimasi fee platform.
    if (record?.estimated && lines.every((l) => !isValid(l))) {
      lines.forEach((l) => allocations.set(l.key, 0));
      return;
    }
    const weightTotal = lines.reduce((sum, l) => sum + Math.max(Number(l.net) || 0, 0), 0);
    lines.forEach((l) => {
      const weight = weightTotal ? Math.max(Number(l.net) || 0, 0) / weightTotal : 1 / lines.length;
      allocations.set(l.key, fee * weight);
    });
  });
  return orders.map((l) => ({
    ...l,
    fee: allocations.get(l.key) || 0,
    feeEstimated: Boolean(feesByOrder[l.orderId]?.estimated),
  }));
}

export function platformFees(lines) {
  let total = 0;
  const estimatedOrders = new Set();
  lines.forEach((l) => {
    total += lineFee(l);
    if (l.feeEstimated && isValid(l)) {
      estimatedOrders.add(l.orderId);
    }
  });
  return { total, estimated: estimatedOrders.size };
}

// ---------- marketing ----------

// Biaya iklan dari invoice (Invoice amount w/ tax) per tanggal terbit.
export function marketingTotals(invoices, from, to, days = null) {
  const rows = filterByRange(invoices || [], from, to, "date", days);
  const total = rows.reduce(
    (sum, invoice) => sum + (Number(invoice.amountWithTax ?? invoice.amountNoTax ?? 0) || 0),
    0,
  );
  return { total, rows };
}

// Biaya kampanye dibagi rata per hari aktif.
export function adsTotals(campaigns, from, to, selectedDays = null) {
  const daySet = selectedDays ? new Set(selectedDays) : null;
  let spend = 0;
  (campaigns || []).forEach((c) => {
    const days = eachDay(c.start, c.end);
    const perSpend = c.spend / days.length;
    days.forEach((d) => {
      if ((from && d < from) || (to && d > to) || (daySet && !daySet.has(d))) {
        return;
      }
      spend += perSpend;
    });
  });
  return { spend };
}

// Biaya iklan yang dipakai laba rugi: invoice bila ada, selain itu kampanye.
export function campaignsSpend({ marketing, campaigns, from, to, days }) {
  return marketing.rows.length ? marketing.total : adsTotals(campaigns, from, to, days).spend;
}

// ---------- HPP ----------

const lineTypeCode = (l) => l.typeCode || "KMJ";

// HPP per produk (per SKU) dijumlahkan per kategori.
export function hppTotals(lines, productMap, categories = null) {
  const list = Array.isArray(categories) && categories.length ? categories : DEFAULT_CATEGORIES;
  const byType = Object.fromEntries(
    list.map((item) => [item.code, { code: item.code, label: item.label, units: 0, total: 0 }]),
  );
  const ensure = (code) => {
    if (!byType[code]) {
      byType[code] = { code, label: code, units: 0, total: 0 };
    }
    return byType[code];
  };
  let total = 0;
  const missing = new Set();
  lines.forEach((l) => {
    if (!isValid(l)) {
      return;
    }
    const code = lineTypeCode(l);
    const units = lineUnits(l);
    const unitHpp = Number(productMap[l.sellerSku]?.hpp) || 0;
    if (!unitHpp) {
      missing.add(l.sellerSku);
    }
    const v = unitHpp * units;
    total += v;
    const bucket = ensure(code);
    bucket.units += units;
    bucket.total += v;
  });
  return { total, byType: Object.values(byType), missing: [...missing] };
}

// ---------- 41 komponen biaya ----------

const normalizeFeeLabel = (label) =>
  String(label ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");

// Alias khusus sheet "Laporan": baris induk "Ongkir" (level 2) berisi jumlah rincian ongkir.
const SUMMARY_LABEL_ALIASES = {
  ...FEE_COMPONENT_ALIASES,
  Ongkir: "Ongkir yang ditalangi penyedia jasa logistik",
};

const ALIAS_BY_LABEL = new Map(
  Object.entries(SUMMARY_LABEL_ALIASES).map(([source, target]) => [normalizeFeeLabel(source), target]),
);

// Rincian 41 komponen dari sheet Laporan (baris level 2 antara "Total Biaya" dan "Penyesuaian").
export function feeComponentBreakdown(feeSummary = []) {
  const start = feeSummary.findIndex((row) => row.label === "Total Biaya");
  const end = feeSummary.findIndex((row) => row.label === "Penyesuaian");
  const sourceRows =
    start < 0
      ? []
      : feeSummary.slice(start + 1, end < 0 ? undefined : end).filter((row) => row.level === 2);

  const byLabel = new Map();
  sourceRows.forEach((row) => {
    const rawKey = normalizeFeeLabel(row.label);
    const canonical = ALIAS_BY_LABEL.get(rawKey) || String(row.label).trim();
    const key = normalizeFeeLabel(canonical);
    const current = byLabel.get(key);
    byLabel.set(key, {
      label: current?.label || String(row.label).trim(),
      value: (current?.value || 0) + (Number(row.value) || 0),
    });
  });

  const components = FEE_LABELS.map((label) => {
    const key = normalizeFeeLabel(label);
    const found = byLabel.get(key);
    if (found) {
      byLabel.delete(key);
    }
    return { label, value: found?.value || 0, present: Boolean(found) };
  });

  // Baris di luar 41 komponen resmi tidak masuk total.
  const excluded = [...byLabel.values()].map((row) => ({ label: row.label, value: row.value }));

  return {
    components,
    excluded,
    total: components.reduce((sum, row) => sum + row.value, 0),
    excludedTotal: excluded.reduce((sum, row) => sum + row.value, 0),
    hasDetail: sourceRows.length > 0,
    sourceCount: sourceRows.length,
    source: "summary",
  };
}

// Rincian 41 komponen dari data per pesanan: status pembayaran diutamakan, Detail pesanan untuk
// pesanan yang tidak tercakup. Kedua file saling melengkapi, bukan saling menggandakan.
export function feeComponentsFromRecords({ earnings = [], unsettled = [], lines = null } = {}) {
  const orderIds = lines ? new Set(lines.map((line) => line.orderId)) : null;
  const sourceByOrder = new Map();
  const totals = new Map();
  let matched = 0;

  const collect = (records, source) => {
    records.forEach((record) => {
      if (!record?.fees) {
        return;
      }
      if (orderIds && !orderIds.has(record.orderId)) {
        return;
      }
      const used = sourceByOrder.get(record.orderId);
      if (used && used !== source) {
        return;
      }
      if (!used) {
        sourceByOrder.set(record.orderId, source);
      }
      matched += 1;
      FEE_LABELS.forEach((label) => {
        totals.set(label, (totals.get(label) || 0) + (Number(record.fees[label]) || 0));
      });
    });
  };

  collect(unsettled, "unsettled");
  collect(earnings, "earnings");

  if (!matched) {
    return null;
  }
  const components = FEE_LABELS.map((label) => ({ label, value: totals.get(label) || 0, present: true }));
  return {
    components,
    excluded: [],
    total: components.reduce((sum, row) => sum + row.value, 0),
    excludedTotal: 0,
    hasDetail: true,
    sourceCount: matched,
    source: "records",
  };
}

// ---------- penjualan, status, pencairan ----------

export function salesBreakdown(lines = []) {
  let gross = 0;
  let sellerDiscount = 0;
  let cancelledGross = 0;
  let cancelledDiscount = 0;
  let returnGross = 0;
  let returnDiscount = 0;
  let returnQty = 0;

  lines.forEach((line) => {
    const lineGrossValue = Number(line.gross) || 0;
    const discount = Number(line.sellerDiscount ?? line.discount ?? 0) || 0;
    gross += lineGrossValue;
    sellerDiscount += discount;
    if (isCancel(line)) {
      cancelledGross += lineGrossValue;
      cancelledDiscount += discount;
    } else if (isReturn(line)) {
      returnGross += lineGrossValue;
      returnDiscount += discount;
      returnQty += Number(line.returnQty) || 0;
    }
  });

  const afterSellerDiscount = gross - sellerDiscount;
  const cancelledNet = cancelledGross - cancelledDiscount;
  const returnNet = returnGross - returnDiscount;
  // Omzet = Subtotal setelah diskon penjual - Dibatalkan - Return/Refund.
  const reportedSales = afterSellerDiscount - cancelledNet - returnNet;

  return {
    gross,
    sellerDiscount,
    afterSellerDiscount,
    cancelledGross,
    cancelledDiscount,
    cancelledNet,
    returnGross,
    returnDiscount,
    returnNet,
    returnQty,
    reportedSales,
  };
}

// Jumlah Order ID unik per status. Retur/Refund dipisahkan karena dapat berstatus "Selesai".
export function orderStatusSummary(lines = []) {
  const orderMap = new Map();
  lines.forEach((line) => {
    if (!orderMap.has(line.orderId)) {
      orderMap.set(line.orderId, { status: line.status || "Tidak diketahui", isReturnOrder: false });
    }
    if (isReturn(line)) {
      orderMap.get(line.orderId).isReturnOrder = true;
    }
  });
  const byStatus = new Map();
  orderMap.forEach((order) => {
    const name = order.isReturnOrder ? "Return/Refund" : order.status;
    byStatus.set(name, (byStatus.get(name) || 0) + 1);
  });
  const statuses = [...byStatus.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);
  const countOf = (name) => byStatus.get(name) || 0;
  return {
    total: orderMap.size,
    statuses,
    completed: countOf("Selesai"),
    shipped: countOf("Dikirim"),
    cancelled: countOf("Dibatalkan"),
    returned: countOf("Return/Refund"),
  };
}

// Pencairan dana: jumlah penyelesaian pembayaran (Detail pesanan) untuk Order ID pada periode.
// `hasData` dihitung dari seluruh file Pendapatan, bukan hanya baris yang dimuat.
export function settlementBreakdown(lines = [], earnings = [], hasEarnings = earnings.length > 0) {
  const orderIds = new Set(lines.map((line) => line.orderId));
  const perOrder = new Map();
  (earnings || []).forEach((row) => {
    if (!orderIds.has(row.orderId)) {
      return;
    }
    perOrder.set(row.orderId, (perOrder.get(row.orderId) || 0) + (Number(row.settlement) || 0));
  });
  return {
    total: [...perOrder.values()].reduce((sum, value) => sum + value, 0),
    coveredOrders: perOrder.size,
    totalOrders: orderIds.size,
    hasData: Boolean(hasEarnings),
  };
}

// ---------- laporan ----------

export function buildFinancialReport({
  lines = [],
  feeSummary = [],
  productMap = {},
  marketing = null,
  campaignsSpend: campaignSpend = 0,
  receivables = null,
  earnings = [],
  hasEarnings = earnings.length > 0,
  unsettled = [],
  productCategories = null,
} = {}) {
  const orders = orderStatusSummary(lines);
  const sales = salesBreakdown(lines);
  const periodFeeCalc = platformFees(lines);
  const periodFees = periodFeeCalc.total;
  const summaryFees = feeComponentBreakdown(feeSummary);
  const recordFees = feeComponentsFromRecords({ earnings, unsettled, lines });

  // Sumber rincian: per pesanan > total sheet Laporan yang diskalakan ke periode > sheet Laporan apa adanya.
  let fees = recordFees;
  if (!fees && summaryFees.hasDetail) {
    if (Math.abs(periodFees) > 0.5 && Math.abs(summaryFees.total) > 0.5) {
      const ratio = periodFees / summaryFees.total;
      fees = {
        components: summaryFees.components.map((row) => ({ ...row, value: row.value * ratio })),
        excluded: summaryFees.excluded.map((row) => ({ ...row, value: row.value * ratio })),
        total: periodFees,
        excludedTotal: summaryFees.excludedTotal * ratio,
        hasDetail: true,
        sourceCount: summaryFees.sourceCount,
        source: "scaled",
        factor: ratio,
      };
    } else {
      fees = summaryFees;
    }
  }
  if (!fees) {
    fees = summaryFees;
  }
  const settlements = settlementBreakdown(lines, earnings, hasEarnings);
  const hpp = hppTotals(lines, productMap, productCategories);
  const marketingInvoices = Number(marketing?.total) || 0;
  const marketingTotal = marketingInvoices > 0 ? marketingInvoices : Number(campaignSpend) || 0;
  const marketingSource = marketingInvoices > 0 ? "invoice" : campaignSpend > 0 ? "campaigns" : "none";

  // Revenue = Omzet dikurangi total 41 biaya potongan platform (nilai biaya negatif).
  const revenue = fees.hasDetail ? sales.reportedSales + fees.total : sales.reportedSales - periodFees;
  const grossProfit = revenue - hpp.total;
  const netProfit = grossProfit - marketingTotal;
  const pct = (value, base) => (base ? value / base : null);

  return {
    orders,
    sales,
    fees,
    periodFees,
    estimatedFeeOrders: periodFeeCalc.estimated,
    omzet: sales.reportedSales,
    hpp,
    marketing: {
      total: marketingTotal,
      source: marketingSource,
      rows:
        marketingTotal > 0
          ? [
              { label: "IKLAN GMV MAX", value: marketingTotal, pct: pct(marketingTotal, grossProfit) },
              { label: "IKLAN VIDEO", value: 0, pct: grossProfit ? 0 : null },
              { label: "IKLAN LIVE", value: 0, pct: grossProfit ? 0 : null },
            ]
          : [],
    },
    receivables: Number(receivables) || 0,
    settlements,
    revenue,
    revenuePct: pct(revenue, sales.afterSellerDiscount),
    grossProfit,
    grossMargin: pct(grossProfit, revenue),
    netProfit,
    netMargin: pct(netProfit, sales.reportedSales),
    marketingPct: pct(marketingTotal, grossProfit),
    hppPct: pct(hpp.total, revenue),
    receivablesPct: pct(Number(receivables) || 0, netProfit),
    settlementsPct: pct(settlements.total, netProfit),
  };
}
