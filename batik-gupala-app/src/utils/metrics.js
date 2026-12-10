// Perhitungan metrik dashboard. Murni (pure function) agar mudah diuji dan dipindah ke Back-End.
// Definisi: Revenue = subtotal setelah diskon pesanan tidak dibatalkan, dikurangi porsi barang yang diretur.
import { addDays, diffDays, eachDay } from './format.js';
import { DEFAULT_FEE_RATE } from './constants.js';

export const isValid = (l) => l.status !== 'Dibatalkan';
export const lineRevenue = (l) =>
  isValid(l) ? l.net - (l.qty ? (l.net * l.returnQty) / l.qty : 0) : 0;
export const lineUnits = (l) => (isValid(l) ? l.qty - l.returnQty : 0);

/*
 * Filter baris berdasarkan rentang tanggal. Parameter `days` (opsional) berisi
 * daftar tanggal terpilih dari kalender; bila ada, hanya tanggal itu yang dihitung.
 */
export const filterByRange = (rows, from, to, key = 'date', days = null) => {
  const daySet = days ? new Set(days) : null;
  return rows.filter(
    (r) =>
      (!from || r[key] >= from) && (!to || r[key] <= to) && (!daySet || daySet.has(r[key])),
  );
};

export function summarize(lines) {
  const ids = new Set();
  const cancelled = new Set();
  const returned = new Set();
  let revenue = 0,
    units = 0,
    gross = 0,
    discount = 0;
  lines.forEach((l) => {
    if (isValid(l)) {
      ids.add(l.orderId);
      revenue += lineRevenue(l);
      units += lineUnits(l);
      gross += l.gross;
      discount += l.discount;
      if (l.returnQty > 0) {
        returned.add(l.orderId);
      }
    } else {
      cancelled.add(l.orderId);
    }
  });
  const total = ids.size + cancelled.size;
  return {
    revenue,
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
      map[d] = { date: d, revenue: 0, units: 0, ids: new Set() };
    });
  lines.forEach((l) => {
    const r = map[l.date];
    if (!r || !isValid(l)) {
      return;
    }
    r.revenue += lineRevenue(l);
    r.units += lineUnits(l);
    r.ids.add(l.orderId);
  });
  return Object.values(map).map(({ ids, ...r }) => ({ ...r, orders: ids.size }));
}

export function groupLines(lines, keyFn) {
  const map = {};
  lines.forEach((l) => {
    if (!isValid(l)) {
      return;
    }
    const k = keyFn(l);
    map[k] ||= { name: k, revenue: 0, units: 0 };
    map[k].revenue += lineRevenue(l);
    map[k].units += lineUnits(l);
  });
  return Object.values(map).sort((a, b) => b.revenue - a.revenue);
}

export function productRanking(lines, prevLines, productMap) {
  const cur = groupLines(lines, (l) => l.productKey);
  const prev = Object.fromEntries(
    groupLines(prevLines, (l) => l.productKey).map((p) => [p.name, p]),
  );
  const total = cur.reduce((s, p) => s + p.revenue, 0);
  return cur.map((p, i) => {
    const meta = productMap[p.name] || {};
    const hpp = meta.hpp || 0;
    return {
      rank: i + 1,
      key: p.name,
      name: meta.name || p.name,
      revenue: p.revenue,
      units: p.units,
      share: total ? p.revenue / total : 0,
      prevRevenue: prev[p.name]?.revenue || 0,
      growth: growth(p.revenue, prev[p.name]?.revenue || 0),
      hpp,
      margin: hpp && p.units ? (p.revenue - hpp * p.units) / p.revenue : null,
    };
  });
}

export function buildFeeMaps(earnings, unsettled) {
  const e = {},
    u = {};
  earnings.forEach((r) => {
    e[r.orderId] = (e[r.orderId] || 0) + r.totalFee;
  });
  unsettled.forEach((r) => {
    u[r.orderId] = (u[r.orderId] || 0) + r.estFee;
  });
  return { e, u };
}

