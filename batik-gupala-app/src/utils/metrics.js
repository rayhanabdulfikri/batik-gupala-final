// Perhitungan metrik dashboard. Murni (pure function) agar mudah diuji dan dipindah ke Back-End.
// Definisi PIC:
// - Omzet = semua (SKU Subtotal Before Discount - SKU Seller Discount)
//   dikurangi (SKU Subtotal Before Discount - SKU Platform Discount) untuk Dibatalkan & Return/Refund.
// - Revenue = Omzet - Total Fee (biaya platform).
// - Laba kotor = Revenue - HPP. Laba bersih = Laba kotor - biaya iklan - pengeluaran lain.
// buildFinancialReport dan fungsi pendukungnya disalin ke API: batik-gupala-api/src/lib/reports/financial.js.
// Ubah keduanya sekaligus.
import { addDays, diffDays, eachDay } from './format.js';
import { shortProductName } from './normalizers.js';
import {
  DEFAULT_FEE_RATE,
  FEE_COMPONENT_ALIASES,
  PLATFORM_FEE_COMPONENTS,
  PRODUCT_TYPE_BY_LABEL,
  PRODUCT_TYPES,
} from './constants.js';

const cancelTypeText = (l) => String(l?.cancelType ?? '').trim().toLowerCase();

// "Cancel" mengikuti Order Status & Order Substatus bernilai "Dibatalkan".
export const isCancel = (l) => l?.status === 'Dibatalkan';

// "Return/Refund" dibaca dari kolom Cancelation/Return Type. Retur yang sudah
// diterima penjual tetap berstatus "Selesai", jadi status tidak bisa dipakai.
// Khusus pre-order, platform menulis "Cancel" walau transaksinya retur (contoh
// 587090733385352454), jadi "Cancel" yang Order Status-nya bukan "Dibatalkan"
// tetap dihitung Return/Refund.
export const isReturn = (l) => {
  const c = cancelTypeText(l);
  if (
    c === 'return/refund' ||
    c.includes('return') ||
    c.includes('retur') ||
    c.includes('refund') ||
    c.includes('pengembalian')
  ) {
    return true;
  }
  return (c.includes('cancel') || c.includes('batal')) && l?.status !== 'Dibatalkan';
};

// Baris valid = penjualan bersih: bukan pembatalan dan bukan retur/refund.
export const isValid = (l) => !isCancel(l) && !isReturn(l);

const lineGross = (l) => Number(l.gross) || 0;
const lineSellerDiscount = (l) => Number(l.sellerDiscount ?? l.discount ?? 0) || 0;
const linePlatformDiscount = (l) => Number(l.platformDiscount) || 0;

// Omzet per baris. Untuk baris batal/retur, selisih before discount dan platform discount
// dikurangkan sesuai aturan PIC. Data lama yang belum memisahkan diskon penjual/platform
// memakai nilai bersih (net) apa adanya.
export const lineOmzet = (l) => {
  if (l.sellerDiscount == null && l.platformDiscount == null) {
    return Number(l.net) || 0;
  }
  const gross = lineGross(l);
  const seller = lineSellerDiscount(l);
  if (!isValid(l) || isReturn(l)) {
    return gross - seller - (gross - linePlatformDiscount(l));
  }
  return gross - seller;
};

export const lineFee = (l) => Math.abs(Number(l.fee) || 0);
export const lineRevenue = (l) => lineOmzet(l) - lineFee(l);
export const lineUnits = (l) => (isValid(l) ? l.qty - l.returnQty : 0);

// Nominal dan qty pesanan berstatus Dibatalkan. Nominal memakai subtotal setelah
// diskon penjual (sama dengan baris "Dibatalkan" pada Laporan Keuangan).
export const lineCancelledNominal = (l) =>
  (Number(l.gross) || 0) - (Number(l.sellerDiscount ?? l.discount ?? 0) || 0);
export const lineCancelledQty = (l) =>
  Math.max((Number(l.qty) || 0) - (Number(l.returnQty) || 0), 0);

