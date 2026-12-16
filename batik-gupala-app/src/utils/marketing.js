import { diffDays } from './format.js';
import {
  filterByRange,
  hppTotals,
  isValid,
  lineRevenue,
  lineUnits,
  summarize,
} from './metrics.js';
import { parseIndonesianNumber, PRODUCT_LIST_CHANNEL_COLS } from './productListParser.js';

/**
 * Pure frontend view-model selectors for Marketing Analytics.
 * Reads Product List aggregates (from store.productListReports / store.productList)
 * and Semua Pesanan transaction lines without mutating DataContext or business formulas.
 */

const CHANNEL_COLORS = {
  sellerLive: '#E09F1F',
  sellerVideo: '#8B5B0A',
  creatorAffiliate: '#885134',
  productCards: '#B9B3A6',
};

const toNumOrZero = (v) => parseIndonesianNumber(v) ?? 0;
const safeRatio = (num, den) => (den > 0 ? num / den : null);

function normalizeProductRow(p) {
  const gmv = parseIndonesianNumber(p.gmv);
  const liveGmv = parseIndonesianNumber(p.liveGmv);
  const videoGmv = parseIndonesianNumber(p.videoGmv);
  const creatorGmv = parseIndonesianNumber(p.creatorGmv);
  const productCardGmv = parseIndonesianNumber(p.productCardGmv);
  const orders = parseIndonesianNumber(p.orders);
  const skuOrders = parseIndonesianNumber(p.skuOrders);
  const unitsSold = parseIndonesianNumber(p.unitsSold);
  const estBuyers = parseIndonesianNumber(p.estBuyers);
  const aov = parseIndonesianNumber(p.aov);
  const refund = parseIndonesianNumber(p.refund);

  return {
    ...p,
    productId:
      p.productId !== null && p.productId !== undefined ? String(p.productId) : '',
    gmv,
    liveGmv,
    videoGmv,
    creatorGmv,
    productCardGmv,
    orders,
    skuOrders,
    unitsSold,
    estBuyers,
    aov,
    impressions: parseIndonesianNumber(p.impressions),
    clicks: parseIndonesianNumber(p.clicks),
    ctr: parseIndonesianNumber(p.ctr),
    atc: parseIndonesianNumber(p.atc),
    atcRate: parseIndonesianNumber(p.atcRate),
    ctor: parseIndonesianNumber(p.ctor),
    uniqueImpressions: parseIndonesianNumber(p.uniqueImpressions),
    uniqueClicks: parseIndonesianNumber(p.uniqueClicks),
    uniqueCtr: parseIndonesianNumber(p.uniqueCtr),
    uniqueAtcBuyers: parseIndonesianNumber(p.uniqueAtcBuyers),
    uniqueAtcRate: parseIndonesianNumber(p.uniqueAtcRate),
    uniqueCtor: parseIndonesianNumber(p.uniqueCtor),
    gmvWithTax: parseIndonesianNumber(p.gmvWithTax),
    tax: parseIndonesianNumber(p.tax),
    gmvSubsidy: parseIndonesianNumber(p.gmvSubsidy),
    shippingFees: parseIndonesianNumber(p.shippingFees),
    refund,
    refundUnits: parseIndonesianNumber(p.refundUnits),
    refundBuyers: parseIndonesianNumber(p.refundBuyers),
  };
}