// Biaya platform per tanggal pesanan: aktual (pendapatan) > estimasi (belum dibayar) > estimasi persentase
export function platformFees(lines, maps) {
  const byDate = {};
  const seen = new Set();
  let total = 0,
    estimated = 0;
  lines.forEach((l) => {
    if (!isValid(l) || seen.has(l.orderId)) {
      return;
    }
    seen.add(l.orderId);
    let fee = maps.e[l.orderId];
    if (fee === undefined) {
      fee = maps.u[l.orderId];
    }
    if (fee === undefined) {
      fee = -(l.orderAmount || l.net) * DEFAULT_FEE_RATE;
      estimated += 1;
    }
    const v = Math.abs(fee);
    total += v;
    byDate[l.date] = (byDate[l.date] || 0) + v;
  });
  return { total, byDate, estimated };
}

export function hppTotals(lines, productMap) {
  const byDate = {};
  let total = 0;
  const missing = new Set();
  lines.forEach((l) => {
    if (!isValid(l)) {
      return;
    }
    const hpp = productMap[l.productKey]?.hpp || 0;
    if (!hpp) {
      missing.add(l.productKey);
    }
    const v = hpp * lineUnits(l);
    total += v;
    byDate[l.date] = (byDate[l.date] || 0) + v;
  });
  return { total, byDate, missing: [...missing] };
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

// Laba rugi untuk satu periode
export function buildPnl(state, from, to, days = null) {
  const lines = filterByRange(state.orders, from, to, 'date', days);
  const productMap = Object.fromEntries(state.products.map((p) => [p.key, p]));
  const s = summarize(lines);
  const fees = platformFees(lines, buildFeeMaps(state.earnings, state.unsettled));
  const hpp = hppTotals(lines, productMap);
  const ads = adsTotals(state.campaigns, from, to, days);
  const exp = expenseTotals(state.expenses, from, to, days);
  const grossProfit = s.revenue - hpp.total;
  const netProfit = grossProfit - fees.total - ads.spend - exp.total;
  return {
    summary: s,
    fees,
    hpp,
    ads,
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
  const fees = platformFees(lines, buildFeeMaps(state.earnings, state.unsettled)).byDate;
  const hpp = hppTotals(lines, productMap).byDate;
  const ads = adsTotals(state.campaigns, from, to, days).byDate;
  const exp = expenseTotals(state.expenses, from, to, days).byDate;
  return series.map((d) => ({
    date: d.date,
    revenue: d.revenue,
    profit: Math.round(
      d.revenue -
        (hpp[d.date] || 0) -
        (fees[d.date] || 0) -
        (ads[d.date] || 0) -
        (exp[d.date] || 0),
    ),
  }));
}

/*
 * Insight berbasis aturan (angka dihitung dari data dashboard, bukan dari model AI).
 * Mengembalikan daftar { key, params } agar teks dapat diterjemahkan di halaman.
 */
export function buildInsights({ cur, prev, ranking, pnl, hppMissing }) {
  const insights = [];
  const toPercent = (value) => `${(value * 100).toFixed(1).replace('.', ',')}%`;
  const revenueGrowth = growth(cur.revenue, prev.revenue);

  if (revenueGrowth !== null && revenueGrowth >= 0) {
    insights.push({
      key: 'Revenue naik {percent} dibanding periode pembanding.',
      params: { percent: toPercent(revenueGrowth) },
    });
  }
  if (revenueGrowth !== null && revenueGrowth < 0) {
    insights.push({
      key: 'Revenue turun {percent} dibanding periode pembanding; cek kampanye dan motif terlaris.',
      params: { percent: toPercent(Math.abs(revenueGrowth)) },
    });
  }
  if (ranking[0]) {
    insights.push({
      key: '{name} menyumbang {percent} revenue periode ini.',
      params: { name: ranking[0].name, percent: toPercent(ranking[0].share) },
    });
  }
  if (cur.cancelRate > 0.1) {
    insights.push({
      key: 'Tingkat pembatalan {percent} cukup tinggi; tinjau alasan pembatalan.',
      params: { percent: toPercent(cur.cancelRate) },
    });
  }
  if (pnl?.ads.roas) {
    const roasValue = pnl.ads.roas.toFixed(2).replace('.', ',');
    const roasKey =
      pnl.ads.roas < 2
        ? 'ROAS iklan {value}× di bawah target 2×.'
        : 'ROAS iklan {value}× sehat.';
    insights.push({ key: roasKey, params: { value: roasValue } });
  }
  if (hppMissing > 0) {
    insights.push({
      key: '{count} produk belum memiliki HPP sehingga margin belum akurat.',
      params: { count: hppMissing },
    });
  }
  return insights;
}