/*
 * Filter baris berdasarkan rentang tanggal. Parameter `days` (opsional) berisi
 * daftar tanggal terpilih dari kalender; bila ada, hanya tanggal itu yang dihitung.
 */
export const filterByRange = (rows, from, to, key = 'date', days = null) => {
  const daySet = days ? new Set(days) : null;
  return rows.filter(
    (r) =>
      (!from || r[key] >= from) &&
      (!to || r[key] <= to) &&
      (!daySet || daySet.has(r[key])),
  );
};

export function summarize(lines) {
  const ids = new Set();
  const cancelled = new Set();
  const returned = new Set();
  const estimated = new Set();
  let revenue = 0,
    omzet = 0,
    fees = 0,
    units = 0,
    gross = 0,
    discount = 0;
  lines.forEach((l) => {
    revenue += lineRevenue(l);
    omzet += lineOmzet(l);
    fees += lineFee(l);
    if (l.feeEstimated && isValid(l)) {
      estimated.add(l.orderId);
    }
    if (isCancel(l)) {
      cancelled.add(l.orderId);
      return;
    }
    if (isReturn(l)) {
      returned.add(l.orderId);
      return;
    }
    ids.add(l.orderId);
    units += lineUnits(l);
    gross += l.gross;
    discount += l.discount;
  });
  const total = ids.size + cancelled.size + returned.size;
  return {
    omzet,
    revenue,
    fees,
    estimatedFees: estimated.size,
    units,
    gross,
    discount,
    orders: ids.size,
    cancelled: cancelled.size,
    returned: returned.size,
    cancelRate: total ? cancelled.size / total : 0,
    revenuePerPcs: units ? revenue / units : 0,
    aov: ids.size ? revenue / ids.size : 0,
  };
}

export const growth = (cur, prev) => (prev ? (cur - prev) / Math.abs(prev) : null);

// Periode pembanding: hari yang sama pada bulan sebelumnya (jika dalam satu bulan), atau rentang sama panjang tepat sebelumnya
export function previousRange({ from, to }) {
  if (!from || !to) {
    return { from: null, to: null };
  }
  if (from.slice(0, 7) === to.slice(0, 7)) {
    const [y, m] = from.split('-').map(Number);
    const pm = m === 1 ? 12 : m - 1;
    const py = m === 1 ? y - 1 : y;
    const p = (n) => String(n).padStart(2, '0');
    const last = new Date(py, pm, 0).getDate();
    const d1 = Math.min(Number(from.slice(8)), last);
    const d2 = Math.min(Number(to.slice(8)), last);
    return { from: `${py}-${p(pm)}-${p(d1)}`, to: `${py}-${p(pm)}-${p(d2)}` };
  }
  const len = diffDays(from, to) + 1;
  return { from: addDays(from, -len), to: addDays(from, -1) };
}

export function dataBounds(orders) {
  if (!orders.length) {
    return { min: null, max: null };
  }
  let min = orders[0].date,
    max = orders[0].date;
  orders.forEach((o) => {
    if (o.date < min) {
      min = o.date;
    }
    if (o.date > max) {
      max = o.date;
    }
  });
  return { min, max };
}

export function dailySeries(lines, from, to, days = null) {
  const map = {};
  const daySet = days ? new Set(days) : null;
  eachDay(from, to)
    .filter((d) => !daySet || daySet.has(d))
    .forEach((d) => {
      map[d] = { date: d, revenue: 0, omzet: 0, fees: 0, units: 0, ids: new Set() };
    });
  lines.forEach((l) => {
    const r = map[l.date];
    if (!r) {
      return;
    }
    r.revenue += lineRevenue(l);
    r.omzet += lineOmzet(l);
    r.fees += lineFee(l);
    if (isValid(l)) {
      r.units += lineUnits(l);
      r.ids.add(l.orderId);
    }
  });
  return Object.values(map).map(({ ids, ...r }) => ({ ...r, orders: ids.size }));
}

