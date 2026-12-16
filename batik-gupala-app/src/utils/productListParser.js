// Parser & normalizer untuk workbook Product List TikTok Shop (Sheet1, A1:FS*)
// Mengikuti aturan GUPALA BUSINESS HUB & referensi analisis_visual_product_list_gupala.py.

const MONTHS_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

/**
 * Konversi huruf kolom Excel (A, Z, AA, FS, dst.) menjadi indeks 0-based.
 */
export function colLettersToIndex(letters) {
  let value = 0;
  for (const ch of String(letters).toUpperCase()) {
    const code = ch.charCodeAt(0);
    if (code < 65 || code > 90) {
      throw new Error(`Kolom Excel tidak valid: ${letters}`);
    }
    value = value * 26 + (code - 64);
  }
  return value - 1;
}

/**
 * Konversi angka atau string angka format Indonesia/TikTok Shop menjadi number | null.
 * - Nilai kosong / '-' / '—' / '–' dikembalikan sebagai null (bukan 0).
 * - Format Rp dan pemisah ribuan titik/koma ditangani sesuai konteks.
 * - Nilai persentase dikembalikan sebagai rasio (mis. 5.10% -> 0.051, 300.00% -> 3).
 */
export function parseIndonesianNumber(value) {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  if (typeof value === 'boolean') {
    return value ? 1 : 0;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }

  let text = String(value).trim();
  if (!text || text === '-' || text === '—' || text === '–') {
    return null;
  }

  const isPercent = text.includes('%');
  const hasRupiah = text.toLowerCase().includes('rp');
  text = text
    .replace(/rp/gi, '')
    .replace(/%/g, '')
    .replace(/[\s\u00a0]/g, '')
    .replace(/\(/g, '-')
    .replace(/\)/g, '');

  if (text.includes('.') && text.includes(',')) {
    if (text.lastIndexOf(',') > text.lastIndexOf('.')) {
      text = text.replace(/\./g, '').replace(',', '.');
    } else {
      text = text.replace(/,/g, '');
    }
  } else if (text.includes(',')) {
    text = text.replace(/\./g, '').replace(',', '.');
  } else if (text.includes('.')) {
    if (hasRupiah || /^-?\d{1,3}(\.\d{3})+$/.test(text)) {
      text = text.replace(/\./g, '');
    }
  }

  const parsed = Number(text);
  if (!Number.isFinite(parsed)) {
    return null;
  }
  return isPercent ? parsed / 100 : parsed;
}

/**
 * Parse sel A1 ("Tanggal analisis: 01/07/2026~06/12/2026") menjadi metadata periode laporan.
 */
export function parseReportingPeriod(value) {
  const text = String(value ?? '').trim();
  const match = text.match(
    /(\d{2})\/(\d{2})\/(\d{4})\s*[~–-]\s*(\d{2})\/(\d{2})\/(\d{4})/,
  );
  if (!match) {
    return {
      raw: text,
      label: text || 'Periode tidak terdeteksi',
      startDate: null,
      endDate: null,
      reportDays: null,
    };
  }
  const [, d1, m1, y1, d2, m2, y2] = match;
  const startDate = `${y1}-${m1}-${d1}`;
  const endDate = `${y2}-${m2}-${d2}`;
  const startMs = Date.UTC(Number(y1), Number(m1) - 1, Number(d1));
  const endMs = Date.UTC(Number(y2), Number(m2) - 1, Number(d2));
  const reportDays =
    endMs >= startMs ? Math.round((endMs - startMs) / 86400000) + 1 : null;
  const startLabel = `${Number(d1)} ${MONTHS_ID[Number(m1) - 1] || m1} ${y1}`;
  const endLabel = `${Number(d2)} ${MONTHS_ID[Number(m2) - 1] || m2} ${y2}`;
  return {
    raw: text,
    label: `${startLabel} – ${endLabel}`,
    startDate,
    endDate,
    reportDays,
  };
}

