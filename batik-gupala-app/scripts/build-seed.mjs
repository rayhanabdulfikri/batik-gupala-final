// Membuat src/dummy/seed-tiktok.json dari 3 file Excel TikTok Shop (tanpa data pribadi pembeli).
// Pemakaian: node scripts/build-seed.mjs <folder-berisi-xlsx>
import fs from 'node:fs';
import path from 'node:path';
import * as XLSX from 'xlsx';
import {
  parseOrders,
  parseEarnings,
  parseUnsettled,
  normalizeWorkbook,
} from '../src/utils/importers.js';

const dir = process.argv[2] || './TikTok';
const files = fs.readdirSync(dir);
const read = (re) =>
  normalizeWorkbook(
    XLSX.read(
      fs.readFileSync(
        path.join(
          dir,
          files.find((f) => re.test(f)),
        ),
      ),
      { type: 'buffer' },
    ),
  );

const orders = parseOrders(read(/semua_?pesanan/i));
const earnings = parseEarnings(read(/pendapatan/i));
const unsettled = parseUnsettled(read(/status/i));

const seed = {
  source: 'TikTok Shop @batikgupala (ekspor 1 Okt - 20 Nov 2026)',
  orders: orders.lines,
  earnings: earnings.records,
  feeSummary: earnings.summary,
  period: earnings.period,
  withdrawals: earnings.withdrawals,
  unsettled: unsettled.records,
  unsettledDownloadedAt: unsettled.downloadedAt,
};
fs.writeFileSync('src/dummy/seed-tiktok.json', JSON.stringify(seed));
console.log(
  'Seed:',
  orders.lines.length,
  'pesanan,',
  earnings.records.length,
  'pendapatan,',
  unsettled.records.length,
  'belum dibayar,',
  orders.rejected.length,
  'ditolak',
);