function buildChannelsSummary(products) {
  const result = {};
  for (const chDef of PRODUCT_LIST_CHANNEL_COLS) {
    const key = chDef.key;
    const sumField = (field) =>
      products.reduce((sum, p) => sum + toNumOrZero(p.channelMetrics?.[key]?.[field]), 0);

    const gmvFallbackField =
      key === 'sellerLive'
        ? 'liveGmv'
        : key === 'sellerVideo'
          ? 'videoGmv'
          : key === 'creatorAffiliate'
            ? 'creatorGmv'
            : 'productCardGmv';

    const gmvFromChannel = sumField('gmv');
    const gmvFromMain = products.reduce((sum, p) => sum + (p[gmvFallbackField] ?? 0), 0);
    const impressions = sumField('impressions');
    const clicks = sumField('clicks');
    const atc = sumField('atc');
    const skuOrders = sumField('skuOrders');
    const uniqueImpressions = sumField('uniqueImpressions');
    const uniqueClicks = sumField('uniqueClicks');
    const uniqueAtcBuyers = sumField('uniqueAtc');

    result[key] = {
      key,
      name: chDef.name,
      color: CHANNEL_COLORS[key],
      gmv: gmvFromMain || gmvFromChannel,
      reportedGmv: sumField('reportedGmv'),
      directGmv: sumField('directGmv'),
      indirectGmv: sumField('indirectGmv'),
      attributedOrders: sumField('orders'),
      skuOrders,
      unitsSold: sumField('units'),
      impressions,
      clicks,
      ctr: safeRatio(clicks, impressions),
      atc,
      atcRate: safeRatio(atc, clicks),
      ctor: safeRatio(skuOrders, clicks),
      uniqueImpressions,
      uniqueClicks,
      uniqueCtr: safeRatio(uniqueClicks, uniqueImpressions),
      uniqueAtcBuyers,
      uniqueAtcRate: safeRatio(uniqueAtcBuyers, uniqueClicks),
      liveCount: sumField('liveCount'),
      videoCount: sumField('videoCount'),
      dailyCreators: sumField('dailyCreators'),
      newLive: sumField('newLive'),
      newVideo: sumField('newVideo'),
      liveGmv: sumField('liveGmv'),
      videoGmv: sumField('videoGmv'),
    };
  }
  return result;
}

function buildStoreTabSummary(products) {
  const sumSt = (field) =>
    products.reduce((sum, p) => sum + toNumOrZero(p.storeTab?.[field]), 0);
  const impressions = sumSt('impressions');
  const clicks = sumSt('clicks');
  const uniqueClicks = sumSt('uniqueClicks');
  const gmv = sumSt('gmv');
  const unitsSold = sumSt('unitsSold');
  const estBuyers = sumSt('estBuyers');

  if (impressions === 0 && clicks === 0 && gmv === 0 && unitsSold === 0) {
    return null;
  }
  return {
    impressions,
    clicks,
    uniqueClicks,
    estBuyers,
    gmv,
    unitsSold,
    ctr: safeRatio(clicks, impressions),
  };
}

function buildFunnelSummary(products) {
  const sumMain = (field) => products.reduce((sum, p) => sum + (p[field] ?? 0), 0);

  const impressions = sumMain('impressions');
  const clicks = sumMain('clicks');
  const atc = sumMain('atc');
  const skuOrders = sumMain('skuOrders');
  const uniqueImpressions = sumMain('uniqueImpressions');
  const uniqueClicks = sumMain('uniqueClicks');
  const uniqueAtcBuyers = sumMain('uniqueAtcBuyers');

  return {
    impressions,
    clicks,
    atc,
    skuOrders,
    ctr: safeRatio(clicks, impressions),
    atcRate: safeRatio(atc, clicks),
    ctor: safeRatio(skuOrders, clicks),
    uniqueImpressions,
    uniqueClicks,
    uniqueAtcBuyers,
    uniqueCtr: safeRatio(uniqueClicks, uniqueImpressions),
    uniqueAtcRate: safeRatio(uniqueAtcBuyers, uniqueClicks),
  };
}