export function groupLines(lines, keyFn) {
  const map = {};
  lines.forEach((l) => {
    const k = keyFn(l);
    map[k] ||= { name: k, omzet: 0, revenue: 0, fees: 0, units: 0 };
    map[k].omzet += lineOmzet(l);
    map[k].revenue += lineRevenue(l);
    map[k].fees += lineFee(l);
    map[k].units += lineUnits(l);
  });
  return Object.values(map).sort((a, b) => b.omzet - a.omzet);
}

// Pengelompokan memakai nama produk asli dari Product List lebih dulu, karena
// satu produk (banyak SKU ID) harus menjadi satu baris ranking. Bila nama belum
// ada, pakai idProduk, lalu kategori|motif dari SKU Seller.
const listingKey = (l) =>
  l.productListingName
    ? `nama:${String(l.productListingName).replace(/\s+/g, ' ').trim().toLowerCase()}`
    : '';
const productGroupKey = (l) => listingKey(l) || l.productId || l.productKey;

export function productRanking(lines, prevLines, productMap) {
  const groupKey = productGroupKey;
  const cur = groupLines(lines, groupKey);
  const prev = Object.fromEntries(
    groupLines(prevLines, groupKey).map((p) => [p.name, p]),
  );
  const names = {};
  const types = {};
  const costs = {};
  lines.forEach((l) => {
    const key = groupKey(l);
    names[key] ||= l.productListingName || l.productName;
    types[key] ||= l.type;
    if (!isValid(l)) {
      return;
    }
    const categoryHpp = Number(productMap[l.sellerSku]?.hpp) || 0;
    costs[key] = (costs[key] || 0) + categoryHpp * lineUnits(l);
  });
  const total = cur.reduce((s, p) => s + p.omzet, 0);
  return cur
    .map((p) => {
      const cost = costs[p.name] || 0;
      const label = names[p.name] || p.name;
      return {
        key: p.name,
        name: shortProductName(label) || label,
        fullName: label,
        type: types[p.name] || String(p.name).split('|')[0],
        omzet: p.omzet,
        revenue: p.revenue,
        fees: p.fees,
        units: p.units,
        share: total ? p.omzet / total : 0,
        prevOmzet: prev[p.name]?.omzet || 0,
        growth: growth(p.omzet, prev[p.name]?.omzet || 0),
        hpp: p.units ? cost / p.units : 0,
        hppTotal: cost,
        grossProfit: p.revenue - cost,
        margin: p.revenue ? (p.revenue - cost) / p.revenue : null,
      };
    })
    .sort((a, b) => b.omzet - a.omzet)
    .map((p, i) => ({ ...p, rank: i + 1 }));
}

// Ringkasan pesanan Dibatalkan untuk periode terpilih.
export function cancelledSummary(lines = []) {
  const orderIds = new Set();
  let units = 0;
  let nominal = 0;
  lines.forEach((l) => {
    if (!isCancel(l)) {
      return;
    }
    orderIds.add(l.orderId);
    units += lineCancelledQty(l);
    nominal += lineCancelledNominal(l);
  });
  return { orders: orderIds.size, units, nominal };
}

// Ranking produk untuk pesanan Dibatalkan (variabel sama: qty, nominal, persentase).
export function cancelledProductRanking(lines = []) {
  const map = {};
  lines.forEach((l) => {
    if (!isCancel(l)) {
      return;
    }
    const key = productGroupKey(l);
    map[key] ||= {
      key,
      fullName: l.productListingName || l.productName || key,
      units: 0,
      nominal: 0,
      orderIds: new Set(),
    };
    map[key].units += lineCancelledQty(l);
    map[key].nominal += lineCancelledNominal(l);
    map[key].orderIds.add(l.orderId);
  });
  const rows = Object.values(map).map(({ orderIds, ...item }) => ({
    ...item,
    name: shortProductName(item.fullName) || item.fullName,
    orders: orderIds.size,
  }));
  const total = rows.reduce((sum, item) => sum + item.nominal, 0);
  return rows
    .map((item) => ({ ...item, share: total ? item.nominal / total : 0 }))
    .sort((a, b) => b.nominal - a.nominal)
    .map((item, i) => ({ ...item, rank: i + 1 }));
}

