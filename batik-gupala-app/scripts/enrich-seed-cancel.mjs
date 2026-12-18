// Mengisi kolom pembatalan (Cancelled Time, Cancel By, Cancel Reason, Normal/Pre-order)
// pada seed demo dari file "Semua pesanan" asli, dicocokkan per Order ID.
import fs from 'fs';
import * as XLSX from 'xlsx';
import { parseOrders, normalizeWorkbook } from '../src/utils/importers.js';

const source = process.argv[2];
if (!source) {
  throw new Error('Pemakaian: node scripts/enrich-seed-cancel.mjs <file-semua-pesanan.xlsx>');
}

const wb = normalizeWorkbook(XLSX.read(fs.readFileSync(source), { type: 'buffer' }));
const { lines } = parseOrders(wb);
const byOrder = new Map();
lines.forEach((line) => {
  const current = byOrder.get(line.orderId) || {};
  byOrder.set(line.orderId, {
    cancelledAt: current.cancelledAt || line.cancelledAt || null,
    cancelBy: current.cancelBy || line.cancelBy || null,
    cancelReason: current.cancelReason || line.cancelReason || null,
    orderType: current.orderType || line.orderType || null,
  });
});

const seedPath = 'src/dummy/seed-tiktok.json';
const seed = JSON.parse(fs.readFileSync(seedPath, 'utf8'));
let matched = 0;
let withCancel = 0;
seed.orders = seed.orders.map((order) => {
  const info = byOrder.get(order.orderId);
  if (!info) {
    return { ...order, cancelledAt: order.cancelledAt || null, cancelBy: null, cancelReason: null, orderType: order.orderType || null };
  }
  matched += 1;
  if (info.cancelBy || info.cancelReason) {
    withCancel += 1;
  }
  return {
    ...order,
    orderType: order.orderType || info.orderType,
    cancelledAt: info.cancelledAt,
    cancelBy: info.cancelBy,
    cancelReason: info.cancelReason,
  };
});
fs.writeFileSync(seedPath, JSON.stringify(seed));
console.log('baris seed:', seed.orders.length, '| cocok:', matched, '| berisi info batal:', withCancel);