function buildQualityChecks(products, pctOver100FromImport = 0) {
  const idCounts = new Map();
  let blankIds = 0;
  let blankNames = 0;
  let gmvReconciliationErrors = 0;
  let gmvPositiveZeroLabel = 0;
  let pctOver100 = pctOver100FromImport;

  const pctFields = [
    'ctr',
    'atcRate',
    'ctor',
    'uniqueCtr',
    'uniqueAtcRate',
    'uniqueCtor',
  ];

  for (const p of products) {
    if (!p.productId) {
      blankIds += 1;
    } else {
      idCounts.set(p.productId, (idCounts.get(p.productId) || 0) + 1);
    }
    if (!p.name || p.name === '(Tanpa nama)') {
      blankNames += 1;
    }
    const components =
      (p.liveGmv ?? 0) +
      (p.videoGmv ?? 0) +
      (p.creatorGmv ?? 0) +
      (p.productCardGmv ?? 0);
    const total = p.gmv ?? 0;
    if (Math.abs(total - components) > 1) {
      gmvReconciliationErrors += 1;
    }
    const label = String(p.classification || '').toLowerCase();
    if (
      total > 0 &&
      (label.includes('= 0') || label.includes('=0') || label.includes('0 produk'))
    ) {
      gmvPositiveZeroLabel += 1;
    }
    if (!pctOver100FromImport) {
      for (const f of pctFields) {
        if (p[f] !== null && p[f] !== undefined && p[f] > 1) {
          pctOver100 += 1;
        }
      }
    }
  }

  let duplicateIds = 0;
  for (const count of idCounts.values()) {
    if (count > 1) {
      duplicateIds += count - 1;
    }
  }

  return [
    {
      id: 'row-count',
      check: 'Jumlah baris produk',
      result: products.length,
      status: 'INFO',
      note: 'Jumlah record produk yang dibaca mulai row 5.',
    },
    {
      id: 'blank-ids',
      check: 'Product ID kosong',
      result: blankIds,
      status: blankIds > 0 ? 'PERIKSA' : 'OK',
      note: 'Product ID diperlukan untuk identifikasi produk.',
    },
    {
      id: 'blank-names',
      check: 'Nama produk kosong',
      result: blankNames,
      status: blankNames > 0 ? 'PERIKSA' : 'OK',
      note: 'Nama produk kosong perlu diperiksa pada sumber.',
    },
    {
      id: 'dup-ids',
      check: 'Duplikasi Product ID',
      result: duplicateIds,
      status: duplicateIds > 0 ? 'PERIKSA' : 'OK',
      note: 'Jumlah kemunculan Product ID berlebih; bukan otomatis duplikasi transaksi.',
    },
    {
      id: 'gmv-reconcile',
      check: 'Baris D != E + H + K + R (selisih > Rp1)',
      result: gmvReconciliationErrors,
      status: gmvReconciliationErrors > 0 ? 'PERIKSA' : 'OK',
      note: 'Rekonsiliasi GMV total dengan empat komponen GMV utama per produk.',
    },
    {
      id: 'gmv-zero-label',
      check: 'GMV > 0 dengan label Rentang GMV menyatakan 0',
      result: gmvPositiveZeroLabel,
      status: 'INFO',
      note: 'Edge case label klasifikasi sumber; jangan mengubah GMV kolom D.',
    },
    {
      id: 'pct-over-100',
      check: 'Nilai persentase sumber > 100%',
      result: pctOver100,
      status: 'INFO',
      note: 'Tidak otomatis salah; pertahankan nilai sumber dan periksa definisi/denominatornya.',
    },
  ];
}

export function getProductListReports(store) {
  const reports = Array.isArray(store?.productListReports)
    ? store.productListReports
    : [];
  if (reports.length > 0) {
    return reports;
  }
  if (
    store?.productList &&
    Array.isArray(store.productList.products) &&
    store.productList.products.length > 0
  ) {
    return [
      {
        reportId: store.productList.reportId || 'pl-default',
        reportingPeriod: store.productList.reportingPeriod || 'Periode Laporan',
        reportStartDate: store.productList.reportStartDate || null,
        reportEndDate: store.productList.reportEndDate || null,
        reportDays: store.productList.reportDays || null,
        sourceFileName: store.productList.sourceFileName || 'Product List',
        ...store.productList,
      },
    ];
  }
  return [];
}