// Total biaya platform per Order ID: komponen biaya onhold/status pembayaran > biaya pendapatan > estimasi.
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

// Menempelkan fee order ke setiap baris SKU secara proporsional terhadap subtotal setelah diskon.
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
    const weightTotal = lines.reduce(
      (sum, l) => sum + Math.max(Number(l.net) || 0, 0),
      0,
    );
    lines.forEach((l) => {
      const weight = weightTotal
        ? Math.max(Number(l.net) || 0, 0) / weightTotal
        : 1 / lines.length;
      allocations.set(l.key, fee * weight);
    });
  });
  return orders.map((l) => ({
    ...l,
    fee: allocations.get(l.key) || 0,
    feeEstimated: Boolean(feesByOrder[l.orderId]?.estimated),
  }));
}

// Biaya iklan dari invoice (Invoice amount w/ tax) per tanggal issue.
export function marketingTotals(invoices, from, to, days = null) {
  const rows = filterByRange(invoices || [], from, to, 'date', days);
  const byDate = {};
  let total = 0;
  rows.forEach((invoice) => {
    const value = Number(invoice.amountWithTax ?? invoice.amountNoTax ?? 0) || 0;
    total += value;
    if (invoice.date) {
      byDate[invoice.date] = (byDate[invoice.date] || 0) + value;
    }
  });
  return { total, byDate, rows };
}

export function buildFeeMaps(earnings, unsettled) {
  const e = {},
    u = {};
  earnings.forEach((r) => {
    e[r.orderId] = (e[r.orderId] || 0) + r.totalFee;
  });
  unsettled.forEach((r) => {
    u[r.orderId] = (u[r.orderId] || 0) + (r.totalFee ?? r.estFee);
  });
  return { e, u };
}

// Total fee platform per tanggal. Nilai per baris sudah dialokasikan oleh attachFees sehingga
// jumlahnya sama dengan Omzet - Revenue pada ringkasan periode.
export function platformFees(lines) {
  const byDate = {};
  const estimatedOrders = new Set();
  let total = 0;
  lines.forEach((l) => {
    const fee = lineFee(l);
    total += fee;
    if (l.date) {
      byDate[l.date] = (byDate[l.date] || 0) + fee;
    }
    if (l.feeEstimated && isValid(l)) {
      estimatedOrders.add(l.orderId);
    }
  });
  return { total, byDate, estimated: estimatedOrders.size };
}

// Kategori diambil dari kode SKU Seller (awalan productKey). Kode kategori dapat
// ditambah penjual, jadi kode apa pun diterima.
export const lineTypeCode = (l) => {
  const fromKey = String(l.productKey || '').split('|')[0];
  if (fromKey) {
    return fromKey;
  }
  return (
    PRODUCT_TYPE_BY_LABEL[l.type] ||
    String(l.type || '').trim().toUpperCase() ||
    'KMJ'
  );
};

// Pesanan Dibatalkan per jenis produk (KMJ/HEM/KAIN + kategori lain).
export function cancelledTypeTotals(lines = [], categories = null) {
  const list =
    Array.isArray(categories) && categories.length
      ? categories
      : Object.entries(PRODUCT_TYPES).map(([code, label]) => ({ code, label }));
  const byType = Object.fromEntries(
    list.map((item) => [
      item.code,
      { code: item.code, label: item.label, units: 0, nominal: 0 },
    ]),
  );
  const ensure = (code) => {
    if (!byType[code]) {
      byType[code] = { code, label: code, units: 0, nominal: 0 };
    }
    return byType[code];
  };
  const orderIds = new Set();
  let units = 0;
  let nominal = 0;
  lines.forEach((l) => {
    if (!isCancel(l)) {
      return;
    }
    const value = lineCancelledNominal(l);
    const qty = lineCancelledQty(l);
    orderIds.add(l.orderId);
    units += qty;
    nominal += value;
    const bucket = ensure(lineTypeCode(l));
    bucket.units += qty;
    bucket.nominal += value;
  });
  return {
    orders: orderIds.size,
    units,
    nominal,
    byType: Object.values(byType),
  };
}