// Indeks kolom utama Product List (row 4 sebagai header resmi, A:FS = 175 kolom)
const IDX = {
  name: colLettersToIndex('A'),
  productId: colLettersToIndex('B'),
  gmvRange: colLettersToIndex('C'),
  gmv: colLettersToIndex('D'),
  liveGmv: colLettersToIndex('E'),
  videoGmv: colLettersToIndex('H'),
  creatorGmv: colLettersToIndex('K'),
  productCardGmv: colLettersToIndex('R'),
  orders: colLettersToIndex('S'),
  skuOrders: colLettersToIndex('T'),
  unitsSold: colLettersToIndex('U'),
  estBuyers: colLettersToIndex('V'),
  aov: colLettersToIndex('W'),
  impressions: colLettersToIndex('X'),
  clicks: colLettersToIndex('Y'),
  ctr: colLettersToIndex('Z'),
  atc: colLettersToIndex('AA'),
  atcRate: colLettersToIndex('AB'),
  ctor: colLettersToIndex('AC'),
  uniqueImpressions: colLettersToIndex('AD'),
  uniqueClicks: colLettersToIndex('AE'),
  uniqueCtr: colLettersToIndex('AF'),
  uniqueAtcBuyers: colLettersToIndex('AG'),
  uniqueAtcRate: colLettersToIndex('AH'),
  uniqueCtor: colLettersToIndex('AI'),
  gmvWithTax: colLettersToIndex('AJ'),
  tax: colLettersToIndex('AK'),
  gmvSubsidy: colLettersToIndex('AL'),
  shippingFees: colLettersToIndex('AM'),
  refund: colLettersToIndex('AN'),
  refundUnits: colLettersToIndex('AO'),
  refundBuyers: colLettersToIndex('AP'),
  storeImpressions: colLettersToIndex('AQ'),
  storeClicks: colLettersToIndex('AR'),
  storeUniqueClicks: colLettersToIndex('AS'),
  storeEstBuyers: colLettersToIndex('AT'),
  storeCtr: colLettersToIndex('AU'),
  storeCtor: colLettersToIndex('AV'),
  storeGmv: colLettersToIndex('AW'),
  storeUnitsSold: colLettersToIndex('AX'),
};

export const PRODUCT_LIST_CHANNEL_COLS = [
  {
    key: 'sellerLive',
    name: 'LIVE Penjual',
    gmv: 'E',
    reportedGmv: 'AY',
    directGmv: 'AZ',
    indirectGmv: 'BA',
    orders: 'BB',
    skuOrders: 'BC',
    units: 'BF',
    estBuyers: 'BI',
    aov: 'BJ',
    liveCount: 'BK',
    impressions: 'BL',
    clicks: 'BM',
    ctr: 'BN',
    atc: 'BO',
    atcRate: 'BP',
    ctor: 'BQ',
    uniqueImpressions: 'BR',
    uniqueClicks: 'BS',
    uniqueCtr: 'BT',
    uniqueAtc: 'BU',
    uniqueAtcRate: 'BV',
    uniqueCtor: 'BW',
  },
  {
    key: 'sellerVideo',
    name: 'Video Penjual',
    gmv: 'H',
    reportedGmv: 'BX',
    directGmv: 'BY',
    indirectGmv: 'BZ',
    orders: 'CA',
    skuOrders: 'CB',
    units: 'CE',
    estBuyers: 'CH',
    aov: 'CI',
    videoCount: 'CJ',
    impressions: 'CK',
    clicks: 'CL',
    ctr: 'CM',
    atc: 'CN',
    atcRate: 'CO',
    ctor: 'CP',
    uniqueImpressions: 'CQ',
    uniqueClicks: 'CR',
    uniqueCtr: 'CS',
    uniqueAtc: 'CT',
    uniqueAtcRate: 'CU',
    uniqueCtor: 'CV',
  },
  {
    key: 'creatorAffiliate',
    name: 'Kreator / Afiliasi',
    gmv: 'K',
    reportedGmv: 'CW',
    liveGmv: 'CX',
    videoGmv: 'DA',
    orders: 'DD',
    skuOrders: 'DE',
    units: 'DF',
    estBuyers: 'DG',
    aov: 'DH',
    dailyCreators: 'DI',
    newLive: 'DJ',
    newVideo: 'DK',
    impressions: 'DL',
    clicks: 'DM',
    ctr: 'DN',
    atc: 'DO',
    atcRate: 'DP',
    ctor: 'DQ',
    uniqueImpressions: 'DR',
    uniqueClicks: 'DS',
    uniqueCtr: 'DT',
    uniqueAtc: 'DU',
    uniqueAtcRate: 'DV',
    uniqueCtor: 'DW',
  },
  {
    key: 'productCards',
    name: 'Kartu Produk',
    gmv: 'R',
    reportedGmv: 'EV',
    directGmv: 'EW',
    indirectGmv: 'EX',
    orders: 'EY',
    skuOrders: 'FA',
    units: 'FC',
    estBuyers: 'FF',
    aov: 'FG',
    impressions: 'FH',
    clicks: 'FI',
    ctr: 'FJ',
    atc: 'FK',
    atcRate: 'FL',
    ctor: 'FM',
    uniqueImpressions: 'FN',
    uniqueClicks: 'FO',
    uniqueCtr: 'FP',
    uniqueAtc: 'FQ',
    uniqueAtcRate: 'FR',
    uniqueCtor: 'FS',
  },
];

