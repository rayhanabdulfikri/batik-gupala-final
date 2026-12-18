// Pembuat Data Dummy: memakai data asli hasil ekspor TikTok Shop (seed) lalu melengkapi data yang belum ada
// (HPP, kampanye iklan/ROAS, pengeluaran) dengan nilai simulasi agar dashboard terisi dan bervariasi.
import { uid } from '../utils/format.js';
import { parseSellerSku } from '../utils/normalizers.js';
import { FEE_COMPONENT_ALIASES, PLATFORM_FEE_COMPONENTS } from '../utils/constants.js';

/*
 * Seed hanya menyimpan total 41 komponen biaya per periode (sheet Laporan).
 * Agar rincian biaya per transaksi ikut terisi, nilai tiap komponen disebar ke
 * setiap pesanan secara proporsional terhadap total biayanya. Total per
 * komponen tetap sama dengan angka seed, jadi laporan tidak berubah.
 */
const normalizeFeeLabel = (value) =>
  String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');

const FEE_ALIAS_BY_KEY = new Map([
  ...Object.entries(FEE_COMPONENT_ALIASES),
  ['Ongkir', 'Ongkir yang ditalangi penyedia jasa logistik'],
].map(([source, target]) => [normalizeFeeLabel(source), target]));

const FEE_CANONICAL_BY_KEY = new Map(
  PLATFORM_FEE_COMPONENTS.map((label) => [normalizeFeeLabel(label), label]),
);

function feeComponentTotals(feeSummary = []) {
  const start = feeSummary.findIndex((row) => row.label === 'Total Biaya');
  const end = feeSummary.findIndex((row) => row.label === 'Penyesuaian');
  const rows =
    start < 0
      ? []
      : feeSummary
          .slice(start + 1, end < 0 ? undefined : end)
          .filter((row) => row.level === 2);
  const totals = new Map();
  rows.forEach((row) => {
    const key = normalizeFeeLabel(row.label);
    const label = FEE_ALIAS_BY_KEY.get(key) || FEE_CANONICAL_BY_KEY.get(key);
    if (!label) {
      return;
    }
    totals.set(label, (totals.get(label) || 0) + (Number(row.value) || 0));
  });
  return totals;
}

function distributeFees(records, totals, feeKey) {  const feeGrandTotal = [...totals.values()].reduce((sum, value) => sum + value, 0);
  if (!totals.size || !feeGrandTotal) {
    return records;
  }
  // Rasio per komponen terhadap total biaya periode: total tiap pesanan tetap
  // sebesar biaya pesanan itu sendiri (totalFee / estFee).
  return records.map((record) => {
    const share = (Number(record[feeKey]) || 0) / feeGrandTotal;
    if (!share) {
      return record;
    }
    const fees = {};
    totals.forEach((value, label) => {
      const amount = Math.round(value * share);
      if (amount !== 0) {
        fees[label] = amount;
      }
    });
    return { ...record, fees };
  });
}

