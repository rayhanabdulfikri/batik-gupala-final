// Importer file ekspor TikTok Shop (.xlsx / .csv). Seluruh proses berjalan di browser.
// Data pribadi pembeli (nama, telepon, alamat) sengaja TIDAK dibaca/disimpan.
import * as XLSX from 'xlsx';
import {
  normalizeSellerSku,
  normalizeSize,
  parseSellerSku,
  productKey,
  productName,
} from './normalizers.js';
import { isProductListMatrix, parseProductListRows } from './productListParser.js';
import { resolveProduct } from './skuProductMap.js';
import { FEE_COMPONENT_ALIASES, PLATFORM_FEE_COMPONENTS } from './constants.js';

const toNum = (v) => {
  const n = Number(String(v ?? '').replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
};

// Kolom biaya platform dari file onhold/status pembayaran (aturan PIC: 41 komponen).
export const PLATFORM_FEE_COLUMNS = [
  'Biaya komisi platform',
  'Estimasi komisi platform',
  'Biaya layanan pre-order',
  'Biaya layanan Mall',
  'Biaya Pembayaran',
  'Estimasi biaya pembayaran',
  'Credit card installment - Handling fee',
  'Ongkir',
  'Perkiraan ongkir',
  'Biaya produk sesuai jarak dari Program Horison+',
  'Biaya pengiriman sesuai jarak dari Program Horison+',
  'Ongkir yang ditalangi penyedia jasa logistik',
  'Ongkir penggantian (ditanggung pembeli)',
  'Ongkir penukaran (ditanggung pembeli)',
  'Ongkir yang ditanggung platform',
  'Ongkir yang ditanggung pembeli',
  'Pengembalian ongkir yang dibayar pembeli',
  'Ongkir pengembalian barang (yang ditanggung pembeli)',
  'Subsidi ongkir',
  'Biaya layanan logistik',
  'Penggantian biaya asuransi',
  'Estimasi komisi afiliasi',
  'Komisi mitra afiliasi',
  'Komisi Iklan Toko afiliasi',
  'Deposit komisi afiliasi',
  'Pengembalian dana komisi afiliasi',
  'Komisi iklan toko Mitra Afiliasi',
  'Biaya layanan Program Bebas Ongkir',
  'Komisi dinamis',
  'Biaya layanan Program Growth Xtra',
  'Biaya layanan Khusus LIVE',
  'Biaya layanan Growth Xtra Program Super',
  'Biaya pemrosesan pesanan',
  'Biaya layanan Program EAMS',
  'Biaya layanan Brands Crazy Deal/Flash Sale',
  'Biaya Dilayani Tokopedia',
  'Biaya penanganan Dilayani Tokopedia',
  'Biaya program PayLater',
  'Biaya sumber daya campaign',
  'Biaya layanan penginstalan',
  'PPh Pasal 22 dipungut',
  'Biaya layanan khusus platform',
  'Biaya iklan GMV Max',
  'Voucher GMV Max',
  'Program layanan terkelola (Pajak penjualan)',
  'Program layanan terkelola (Biaya per pesanan)',
];

// Jumlahkan 41 komponen biaya platform resmi pada satu baris (alias dipetakan).
// Fallback ke Total Biaya bila komponen tidak tersedia/bernilai nol. Kolom di luar
// 41 komponen (mis. "Perkiraan ongkir") tidak ikut dihitung agar tidak dobel.
export function platformFeeTotal(row) {
  const values = Object.values(extractFeeComponents(row));
  const sum = values.reduce((total, value) => total + value, 0);
  const totalBiaya = toNum(row['Total Biaya']);
  if (!values.length || (sum === 0 && totalBiaya !== 0)) {
    return totalBiaya;
  }
  return sum;
}

// Periode pada sheet Laporan, mis. "2026/10/01-2026/11/20" -> { from, to }.
export function parseReportPeriod(v) {
  const tokens = String(v ?? '').match(/\d{1,4}[/-]\d{1,2}[/-]\d{1,4}/g);
  if (!tokens || tokens.length < 2) {
    return null;
  }
  const normalize = (token) => {
    const [a, b, c] = token.split(/[/-]/);
    const pad = (n) => String(n).padStart(2, '0');
    return a.length === 4
      ? `${a}-${pad(b)}-${pad(c)}`
      : `${c}-${pad(b)}-${pad(a)}`;
  };
  return { from: normalize(tokens[0]), to: normalize(tokens[1]) };
}

// "01/10/2026 07:05:49" -> "2026-10-01"
export function parseOrderDate(v) {
  if (!v) {
    return null;
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (m) {
    return `${m[3]}-${m[2]}-${m[1]}`;
  }
  m = s.match(/^(\d{4})[/-](\d{2})[/-](\d{2})/);
  if (m) {
    return `${m[1]}-${m[2]}-${m[3]}`;
  }
  return null;
}

// Timestamp lengkap (tanggal + jam) untuk kolom seperti "Cancelled Time".
export function parseOrderDateTime(v) {
  if (!v) {
    return null;
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) {
    return `${m[3]}-${m[2]}-${m[1]} ${m[4] || '00'}:${m[5] || '00'}:${m[6] || '00'}`;
  }
  m = s.match(/^(\d{4})[/-](\d{2})[/-](\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) {
    return `${m[1]}-${m[2]}-${m[3]} ${m[4] || '00'}:${m[5] || '00'}:${m[6] || '00'}`;
  }
  return null;
}

const sheetRows = (ws) =>
  XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: null, blankrows: false });

function rowsToObjects(rows, headerIndex = 0, skip = 0) {
  const header = rows[headerIndex] || [];
  return rows.slice(headerIndex + 1 + skip).map((r, i) => {
    const o = { __row: headerIndex + 2 + skip + i };
    header.forEach((h, c) => {
      if (h) {
        o[h] = r[c];
      }
    });
    return o;
  });
}

export function detectFileKind(workbook) {
  const names = workbook.SheetNames;
  if (names.includes('OrderSKUList')) {
    return 'orders';
  }
  if (names.includes('Detail pesanan') && names.includes('Laporan')) {
    return 'earnings';
  }
  // Ekspor status pembayaran: "Pesanan yang belum..." atau "Onhold_unsettle_order".
  if (names.some((n) => n.startsWith('Pesanan yang belum') || /onhold|unsettle/i.test(n))) {
    return 'unsettled';
  }
  const firstHeader = sheetRows(workbook.Sheets[names[0]])[0] || [];
  if (firstHeader.includes('Invoice No.')) {
    return 'invoice';
  }
  const plSheetName = names.includes('Sheet1') ? 'Sheet1' : names[0];
  if (plSheetName && isProductListMatrix(sheetRows(workbook.Sheets[plSheetName]))) {
    return 'productList';
  }
  return 'unknown';
}

// Beberapa file ekspor memiliki atribut dimensi sheet yang salah; hitung ulang dari isi sel.
export function normalizeWorkbook(wb) {
  Object.values(wb.Sheets).forEach((ws) => {
    const r = { s: { r: 0, c: 0 }, e: { r: 0, c: 0 } };
    let any = false;
    Object.keys(ws).forEach((k) => {
      if (k[0] === '!') {
        return;
      }
      any = true;
      const c = XLSX.utils.decode_cell(k);
      r.e.r = Math.max(r.e.r, c.r);
      r.e.c = Math.max(r.e.c, c.c);
    });
    if (any) {
      ws['!ref'] = XLSX.utils.encode_range(r);
    }
  });
  return wb;
}

export async function readWorkbook(file) {
  return normalizeWorkbook(XLSX.read(await file.arrayBuffer(), { type: 'array' }));
}

const ORDER_REQUIRED = [
  'Order ID',
  'Order Status',
  'Seller SKU',
  'Quantity',
  'SKU Subtotal After Discount',
  'Created Time',
];

// Ekspor asli TikTok Shop memiliki baris penjelasan kolom di bawah header. File yang sudah
// dibersihkan tidak memilikinya, sehingga baris itu hanya dilewati bila Order ID bukan angka.
function hasDescriptionRow(rows) {
  const orderIdIndex = (rows[0] || []).indexOf('Order ID');
  const firstValue = String(rows[1]?.[orderIdIndex] ?? '').trim();
  return firstValue !== '' && !/^\d+$/.test(firstValue);
}

export function parseOrders(workbook) {
  const rows = sheetRows(workbook.Sheets.OrderSKUList);
  const header = rows[0] || [];
  const missing = ORDER_REQUIRED.filter((c) => !header.includes(c));
  if (missing.length) {
    return {
      fatal: `Kolom wajib tidak ditemukan: ${missing.join(', ')}`,
      lines: [],
      rejected: [],
    };
  }
  const objs = rowsToObjects(rows, 0, hasDescriptionRow(rows) ? 1 : 0);
  const lines = [];
  const rejected = [];
  objs.forEach((o) => {
    const id = String(o['Order ID'] ?? '').trim();
    const date = parseOrderDate(o['Created Time']);
    const qty = toNum(o.Quantity);
    if (!id) {
      return rejected.push({ row: o.__row, reason: 'Order ID kosong' });
    }
    if (!date) {
      return rejected.push({
        row: o.__row,
        reason: `Tanggal pesanan tidak valid (${o['Created Time'] ?? 'kosong'})`,
      });
    }
    if (!o['Seller SKU']) {
      return rejected.push({ row: o.__row, reason: 'Seller SKU kosong' });
    }
    if (qty <= 0) {
      return rejected.push({ row: o.__row, reason: 'Quantity harus lebih dari 0' });
    }
    const sellerSku = normalizeSellerSku(o['Seller SKU']);
    const sku = parseSellerSku(sellerSku);
    const skuId = String(o['SKU ID'] ?? '').trim();
    // Product Name di file Semua pesanan adalah sumber utama nama produk (validasi ke
    // master produk). Peta SKU -> produk hanya pelengkap bila kolom itu kosong.
    const namaProdukFile = String(o['Product Name'] ?? '').trim();
    const listing = resolveProduct({ skuId, sellerSku });
    const listingName = listing?.productName || '';
    const sameListing =
      !namaProdukFile ||
      !listingName ||
      listingName.replace(/\s+/g, ' ').trim().toLowerCase() ===
        namaProdukFile.replace(/\s+/g, ' ').trim().toLowerCase();
    lines.push({
      key: `${id}|${o['SKU ID'] ?? o['Seller SKU']}`,
      orderId: id,
      // SKU ID berasal dari platform (read-only); SKU Seller ditentukan penjual.
      skuId,
      productId: sameListing ? listing?.productId || null : null,
      productListingName: namaProdukFile || listingName || null,
      skuVariation: sameListing ? listing?.variasi || null : null,
      date,
      status: String(o['Order Status'] ?? 'Selesai').trim() || 'Selesai',
      substatus: o['Order Substatus'] ? String(o['Order Substatus']).trim() : null,
      cancelType: o['Cancelation/Return Type']
        ? String(o['Cancelation/Return Type']).trim()
        : null,
      // "Normal" atau "Pre-order". Pre-order yang dibatalkan dilaporkan platform
      // sebagai "Cancel" walau transaksinya berakhir sebagai retur.
      orderType: o['Normal or Pre-order']
        ? String(o['Normal or Pre-order']).trim()
        : null,
      sellerSku,
      productKey: productKey(sku.typeCode, sku.motif),
      productName: productName(sku.type, sku.motif),
      motif: sku.motif,
      type: sku.type,
      size: normalizeSize(o.Variation),
      tracking: String(o['Tracking ID'] ?? '').trim(),
      qty,
      returnQty: Math.min(toNum(o['Sku Quantity of return']), qty),
      unitPrice: toNum(o['SKU Unit Original Price']),
      gross: toNum(o['SKU Subtotal Before Discount']),
      sellerDiscount: toNum(o['SKU Seller Discount']),
      platformDiscount: toNum(o['SKU Platform Discount']),
      discount: toNum(o['SKU Platform Discount']) + toNum(o['SKU Seller Discount']),
      net: toNum(o['SKU Subtotal After Discount']),
      shipFee: toNum(o['Shipping Fee After Discount']),
      orderAmount: toNum(o['Order Amount']),
      paidTime: parseOrderDate(o['Paid Time']),
      rtsTime: parseOrderDate(o['RTS Time']),
      shippedTime: parseOrderDate(o['Shipped Time']),
      deliveredTime: parseOrderDate(o['Delivered Time']),
      cancelledTime: parseOrderDate(o['Cancelled Time']),
      cancelledAt: parseOrderDateTime(o['Cancelled Time']),
      cancelBy: o['Cancel By'] ? String(o['Cancel By']).trim() : null,
      cancelReason: o['Cancel Reason'] ? String(o['Cancel Reason']).trim() : null,
      province: o.Province || 'Tidak diketahui',
      channel: o['Order Channel'] || 'Lainnya',
      creatorHandle: o['Creator Handle'] ? String(o['Creator Handle']).trim() || null : null,
      courier: o['Shipping Provider Name'] || null,
      payment: o['Payment Method'] || null,
    });
  });
  return { lines, rejected };
}

// Mengambil 41 komponen biaya resmi dari satu baris "Detail pesanan".
// Label sumber (mis. "Biaya komisi platform") dipetakan ke nama resmi di laporan
// lewat FEE_COMPONENT_ALIASES; kolom di luar 41 komponen diabaikan.
const normalizeFeeKey = (value) =>
  String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');

const FEE_CANONICAL_BY_KEY = new Map(
  PLATFORM_FEE_COMPONENTS.map((label) => [normalizeFeeKey(label), label]),
);

const FEE_ALIAS_BY_KEY = new Map(
  Object.entries(FEE_COMPONENT_ALIASES).map(([source, target]) => [
    normalizeFeeKey(source),
    target,
  ]),
);

export function extractFeeComponents(row = {}) {
  const totals = new Map();
  Object.entries(row).forEach(([key, value]) => {
    const normalized = normalizeFeeKey(key);
    const canonical =
      FEE_ALIAS_BY_KEY.get(normalized) || FEE_CANONICAL_BY_KEY.get(normalized);
    if (canonical) {
      totals.set(canonical, (totals.get(canonical) || 0) + toNum(value));
    }
  });
  // Simpan hanya komponen bernilai tidak nol agar data tersimpan lebih ringkas.
  const result = {};
  totals.forEach((value, label) => {
    if (value !== 0) {
      result[label] = value;
    }
  });
  return result;
}

export function parseEarnings(workbook) {
  const detail = rowsToObjects(sheetRows(workbook.Sheets['Detail pesanan']));
  const records = [];
  const rejected = [];
  detail.forEach((o) => {
    const id = String(o['ID Pesanan/Penyesuaian'] ?? '').trim();
    if (!id) {
      return rejected.push({ row: o.__row, reason: 'ID pesanan kosong' });
    }
    records.push({
      orderId: id,
      type: o['Jenis transaksi'],
      date: parseOrderDate(o['Waktu pemesanan']),
      paidDate: parseOrderDate(o['Waktu pembayaran pesanan']),
      settlement: toNum(o['Jumlah penyelesaian pembayaran']),
      revenue: toNum(o['Total Pendapatan']),
      refund: toNum(o['Total pengembalian dana setelah diskon']),
      totalFee: toNum(o['Total Biaya']),
      commission: toNum(o['Biaya komisi platform']),
      preorderFee: toNum(o['Biaya layanan pre-order']),
      shipping: toNum(o.Ongkir),
      fees: extractFeeComponents(o),
    });
  });
  const summary = [];
  let period = null;
  sheetRows(workbook.Sheets.Laporan).forEach((r) => {
    if (r[1] === 'Periode') {
      period = r[5];
    }
    const label = r[1] || r[2] || r[3] || r[4];
    const level = r[1] ? 0 : r[2] ? 1 : r[3] ? 2 : 3;
    if (
      label &&
      !['Periode', 'Zona waktu', 'Mata uang'].includes(label) &&
      r[5] !== null
    ) {
      summary.push({ label: String(label), level, value: toNum(r[5]) });
    }
  });
  const wdSheet = workbook.Sheets['Riwayat penarikan'];
  if (!wdSheet) {
    return {
      fatal: 'Sheet wajib "Riwayat penarikan" tidak ditemukan pada file Pendapatan.',
      records: [],
      rejected: [],
      summary: [],
      period: null,
      withdrawals: [],
    };
  }
  const withdrawals = [];
  rowsToObjects(sheetRows(wdSheet)).forEach((w) => {
    const refId = String(w['ID referensi'] ?? '').trim();
    if (!refId) {
      return rejected.push({ row: w.__row, reason: 'ID referensi penarikan kosong' });
    }
    const reqRaw = w['Waktu permintaan'];
    const sucRaw = w['Waktu keberhasilan'];
    const requestDate = parseOrderDate(reqRaw);
    const successDate = parseOrderDate(sucRaw);
    const amount = toNum(w.Total);
    // Jenis kosong atau placeholder ("/", "-") ditentukan dari tanda nominal, sama dengan API:
    // Withdrawal selalu negatif, jadi nilai >= 0 adalah Earnings.
    const rawType = String(w['Jenis transaksi'] ?? '').trim();
    const isPlaceholder = ['', 'nan', 'none', '-', '/'].includes(rawType.toLowerCase());
    withdrawals.push({
      id: refId,
      type: isPlaceholder ? (amount >= 0 ? 'Earnings' : 'Withdrawal') : rawType,
      requestDate,
      requestDateTime: reqRaw ? String(reqRaw).trim() : null,
      successDate,
      successDateTime: sucRaw ? String(sucRaw).trim() : null,
      date: successDate || requestDate,
      amount,
      status: String(w.Status ?? '').trim() || 'Selesai',
      bankAccount: w['Rekening bank'] ? String(w['Rekening bank']).trim() : '',
    });
  });
  return { records, rejected, summary, period, withdrawals };
}

export function parseUnsettled(workbook) {
  const ws =
    workbook.Sheets[
      workbook.SheetNames.find(
        (n) => n.startsWith('Pesanan yang belum') || /onhold|unsettle/i.test(n),
      )
    ];
  const rows = sheetRows(ws);
  let hIdx = rows.findIndex((r) => String(r[0] ?? '').trim() === 'Jenis transaksi');
  if (hIdx < 0) {
    hIdx = rows.findIndex((r) =>
      (r || []).some((cell) => String(cell ?? '').trim() === 'ID Pesanan/Penyesuaian'),
    );
  }
  if (hIdx < 0) {
    return {
      fatal: 'Header tabel tidak ditemukan pada file status pembayaran',
      records: [],
      rejected: [],
    };
  }
  const downloaded = rows.find((r) =>
    String(r[0] ?? '')
      .trim()
      .toLowerCase()
      .startsWith('waktu pengunduhan'),
  );
  const records = [];
  const rejected = [];
  rowsToObjects(rows, hIdx).forEach((o) => {
    const txType = String(o['Jenis transaksi'] ?? '').trim() || 'Pesanan';
    const txId = String(o['ID Pesanan/Penyesuaian'] ?? '').trim();
    const relatedOrderId = String(o['ID pesanan terkait'] ?? '').trim();
    const orderId =
      relatedOrderId || (txType.toLowerCase() === 'pesanan' ? txId : '') || txId;
    if (!orderId && !txId) {
      return rejected.push({ row: o.__row, reason: 'ID pesanan kosong' });
    }
    records.push({
      transactionType: txType,
      transactionId: txId,
      relatedOrderId,
      orderId,
      transactionDate: parseOrderDate(o['Waktu pembuatan transaksi']),
      estSettlement: toNum(o['Estimasi jumlah penyelesaian pembayaran']),
      estSettlementDate: parseOrderDate(o['Estimasi waktu penyelesaian pembayaran']),
      reason: o['Alasan penunggakan penyelesaian pembayaran'] || 'Menunggu',
      orderDate: parseOrderDate(o['Waktu pemesanan']),
      shippedTime: parseOrderDate(o['Waktu pengiriman pesanan']),
      deliveredTime: parseOrderDate(o['Tanggal pengantaran pesanan']),
      skuId: String(o['ID SKU'] ?? '').trim(),
      qty: toNum(o['Jumlah']),
      productName: o['Nama produk'] ? String(o['Nama produk']).trim() : '',
      skuName: o['Nama SKU'] ? String(o['Nama SKU']).trim() : '',
      revenue: toNum(o['Total Pendapatan']),
      estFee: platformFeeTotal(o),
      totalFee: platformFeeTotal(o),
      fees: extractFeeComponents(o),
    });
  });
  return { records, rejected, downloadedAt: downloaded ? downloaded[1] : null };
}

export function parseInvoices(workbook) {
  const ws = workbook.Sheets[workbook.SheetNames[0]];
  const rows = sheetRows(ws);
  const headerIndex = rows.findIndex((r) => (r || []).includes('Invoice No.'));
  if (headerIndex < 0) {
    return {
      fatal: 'Header Invoice No. tidak ditemukan pada file invoice.',
      records: [],
      rejected: [],
    };
  }
  const records = [];
  const rejected = [];
  rowsToObjects(rows, headerIndex).forEach((o) => {
    const invoiceNo = String(o['Invoice No.'] ?? '').trim();
    if (!invoiceNo) {
      return rejected.push({ row: o.__row, reason: 'Invoice No. kosong' });
    }
    const amountNoTax = toNum(o['Invoice amount (w/o tax)']);
    const tax = toNum(o['Total tax amount']);
    records.push({
      id: invoiceNo,
      invoiceNo,
      date: parseOrderDate(o['Issue date']),
      accountName: o['Account name'] ? String(o['Account name']).trim() : '',
      currency: o.Currency || 'IDR',
      amountNoTax,
      tax,
      amountWithTax: toNum(o['Invoice amount (w/ tax)']) || amountNoTax + tax,
      status: o['Invoice status'] ? String(o['Invoice status']).trim() : '',
      paymentStatus: o['Payment status'] ? String(o['Payment status']).trim() : '',
      unpaid: toNum(o['Unpaid amount']),
      invoiceGroupId: o['Invoice group ID']
        ? String(o['Invoice group ID']).trim()
        : '',
      linkedTransactionNo: o['Linked transaction report No.']
        ? String(o['Linked transaction report No.']).trim()
        : '',
    });
  });
  return { records, rejected };
}

export function parseProductList(workbook, fileName) {
  const sheetName = workbook.SheetNames.includes('Sheet1')
    ? 'Sheet1'
    : workbook.SheetNames[0];
  const ws = workbook.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json(ws, {
    header: 1,
    raw: true,
    defval: null,
    blankrows: true,
  });
  return parseProductListRows(rawRows, fileName, sheetName);
}

// Membaca satu file lalu mengembalikan hasil terstruktur untuk disimpan ke state
export async function importFile(file) {
  const ext = file.name.split('.').pop().toLowerCase();
  if (!['xlsx', 'xls', 'csv'].includes(ext)) {
    throw new Error('Format file tidak didukung. Gunakan .xlsx atau .csv.');
  }
  if (file.size > 25 * 1024 * 1024) {
    throw new Error('Ukuran file melebihi 25 MB.');
  }
  const wb = await readWorkbook(file);
  let kind = detectFileKind(wb);
  if (kind === 'unknown' && wb.SheetNames.length === 1) {
    const header = sheetRows(wb.Sheets[wb.SheetNames[0]])[0] || [];
    if (header.includes('Order ID') && header.includes('Seller SKU')) {
      wb.Sheets.OrderSKUList = wb.Sheets[wb.SheetNames[0]];
      kind = 'orders';
    }
  }
  if (kind === 'orders') {
    return { kind, fileName: file.name, ...parseOrders(wb) };
  }
  if (kind === 'earnings') {
    return { kind, fileName: file.name, ...parseEarnings(wb) };
  }
  if (kind === 'unsettled') {
    return { kind, fileName: file.name, ...parseUnsettled(wb) };
  }
  if (kind === 'invoice') {
    return { kind, fileName: file.name, ...parseInvoices(wb) };
  }
  if (kind === 'productList') {
    return { kind, fileName: file.name, ...parseProductList(wb, file.name) };
  }
  throw new Error(
    'Struktur file tidak dikenali. Unggah ekspor "Semua pesanan", "Pendapatan", "Status pembayaran", "Product List", atau "Invoice" dari TikTok Shop.',
  );
}