export function getProductListData(
  store,
  selectedReportId = null,
  selectedProductId = 'ALL',
) {
  const reports = getProductListReports(store);
  if (reports.length === 0) {
    return null;
  }
  const pl =
    (selectedReportId && reports.find((r) => r.reportId === selectedReportId)) ||
    reports[0];

  const allProducts = (pl.products || []).map(normalizeProductRow);
  const isFiltered =
    Boolean(selectedProductId) &&
    selectedProductId !== 'ALL' &&
    allProducts.some((p) => p.productId === selectedProductId);
  const products = isFiltered
    ? allProducts.filter((p) => p.productId === selectedProductId)
    : allProducts;
  const selectedProduct = isFiltered ? products[0] || null : null;
  const uniqueProductIds = new Set(products.map((p) => p.productId).filter(Boolean));
  const summary = {
    uniqueProducts: uniqueProductIds.size || products.length,
    totalGmv: products.reduce((s, p) => s + (p.gmv ?? 0), 0),
    totalUnits: products.reduce((s, p) => s + (p.unitsSold ?? 0), 0),
    totalSkuOrders: products.reduce((s, p) => s + (p.skuOrders ?? 0), 0),
    totalProductOrders: products.reduce((s, p) => s + (p.orders ?? 0), 0),
    totalRefund: products.reduce((s, p) => s + (p.refund ?? 0), 0),
    totalRefundUnits: products.reduce((s, p) => s + (p.refundUnits ?? 0), 0),
    totalRefundBuyers: products.reduce((s, p) => s + (p.refundBuyers ?? 0), 0),
    reportDays: pl.reportDays ?? null,
  };

  const hasChannelMetrics = products.some((p) => p.channelMetrics);
  const channels = hasChannelMetrics
    ? buildChannelsSummary(products)
    : pl.channels || buildChannelsSummary(products);
  const storeTab = products.some((p) => p.storeTab)
    ? buildStoreTabSummary(products)
    : pl.storeTab || null;
  const funnel = buildFunnelSummary(products);
  const qualityChecks = buildQualityChecks(products, pl.pctOver100Count || 0);

  return {
    reportId: pl.reportId || 'pl-default',
    sourceFileName: pl.sourceFileName || '',
    reportingPeriod: pl.reportingPeriod || '',
    reportStartDate: pl.reportStartDate || null,
    reportEndDate: pl.reportEndDate || null,
    reportDays: pl.reportDays ?? null,
    schemaWarning: pl.schemaWarning || null,
    allProducts,
    selectedProduct,
    products,
    summary,
    channels,
    storeTab,
    funnel,
    qualityChecks,
    creators: Array.isArray(pl.creators) ? pl.creators : [],
  };
}

/**
 * Builds transaction-level Order Channel attribution from Semua Pesanan (`lines`).
 * Ensures unique Order IDs are never double-counted in total marketplace orders,
 * and explicitly tracks multi-channel Order IDs (overlap).
 */