// HPP diinput manual per produk (per SKU). Untuk laporan, HPP dijumlahkan
// per kategori (KMJ/HEM/KAIN + kategori tambahan penjual).
export function hppTotals(lines, productMap, categories = null) {
  const list =
    Array.isArray(categories) && categories.length
      ? categories
      : Object.entries(PRODUCT_TYPES).map(([code, label]) => ({ code, label }));
  const byDate = {};
  const byType = Object.fromEntries(
    list.map((item) => [
      item.code,
      { code: item.code, label: item.label, units: 0, total: 0 },
    ]),
  );
  const ensure = (code) => {
    if (!byType[code]) {
      byType[code] = { code, label: code, units: 0, total: 0 };
    }
    return byType[code];
  };
  let total = 0;
  const missing = new Set();
  const missingTypes = new Set();
  lines.forEach((l) => {
    if (!isValid(l)) {
      return;
    }
    const code = lineTypeCode(l);
    const units = lineUnits(l);
    const unitHpp = Number(productMap[l.sellerSku]?.hpp) || 0;
    if (!unitHpp) {
      missing.add(l.sellerSku);
      missingTypes.add(code);
    }
    const v = unitHpp * units;
    total += v;
    byDate[l.date] = (byDate[l.date] || 0) + v;
    const bucket = ensure(code);
    bucket.units += units;
    bucket.total += v;
  });
  return {
    total,
    byDate,
    byType: Object.values(byType),
    missing: [...missing],
    missingTypes: [...missingTypes],
    hasHpp: total > 0,
  };
}

// Biaya kampanye dibagi rata per hari aktif
export function adsTotals(campaigns, from, to, selectedDays = null) {
  const daySet = selectedDays ? new Set(selectedDays) : null;
  const byDate = {};
  let spend = 0,
    revenue = 0;
  campaigns.forEach((c) => {
    const days = eachDay(c.start, c.end);
    const perSpend = c.spend / days.length;
    const perRev = c.revenue / days.length;
    days.forEach((d) => {
      if ((from && d < from) || (to && d > to) || (daySet && !daySet.has(d))) {
        return;
      }
      spend += perSpend;
      revenue += perRev;
      byDate[d] = (byDate[d] || 0) + perSpend;
    });
  });
  return { spend, revenue, roas: spend ? revenue / spend : null, byDate };
}

export function expenseTotals(expenses, from, to, days = null) {
  const rows = filterByRange(expenses, from, to, 'date', days);
  const byDate = {};
  let total = 0;
  rows.forEach((e) => {
    total += e.amount;
    byDate[e.date] = (byDate[e.date] || 0) + e.amount;
  });
  return { total, byDate, rows };
}

// Laba rugi untuk satu periode. Revenue sudah bersih dari biaya platform.
export function buildPnl(state, from, to, days = null) {
  const lines = filterByRange(state.orders, from, to, 'date', days);
  const productMap = Object.fromEntries(state.products.map((p) => [p.key, p]));
  const s = summarize(lines);
  const feeCalc = platformFees(lines);
  const hpp = hppTotals(lines, productMap, state.productCategories);
  const campaignAds = adsTotals(state.campaigns, from, to, days);
  const marketing = marketingTotals(state.marketingInvoices, from, to, days);
  const ads = marketing.rows.length
    ? {
        spend: marketing.total,
        revenue: campaignAds.revenue,
        roas: marketing.total ? campaignAds.revenue / marketing.total : null,
        byDate: marketing.byDate,
        source: 'invoice',
      }
    : { ...campaignAds, source: 'campaign' };
  const exp = expenseTotals(state.expenses, from, to, days);
  const grossProfit = s.revenue - hpp.total;
  const netProfit = grossProfit - ads.spend - exp.total;
  return {
    summary: s,
    fees: { ...feeCalc, total: s.fees },
    hpp,
    ads,
    marketing,
    expenses: exp,
    grossProfit,
    netProfit,
    grossMargin: s.revenue ? grossProfit / s.revenue : null,
    netMargin: s.revenue ? netProfit / s.revenue : null,
  };
}

