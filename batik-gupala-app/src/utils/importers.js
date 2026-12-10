// Importer file ekspor TikTok Shop (.xlsx / .csv). Seluruh proses berjalan di browser.
// Data pribadi pembeli (nama, telepon, alamat) sengaja TIDAK dibaca/disimpan.
import * as XLSX from 'xlsx';
import { parseSellerSku, productKey, productName, normalizeSize } from './normalizers.js';
import { isProductListMatrix, parseProductListRows } from './productListParser.js';

const toNum = (v) => {
  const n = Number(String(v ?? '').replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
};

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
  if (names.some((n) => n.startsWith('Pesanan yang belum'))) {
    return 'unsettled';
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
  // Baris ke-2 pada file TikTok Shop berisi penjelasan kolom, jadi dilewati.
  const objs = rowsToObjects(rows, 0, 1);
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
    const sku = parseSellerSku(o['Seller SKU']);
    lines.push({
      key: `${id}|${o['SKU ID'] ?? o['Seller SKU']}`,
      orderId: id,
      date,
      status: o['Order Status'] || 'Selesai',
      substatus: o['Order Substatus'] ? String(o['Order Substatus']).trim() : null,
      cancelType: o['Cancelation/Return Type'] || null,
      sellerSku: String(o['Seller SKU']).trim(),
      productKey: productKey(sku.typeCode, sku.motif),
      productName: productName(sku.type, sku.motif),
      motif: sku.motif,
      type: sku.type,
      size: normalizeSize(o.Variation),
      qty,
      returnQty: Math.min(toNum(o['Sku Quantity of return']), qty),
      unitPrice: toNum(o['SKU Unit Original Price']),
      gross: toNum(o['SKU Subtotal Before Discount']),
      discount: toNum(o['SKU Platform Discount']) + toNum(o['SKU Seller Discount']),
      net: toNum(o['SKU Subtotal After Discount']),
      shipFee: toNum(o['Shipping Fee After Discount']),
      orderAmount: toNum(o['Order Amount']),
      paidTime: parseOrderDate(o['Paid Time']),
      rtsTime: parseOrderDate(o['RTS Time']),
      shippedTime: parseOrderDate(o['Shipped Time']),
      deliveredTime: parseOrderDate(o['Delivered Time']),
      cancelledTime: parseOrderDate(o['Cancelled Time']),
      province: o.Province || 'Tidak diketahui',
      channel: o['Order Channel'] || 'Lainnya',
      courier: o['Shipping Provider Name'] || null,
      payment: o['Payment Method'] || null,
    });
  });
  return { lines, rejected };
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
    withdrawals.push({
      id: refId,
      type: String(w['Jenis transaksi'] ?? '').trim() || 'Withdrawal',
      requestDate,
      requestDateTime: reqRaw ? String(reqRaw).trim() : null,
      successDate,
      successDateTime: sucRaw ? String(sucRaw).trim() : null,
      date: successDate || requestDate,
      amount: toNum(w.Total),
      status: String(w.Status ?? '').trim() || 'Selesai',
      bankAccount: w['Rekening bank'] ? String(w['Rekening bank']).trim() : '',
    });
  });
  return { records, rejected, summary, period, withdrawals };
}

export function parseUnsettled(workbook) {
  const ws =
    workbook.Sheets[workbook.SheetNames.find((n) => n.startsWith('Pesanan yang belum'))];
  const rows = sheetRows(ws);
  const hIdx = rows.findIndex((r) => String(r[0] ?? '').trim() === 'Jenis transaksi');
  if (hIdx < 0) {
    return {
      fatal: 'Header tabel tidak ditemukan pada file status pembayaran',
      records: [],
      rejected: [],
    };
  }
  const downloaded = rows.find((r) =>
    String(r[0] ?? '').trim().toLowerCase().startsWith('waktu pengunduhan'),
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
      estFee: toNum(o['Total Biaya']),
    });
  });
  return { records, rejected, downloadedAt: downloaded ? downloaded[1] : null };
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
  if (kind === 'productList') {
    return { kind, fileName: file.name, ...parseProductList(wb, file.name) };
  }
  throw new Error(
    'Struktur file tidak dikenali. Unggah ekspor "Semua pesanan", "Pendapatan", "Status pembayaran", atau "Product List" dari TikTok Shop.',
  );
}