const PERCENTAGE_COLS = [
  'Z',
  'AB',
  'AC',
  'AF',
  'AH',
  'AI',
  'AU',
  'AV',
  'BN',
  'BP',
  'BQ',
  'BT',
  'BV',
  'BW',
  'CM',
  'CO',
  'CP',
  'CS',
  'CU',
  'CV',
  'DN',
  'DP',
  'DQ',
  'DT',
  'DV',
  'DW',
  'FJ',
  'FL',
  'FM',
  'FP',
  'FR',
  'FS',
].map(colLettersToIndex);

/**
 * Cari indeks baris header resmi Product List ("Nama", "ID Produk", ..., "GMV").
 * Menggunakan pencarian dinamis agar tahan terhadap blankrows: false maupun variasi baris kosong.
 */
function findProductListHeaderIndex(rows) {
  if (!Array.isArray(rows)) {
    return -1;
  }
  const limit = Math.min(rows.length, 10);
  for (let i = 0; i < limit; i += 1) {
    const r = rows[i];
    if (
      Array.isArray(r) &&
      String(r[0] ?? '').trim() === 'Nama' &&
      String(r[1] ?? '').trim() === 'ID Produk' &&
      String(r[3] ?? '').trim() === 'GMV'
    ) {
      return i;
    }
  }
  return -1;
}

/**
 * Deteksi apakah matriks sel (sheet_to_json header:1) adalah workbook Product List.
 */
export function isProductListMatrix(rows) {
  return findProductListHeaderIndex(rows) >= 0;
}

/**
 * Parse matriks sel Sheet1 Product List menjadi satu objek report agregat.
 */