export function dailyProfit(state, from, to, days = null) {
  const lines = filterByRange(state.orders, from, to, 'date', days);
  const productMap = Object.fromEntries(state.products.map((p) => [p.key, p]));
  const series = dailySeries(lines, from, to, days);
  const hpp = hppTotals(lines, productMap, state.productCategories).byDate;
  const campaignAds = adsTotals(state.campaigns, from, to, days).byDate;
  const marketing = marketingTotals(state.marketingInvoices, from, to, days);
  const ads = marketing.rows.length ? marketing.byDate : campaignAds;
  const exp = expenseTotals(state.expenses, from, to, days).byDate;
  return series.map((d) => ({
    date: d.date,
    revenue: d.revenue,
    profit: Math.round(
      d.revenue - (hpp[d.date] || 0) - (ads[d.date] || 0) - (exp[d.date] || 0),
    ),
  }));
}

const normalizeFeeLabel = (label) =>
  String(label ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');

/*
 * Rincian 41 komponen biaya/potongan platform. Nilai diambil dari feeSummary file
 * Pendapatan (baris level 2 antara "Total Biaya" dan "Penyesuaian") dan tetap
 * mempertahankan tanda asli: biaya negatif, penggantian/subsidi positif.
 * Komponen yang tidak ada pada file tetap tampil dengan nilai 0.
 * Baris biaya di luar 41 komponen resmi tidak dimasukkan ke total laporan.
 */
// Alias khusus sheet "Laporan": baris induk "Ongkir" (level 2) berisi jumlah rincian
// ongkir di level 3. Pada Detail pesanan tidak dipakai karena di sana "Ongkir" sudah
// berupa kolom sendiri yang dapat tumpang tindih dengan kolom rinciannya.
const SUMMARY_LABEL_ALIASES = {
  ...FEE_COMPONENT_ALIASES,
  Ongkir: 'Ongkir yang ditalangi penyedia jasa logistik',
};

const ALIAS_BY_LABEL = new Map(
  Object.entries(SUMMARY_LABEL_ALIASES).map(([source, target]) => [
    normalizeFeeLabel(source),
    target,
  ]),
);

export function feeComponentBreakdown(feeSummary = []) {
  const start = feeSummary.findIndex((row) => row.label === 'Total Biaya');
  const end = feeSummary.findIndex((row) => row.label === 'Penyesuaian');
  const sourceRows =
    start < 0
      ? []
      : feeSummary
          .slice(start + 1, end < 0 ? undefined : end)
          .filter((row) => row.level === 2);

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

  const components = PLATFORM_FEE_COMPONENTS.map((label) => {
    const key = normalizeFeeLabel(label);
    const found = byLabel.get(key);
    if (found) {
      byLabel.delete(key);
    }
    return {
      label,
      value: found?.value || 0,
      present: Boolean(found),
    };
  });

  // Baris di luar 41 komponen resmi: tidak masuk total, hanya dicatat untuk catatan audit.
  const excluded = [...byLabel.values()].map((row) => ({
    label: row.label,
    value: row.value,
  }));

  return {
    components,
    excluded,
    total: components.reduce((sum, row) => sum + row.value, 0),
    excludedTotal: excluded.reduce((sum, row) => sum + row.value, 0),
    hasDetail: sourceRows.length > 0,
    sourceCount: sourceRows.length,
  };
}

/*
 * Rincian 41 komponen biaya untuk satu pesanan (dipakai di detail transaksi).
 * Hanya 41 komponen resmi yang dijumlahkan; baris biaya lain tidak masuk.
 */
export function feeComponentsForOrder({ orderId, earnings = [], unsettled = [] } = {}) {
  if (!orderId) {
    return null;
  }
  const totals = new Map();
  const usedSources = new Set();
  let matched = 0;
  const collect = (records, source) => {
    records.forEach((record) => {
      if (record.orderId !== orderId || !record.fees) {
        return;
      }
      if (usedSources.size > 0 && !usedSources.has(source)) {
        return;
      }
      usedSources.add(source);
      matched += 1;
      PLATFORM_FEE_COMPONENTS.forEach((label) => {
        totals.set(
          label,
          (totals.get(label) || 0) + (Number(record.fees[label]) || 0),
        );
      });
    });
  };
  collect(unsettled, 'unsettled');
  collect(earnings, 'earnings');
  if (!matched) {
    return null;
  }
  const components = PLATFORM_FEE_COMPONENTS.map((label) => ({
    label,
    value: totals.get(label) || 0,
  }));
  return {
    components,
    total: components.reduce((sum, row) => sum + row.value, 0),
    hasDetail: true,
  };
}

/*
 * Rincian 41 komponen biaya dari data per pesanan. Sumber utama adalah file status
 * pembayaran (onhold_unsettle) yang memuat kolom biaya resmi; file Detail pesanan
 * (income) dipakai untuk pesanan yang tidak tercakup file status pembayaran.
 * Kedua file saling melengkapi (settled vs unsettled), bukan saling menggandakan.
 */
export function feeComponentsFromRecords({
  earnings = [],
  unsettled = [],
  lines = null,
} = {}) {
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
      PLATFORM_FEE_COMPONENTS.forEach((label) => {
        totals.set(
          label,
          (totals.get(label) || 0) + (Number(record.fees[label]) || 0),
        );
      });
    });
  };

  // File status pembayaran diutamakan sesuai aturan PIC.
  collect(unsettled, 'unsettled');
  collect(earnings, 'earnings');

  if (!matched) {
    return null;
  }
  const components = PLATFORM_FEE_COMPONENTS.map((label) => ({
    label,
    value: totals.get(label) || 0,
    present: true,
  }));
  return {
    components,
    excluded: [],
    total: components.reduce((sum, row) => sum + row.value, 0),
    excludedTotal: 0,
    hasDetail: true,
    sourceCount: matched,
    source: 'records',
  };
}