export function buildOrderAttribution(lines = []) {
  const validLines = lines.filter(isValid);
  const uniqueOrders = new Set();
  const orderChannelsMap = new Map();
  const channelStats = new Map();
  const creatorStats = new Map();

  validLines.forEach((line) => {
    const channel = line.channel || 'Lainnya';
    uniqueOrders.add(line.orderId);

    if (!orderChannelsMap.has(line.orderId)) {
      orderChannelsMap.set(line.orderId, new Set());
    }
    orderChannelsMap.get(line.orderId).add(channel);

    if (!channelStats.has(channel)) {
      channelStats.set(channel, {
        name: channel,
        orderIds: new Set(),
        units: 0,
        revenue: 0,
        skuLines: 0,
      });
    }
    const ch = channelStats.get(channel);
    ch.orderIds.add(line.orderId);
    ch.units += lineUnits(line);
    ch.revenue += lineRevenue(line);
    ch.skuLines += 1;

    const handle = line.creatorHandle ? String(line.creatorHandle).trim() : '';
    if (handle) {
      if (!creatorStats.has(handle)) {
        creatorStats.set(handle, {
          handle,
          orderIds: new Set(),
          skuOrders: 0,
          units: 0,
        });
      }
      const cr = creatorStats.get(handle);
      cr.orderIds.add(line.orderId);
      cr.skuOrders += 1;
      cr.units += lineUnits(line);
    }
  });

  let multiChannelOrders = 0;
  const overlapPairs = new Map();
  orderChannelsMap.forEach((chSet) => {
    if (chSet.size > 1) {
      multiChannelOrders += 1;
      const pairKey = [...chSet].sort().join(' + ');
      overlapPairs.set(pairKey, (overlapPairs.get(pairKey) || 0) + 1);
    }
  });

  const byChannel = [...channelStats.values()]
    .map((item) => ({
      name: item.name,
      orders: item.orderIds.size,
      units: item.units,
      revenue: item.revenue,
      skuLines: item.skuLines,
    }))
    .sort((a, b) => b.orders - a.orders);

  const byCreator = [...creatorStats.values()]
    .map((item) => ({
      handle: item.handle,
      orders: item.orderIds.size,
      skuOrders: item.skuOrders,
      units: item.units,
    }))
    .sort((a, b) => b.orders - a.orders);

  const overlaps = [...overlapPairs.entries()]
    .map(([pair, orders]) => ({ pair, orders }))
    .sort((a, b) => b.orders - a.orders);

  return {
    totalUniqueOrders: uniqueOrders.size,
    multiChannelOrders,
    overlaps,
    byChannel,
    byCreator,
    hasCreatorHandles: byCreator.length > 0,
  };
}

/**
 * Checks whether valid, non-simulated advertising spend & attributed revenue exist.
 * Never treats missing spend as 0 or substitutes total business GMV.
 */
export function getAdvertisingAvailability(store) {
  const ads = store?.advertising;
  if (
    ads &&
    typeof ads.spend === 'number' &&
    typeof ads.attributedRevenue === 'number' &&
    ads.spend > 0
  ) {
    return {
      available: true,
      spend: ads.spend,
      attributedRevenue: ads.attributedRevenue,
      roas: ads.attributedRevenue / ads.spend,
      reportingPeriod: ads.reportingPeriod || '',
    };
  }
  return {
    available: false,
    spend: null,
    attributedRevenue: null,
    roas: null,
  };
}

const amountOf = (invoice) =>
  Number(invoice.amountWithTax ?? invoice.amountNoTax ?? 0) || 0;

/**
 * Rentang biaya iklan (tanggal issue invoice) dan rentang laporan Product List.
 * ROAS dan metrik iklan hanya boleh dihitung pada periode yang sama persis,
 * sehingga fungsi ini menghitung irisan (periode cocok) dan selisihnya.
 */