function rng(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/*
 * Seed tidak memuat nomor resi dan waktu kirim. Untuk data dummy, resi dibuat
 * dari digit Order ID (deterministik) mengikuti format tiap kurir, dan waktu
 * kirim/terima diisi agar kolom pengiriman dan umur piutang ikut terisi.
 */
const SHIPPED_STATUSES = new Set(['Selesai', 'Dikirim']);

const trackingFromCourier = (order) => {
  const digits = String(order.orderId || '').replace(/\D/g, '');
  const base = digits.slice(-12).padStart(12, '0');
  switch (order.courier) {
    case 'J&T Express':
      return `JP${base}`;
    case 'J&T Cargo':
      return `JT${base}`;
    case 'JNE':
      return `JNE${base.slice(0, 10)}`;
    case 'SiCepat':
      return `00${base.slice(0, 10)}`;
    case 'Anteraja':
      return `10000${base.slice(0, 8)}`;
    default:
      return base;
  }
};

const addDays = (iso, days) => {
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

const withShipping = (orders) =>
  orders.map((order) => {
    if (!SHIPPED_STATUSES.has(order.status) || !order.courier) {
      return order;
    }
    return {
      ...order,
      tracking: order.tracking || trackingFromCourier(order),
      shippedTime: order.shippedTime || addDays(order.date, 1),
      deliveredTime:
        order.deliveredTime ||
        (order.status === 'Selesai' ? addDays(order.date, 4) : null),
    };
  });

export async function generateDummyData() {
  const { default: seed } = await import('./seed-tiktok.json');
  const rand = rng(2026);
  const round500 = (n) => Math.round(n / 500) * 500;

  const byKey = {};
  seed.orders.forEach((o) => {
    byKey[o.sellerSku] ||= {
      key: o.sellerSku,
      name: o.sellerSku,
      motif: o.motif,
      type: o.type,
      typeCode: parseSellerSku(o.sellerSku).typeCode,
      prices: {},
    };
    byKey[o.sellerSku].prices[o.unitPrice] =
      (byKey[o.sellerSku].prices[o.unitPrice] || 0) + 1;
  });
  // HPP simulasi sebagai persentase harga jual (produk batik dijual dengan diskon besar di TikTok Shop)
  const hppRatio = { Kemeja: [0.24, 0.3], Hem: [0.26, 0.32], Kain: [0.3, 0.36] };
  const products = Object.values(byKey).map(({ prices, ...p }) => {
    const price = Number(Object.entries(prices).sort((a, b) => b[1] - a[1])[0][0]);
    const [lo, hi] = hppRatio[p.type] || [0.26, 0.32];
    return {
      ...p,
      price,
      hpp: round500(price * (lo + rand() * (hi - lo))),
      hppDummy: true,
      active: true,
    };
  });

  const campaigns = [
    {
      name: 'Batik pilihan awal Oktober',
      channel: 'Video',
      status: 'Selesai',
      start: '2026-10-01',
      end: '2026-10-14',
      spend: 2800000,
      revenue: 11900000,
    },
    {
      name: 'Kemeja Martanda terlaris',
      channel: 'Product cards',
      status: 'Selesai',
      start: '2026-10-08',
      end: '2026-10-31',
      spend: 3600000,
      revenue: 15800000,
    },
    {
      name: 'Live sale akhir pekan',
      channel: 'LIVE',
      status: 'Selesai',
      start: '2026-10-18',
      end: '2026-10-26',
      spend: 2400000,
      revenue: 2100000,
    },
    {
      name: 'Promo gajian November',
      channel: 'Video',
      status: 'Aktif',
      start: '2026-11-01',
      end: '2026-11-20',
      spend: 4200000,
      revenue: 18700000,
    },
    {
      name: 'Parang Godongan baby blue',
      channel: 'Product cards',
      status: 'Aktif',
      start: '2026-11-05',
      end: '2026-11-20',
      spend: 1800000,
      revenue: 8600000,
    },
    {
      name: 'Retargeting pelanggan lama',
      channel: 'Video',
      status: 'Dijeda',
      start: '2026-11-10',
      end: '2026-11-20',
      spend: 1500000,
      revenue: 1350000,
    },
  ].map((c) => ({ ...c, id: uid('cmp'), isDummy: true }));

  const expenses = [
    ['2026-10-02', 'Bahan & produksi', 'Pembelian kain katun premium', 6500000],
    ['2026-10-05', 'Gaji karyawan', 'Gaji operasional toko Oktober', 2500000],
    ['2026-10-09', 'Kemasan', 'Plastik, label, dan kardus', 650000],
    ['2026-10-15', 'Operasional', 'Listrik & internet', 850000],
    ['2026-10-22', 'Foto & konten', 'Sesi foto katalog motif baru', 900000],
    ['2026-10-28', 'Bahan & produksi', 'Ongkos jahit batch Oktober', 4200000],
    ['2026-11-04', 'Gaji karyawan', 'Gaji operasional toko November', 2500000],
    ['2026-11-07', 'Kemasan', 'Kemasan & label produk', 700000],
    ['2026-11-12', 'Bahan & produksi', 'Pembelian kain batch November', 5800000],
    ['2026-11-15', 'Operasional', 'Listrik & internet', 870000],
    ['2026-11-18', 'Lainnya', 'Perawatan perlengkapan', 650000],
  ].map(([date, category, description, amount]) => ({
    id: uid('exp'),
    date,
    category,
    description,
    amount,
    isDummy: true,
  }));

  const now = new Date().toISOString();
  const feeTotals = feeComponentTotals(seed.feeSummary);
  return {
    orders: withShipping(seed.orders),
    earnings: distributeFees(seed.earnings, feeTotals, 'totalFee'),
    feeSummary: seed.feeSummary,
    withdrawals: seed.withdrawals,
    unsettled: distributeFees(seed.unsettled, feeTotals, 'estFee'),
    unsettledAt: seed.unsettledDownloadedAt,
    products,
    campaigns,
    expenses,
    importHistory: [
      {
        id: uid('imp'),
        time: now,
        kind: 'Data Dummy',
        fileName: 'seed-tiktok.json',
        accepted: seed.orders.length,
        duplicates: 0,
        rejected: 0,
        status: 'Selesai',
      },
    ],
  };
}