// Nilai penjualan: subtotal sebelum diskon, diskon penjual, pembatalan, dan retur.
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
  // Retur yang belum berstatus Dibatalkan ikut dikurangkan agar tidak dihitung ganda.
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

// Empat Order Status resmi + Return/Refund dari Cancelation/Return Type.
export const ORDER_STATUS_CATEGORIES = [
  'Perlu dikirim',
  'Dikirim',
  'Selesai',
  'Dibatalkan',
  'Return/Refund',
];

// Jumlah Order ID unik per status (satu status per Order ID, bukan per baris SKU).
// Retur/Refund dipisahkan dari Order Status karena dapat berstatus "Selesai".
export function orderStatusSummary(lines = []) {
  const orderMap = new Map();
  lines.forEach((line) => {
    if (!orderMap.has(line.orderId)) {
      orderMap.set(line.orderId, {
        status: line.status || 'Tidak diketahui',
        isReturnOrder: false,
      });
    }
    if (isReturn(line)) {
      orderMap.get(line.orderId).isReturnOrder = true;
    }
  });
  const byStatus = new Map();
  orderMap.forEach((order) => {
    const name = order.isReturnOrder ? 'Return/Refund' : order.status;
    byStatus.set(name, (byStatus.get(name) || 0) + 1);
  });
  const statuses = [...byStatus.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);
  const countOf = (name) => byStatus.get(name) || 0;
  return {
    total: orderMap.size,
    statuses,
    completed: countOf('Selesai'),
    shipped: countOf('Dikirim'),
    cancelled: countOf('Dibatalkan'),
    returned: countOf('Return/Refund'),
  };
}

/*
 * Pencairan dana per pesanan: jumlah kolom "Jumlah Penyelesaian Pembayaran" dari
 * file income_* (sheet Detail pesanan) untuk setiap "ID Pesanan/Penyesuaian" yang
 * berelasi dengan "Order ID" pada file Semua_pesanan_*. Baris penyesuaian yang
 * tidak memiliki Order ID terkait tidak diikutkan dalam total laporan.
 */
