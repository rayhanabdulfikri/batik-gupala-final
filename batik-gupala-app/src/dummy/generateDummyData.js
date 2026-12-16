// Pembuat Data Dummy: memakai data asli hasil ekspor TikTok Shop (seed) lalu melengkapi data yang belum ada
// (HPP, kampanye iklan/ROAS, pengeluaran) dengan nilai simulasi agar dashboard terisi dan bervariasi.
import { uid } from '../utils/format.js';
import { parseSellerSku } from '../utils/normalizers.js';

function rng(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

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
  return {
    orders: seed.orders,
    earnings: seed.earnings,
    feeSummary: seed.feeSummary,
    withdrawals: seed.withdrawals,
    unsettled: seed.unsettled,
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