export function parseProductListRows(
  rows,
  fileName = 'product_list.xlsx',
  sheetName = 'Sheet1',
) {
  const headerIdx = findProductListHeaderIndex(rows);
  if (headerIdx < 0) {
    return {
      fatal:
        'Struktur header tidak sesuai format Product List TikTok Shop (Nama, ID Produk, GMV).',
      products: [],
      rejected: [],
    };
  }

  const headerRow = rows[headerIdx] || [];
  let periodRaw = '';
  for (let i = 0; i < headerIdx; i += 1) {
    const cellA = String(rows[i]?.[0] ?? '').trim();
    if (cellA) {
      periodRaw = cellA;
      break;
    }
  }
  const periodMeta = parseReportingPeriod(periodRaw);
  const columnCount = headerRow.length;
  const schemaWarning =
    columnCount !== 175
      ? `Jumlah kolom terdeteksi ${columnCount} (referensi baku 175 kolom A:FS).`
      : null;

  const products = [];
  const rejected = [];
  let pctOver100Count = 0;

  for (let i = headerIdx + 1; i < rows.length; i += 1) {
    const row = rows[i] || [];
    const excelRow = i + 1;
    const rawName = row[IDX.name];
    const rawId = row[IDX.productId];
    if (
      (rawName === null || rawName === undefined || rawName === '') &&
      (rawId === null || rawId === undefined || rawId === '')
    ) {
      continue;
    }

    const name = rawName !== null && rawName !== undefined ? String(rawName).trim() : '';
    const productId = rawId !== null && rawId !== undefined ? String(rawId).trim() : '';

    if (!productId && !name) {
      rejected.push({ row: excelRow, reason: 'Nama dan ID Produk kosong' });
      continue;
    }

    for (const pIdx of PERCENTAGE_COLS) {
      const pctVal = parseIndonesianNumber(row[pIdx]);
      if (pctVal !== null && pctVal > 1) {
        pctOver100Count += 1;
      }
    }

    const channelMetrics = {};
    for (const ch of PRODUCT_LIST_CHANNEL_COLS) {
      const chObj = {};
      for (const [field, colLetter] of Object.entries(ch)) {
        if (field === 'key' || field === 'name') {
          continue;
        }
        chObj[field] = parseIndonesianNumber(row[colLettersToIndex(colLetter)]);
      }
      channelMetrics[ch.key] = chObj;
    }

    products.push({
      excelRow,
      name: name || '(Tanpa nama)',
      productId,
      classification: row[IDX.gmvRange] ? String(row[IDX.gmvRange]).trim() : '',
      gmv: parseIndonesianNumber(row[IDX.gmv]),
      liveGmv: parseIndonesianNumber(row[IDX.liveGmv]),
      videoGmv: parseIndonesianNumber(row[IDX.videoGmv]),
      creatorGmv: parseIndonesianNumber(row[IDX.creatorGmv]),
      productCardGmv: parseIndonesianNumber(row[IDX.productCardGmv]),
      orders: parseIndonesianNumber(row[IDX.orders]),
      skuOrders: parseIndonesianNumber(row[IDX.skuOrders]),
      unitsSold: parseIndonesianNumber(row[IDX.unitsSold]),
      estBuyers: parseIndonesianNumber(row[IDX.estBuyers]),
      aov: parseIndonesianNumber(row[IDX.aov]),
      impressions: parseIndonesianNumber(row[IDX.impressions]),
      clicks: parseIndonesianNumber(row[IDX.clicks]),
      ctr: parseIndonesianNumber(row[IDX.ctr]),
      atc: parseIndonesianNumber(row[IDX.atc]),
      atcRate: parseIndonesianNumber(row[IDX.atcRate]),
      ctor: parseIndonesianNumber(row[IDX.ctor]),
      uniqueImpressions: parseIndonesianNumber(row[IDX.uniqueImpressions]),
      uniqueClicks: parseIndonesianNumber(row[IDX.uniqueClicks]),
      uniqueCtr: parseIndonesianNumber(row[IDX.uniqueCtr]),
      uniqueAtcBuyers: parseIndonesianNumber(row[IDX.uniqueAtcBuyers]),
      uniqueAtcRate: parseIndonesianNumber(row[IDX.uniqueAtcRate]),
      uniqueCtor: parseIndonesianNumber(row[IDX.uniqueCtor]),
      gmvWithTax: parseIndonesianNumber(row[IDX.gmvWithTax]),
      tax: parseIndonesianNumber(row[IDX.tax]),
      gmvSubsidy: parseIndonesianNumber(row[IDX.gmvSubsidy]),
      shippingFees: parseIndonesianNumber(row[IDX.shippingFees]),
      refund: parseIndonesianNumber(row[IDX.refund]),
      refundUnits: parseIndonesianNumber(row[IDX.refundUnits]),
      refundBuyers: parseIndonesianNumber(row[IDX.refundBuyers]),
      storeTab: {
        impressions: parseIndonesianNumber(row[IDX.storeImpressions]),
        clicks: parseIndonesianNumber(row[IDX.storeClicks]),
        uniqueClicks: parseIndonesianNumber(row[IDX.storeUniqueClicks]),
        estBuyers: parseIndonesianNumber(row[IDX.storeEstBuyers]),
        ctr: parseIndonesianNumber(row[IDX.storeCtr]),
        ctor: parseIndonesianNumber(row[IDX.storeCtor]),
        gmv: parseIndonesianNumber(row[IDX.storeGmv]),
        unitsSold: parseIndonesianNumber(row[IDX.storeUnitsSold]),
      },
      channelMetrics,
    });
  }

  if (products.length === 0) {
    return {
      fatal: 'Tidak ada baris produk yang ditemukan mulai row 5 pada Product List.',
      products: [],
      rejected,
    };
  }

  return {
    reportId: `pl-${periodMeta.startDate || 'unknown'}-${periodMeta.endDate || 'unknown'}`,
    sourceFileName: fileName,
    sheetName,
    reportingPeriod: periodMeta.label,
    reportStartDate: periodMeta.startDate,
    reportEndDate: periodMeta.endDate,
    reportDays: periodMeta.reportDays,
    rowCount: products.length,
    columnCount,
    schemaWarning,
    pctOver100Count,
    products,
    rejected,
  };
}