export function settlementBreakdown(lines = [], earnings = []) {
  const orderIds = new Set(lines.map((line) => line.orderId));
  const perOrder = new Map();
  let outsideOrders = 0;

  (earnings || []).forEach((row) => {
    if (!orderIds.has(row.orderId)) {
      outsideOrders += 1;
      return;
    }
    perOrder.set(
      row.orderId,
      (perOrder.get(row.orderId) || 0) + (Number(row.settlement) || 0),
    );
  });

  return {
    total: [...perOrder.values()].reduce((sum, value) => sum + value, 0),
    perOrder,
    coveredOrders: perOrder.size,
    totalOrders: orderIds.size,
    outsideOrders,
    hasData: (earnings || []).length > 0,
  };
}

// Menyusun seluruh angka laporan keuangan cetak dari data yang sudah dibersihkan.
export function buildFinancialReport({
  lines = [],
  feeSummary = [],
  productMap = {},
  marketing = null,
  campaignsSpend = 0,
  receivables = null,
  earnings = [],
  unsettled = [],
  productCategories = null,
} = {}) {
  const orders = orderStatusSummary(lines);
  const sales = salesBreakdown(lines);
  const periodFees = platformFees(lines).total;
  const summaryFees = feeComponentBreakdown(feeSummary);
  const recordFees = feeComponentsFromRecords({ earnings, unsettled, lines });

  // Sumber rincian: per pesanan (status pembayaran + Detail pesanan) > total file
  // Pendapatan yang dialokasikan proporsional ke periode > total file apa adanya.
  let fees = recordFees;
  if (!fees && summaryFees.hasDetail) {
    if (Math.abs(periodFees) > 0.5 && Math.abs(summaryFees.total) > 0.5) {
      const ratio = periodFees / summaryFees.total;
      fees = {
        components: summaryFees.components.map((row) => ({
          ...row,
          value: row.value * ratio,
        })),
        excluded: summaryFees.excluded.map((row) => ({
          ...row,
          value: row.value * ratio,
        })),
        total: periodFees,
        excludedTotal: summaryFees.excludedTotal * ratio,
        hasDetail: true,
        sourceCount: summaryFees.sourceCount,
        source: 'scaled',
        factor: ratio,
      };
    } else {
      fees = summaryFees;
    }
  }
  if (!fees) {
    fees = summaryFees;
  }
  const settlements = settlementBreakdown(lines, earnings);
  const hpp = hppTotals(lines, productMap, productCategories);
  const marketingInvoices = Number(marketing?.total) || 0;
  const marketingTotal =
    marketingInvoices > 0 ? marketingInvoices : Number(campaignsSpend) || 0;
  const marketingSource =
    marketingInvoices > 0 ? 'invoice' : campaignsSpend > 0 ? 'campaigns' : 'none';

  // Revenue = Omzet dikurangi total 41 biaya potongan platform (nilai biaya negatif).
  const revenue = fees.hasDetail
    ? sales.reportedSales + fees.total
    : sales.reportedSales - periodFees;
  const grossProfit = revenue - hpp.total;
  const netProfit = grossProfit - marketingTotal;
  const pct = (value, base) => (base ? value / base : null);

  return {
    generatedAt: new Date().toISOString(),
    orders,
    sales,
    fees,
    periodFees,
    omzet: sales.reportedSales,
    feeDifference: fees.hasDetail ? fees.total + periodFees : 0,
    hpp,
    marketing: {
      total: marketingTotal,
      source: marketingSource,
      rows:
        marketingTotal > 0
          ? [
              {
                label: 'IKLAN GMV MAX',
                value: marketingTotal,
                pct: pct(marketingTotal, grossProfit),
              },
              {
                label: 'IKLAN VIDEO',
                value: 0,
                pct: grossProfit ? 0 : null,
              },
              {
                label: 'IKLAN LIVE',
                value: 0,
                pct: grossProfit ? 0 : null,
              },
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