export function getAdvertisingCoverage(store, reportId = null) {
  const reports = getProductListReports(store);
  const report =
    (reportId && reports.find((r) => r.reportId === reportId)) || reports[0] || null;
  const invoices = Array.isArray(store?.marketingInvoices) ? store.marketingInvoices : [];
  const dates = invoices
    .map((invoice) => invoice.date)
    .filter(Boolean)
    .sort();
  const invoiceFrom = dates[0] || null;
  const invoiceTo = dates[dates.length - 1] || null;
  const invoiceTotal = invoices.reduce((sum, invoice) => sum + amountOf(invoice), 0);

  const productFrom = report?.reportStartDate || null;
  const productTo = report?.reportEndDate || null;

  const alignedFrom =
    invoiceFrom && productFrom
      ? invoiceFrom > productFrom
        ? invoiceFrom
        : productFrom
      : null;
  const alignedTo =
    invoiceTo && productTo ? (invoiceTo < productTo ? invoiceTo : productTo) : null;
  const hasOverlap = Boolean(alignedFrom && alignedTo && alignedFrom <= alignedTo);
  const exact = Boolean(
    invoiceFrom && productFrom && invoiceFrom === productFrom && invoiceTo === productTo,
  );
  const invoiceDaysOutside = dates.filter(
    (day) => !(productFrom && productTo && day >= productFrom && day <= productTo),
  ).length;

  const status =
    !productFrom && !invoiceFrom
      ? 'empty'
      : !productFrom
        ? 'noProductList'
        : !invoiceFrom
          ? 'noInvoice'
          : exact
            ? 'exact'
            : hasOverlap
              ? 'partial'
              : 'none';

  return {
    report,
    reportId: report?.reportId || null,
    reportLabel: report?.reportingPeriod || '',
    invoiceFrom,
    invoiceTo,
    invoiceCount: invoices.length,
    invoiceDays: invoiceFrom ? diffDays(invoiceFrom, invoiceTo) + 1 : 0,
    invoiceTotal,
    productFrom,
    productTo,
    productDays:
      report?.reportDays ||
      (productFrom && productTo ? diffDays(productFrom, productTo) + 1 : 0),
    alignedFrom,
    alignedTo,
    alignedDays: hasOverlap ? diffDays(alignedFrom, alignedTo) + 1 : 0,
    hasOverlap,
    exact,
    invoiceDaysOutside,
    status,
  };
}

/**
 * Metrik iklan memakai periode irisan invoice dan Product List (harus sama persis).
 * Revenue, omzet, order, dan unit diambil dari pesanan pada periode yang sama
 * sehingga ROAS/MER/ACoS/CPA dapat dibandingkan apel ke apel.
 */
export function getAdvertisingMetrics(store, reportId = null) {
  const coverage = getAdvertisingCoverage(store, reportId);
  const from = coverage.alignedFrom;
  const to = coverage.alignedTo;
  if (!from || !to || from > to) {
    return {
      available: false,
      coverage,
      from: null,
      to: null,
      spend: 0,
      invoiceCount: 0,
      revenue: 0,
      omzet: 0,
      orders: 0,
      units: 0,
      grossProfit: 0,
      roas: null,
      mer: null,
      acos: null,
      cpa: null,
      costPerProduct: null,
      revenuePerProduct: null,
      netProfit: null,
      netProfitPerProduct: null,
      bepRoas: null,
      margin: null,
    };
  }

  const invoiceRows = filterByRange(store.marketingInvoices || [], from, to, 'date');
  const spend = invoiceRows.reduce((sum, invoice) => sum + amountOf(invoice), 0);
  const lines = filterByRange(store.orders || [], from, to, 'date');
  const summary = summarize(lines);
  const hpp = hppTotals(lines, store?.productMap || {}, store?.productCategories);
  const grossProfit = summary.revenue - hpp.total;
  const netProfit = grossProfit - spend;
  const margin = summary.revenue ? grossProfit / summary.revenue : null;
  const safeRatio = (num, den) => (den > 0 ? num / den : null);

  return {
    available: spend > 0,
    coverage,
    from,
    to,
    days: coverage.alignedDays,
    spend,
    invoiceCount: invoiceRows.length,
    invoices: invoiceRows,
    revenue: summary.revenue,
    omzet: summary.omzet,
    fees: summary.fees,
    orders: summary.orders,
    units: summary.units,
    hpp: hpp.total,
    hppMissing: hpp.missing,
    grossProfit,
    netProfit,
    margin,
    roas: safeRatio(summary.revenue, spend),
    mer: safeRatio(summary.omzet, spend),
    acos: safeRatio(spend, summary.revenue),
    cpa: safeRatio(spend, summary.orders),
    costPerProduct: safeRatio(spend, summary.units),
    revenuePerProduct: safeRatio(summary.revenue, summary.units),
    netProfitPerProduct: safeRatio(netProfit, summary.units),
    bepRoas: margin && margin > 0 ? 1 / margin : null,
  };
}
