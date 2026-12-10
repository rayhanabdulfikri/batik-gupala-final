import { useMemo } from 'react';
import { useData } from '../contexts/DataContext.jsx';
import {
  buildPnl,
  dailySeries,
  filterByRange,
  previousRange,
  productRanking,
  summarize,
} from '../utils/metrics.js';
import { formatDate, toIso } from '../utils/format.js';

// Tanggal pembanding: hari yang sama pada bulan sebelumnya
const shiftToPreviousMonth = (iso) => {
  const [year, month, day] = iso.split('-').map(Number);
  const lastDay = new Date(year, month - 1, 0).getDate();
  return toIso(new Date(year, month - 2, Math.min(day, lastDay)));
};

// Menghitung seluruh metrik untuk periode terpilih + periode pembanding (satu sumber untuk banyak halaman)
export default function usePeriodData() {
  const {
    orders,
    earnings,
    unsettled,
    products,
    campaigns,
    expenses,
    range,
    productMap,
  } = useData();
  return useMemo(() => {
    const prevRange = previousRange(range);
    const lines = filterByRange(orders, range.from, range.to, 'date', range.days);
    const prevDays = range.days ? range.days.map(shiftToPreviousMonth) : null;
    const prevLines = filterByRange(orders, prevRange.from, prevRange.to, 'date', prevDays);
    const cur = summarize(lines);
    const prev = summarize(prevLines);
    const store = { orders, earnings, unsettled, products, campaigns, expenses };
    const pnl = range.from ? buildPnl(store, range.from, range.to, range.days) : null;
    const curSeries = range.from ? dailySeries(lines, range.from, range.to, range.days) : [];
    const prevSeries = prevRange.from
      ? dailySeries(prevLines, prevRange.from, prevRange.to, prevDays)
      : [];
    const trend = curSeries.map((d, i) => ({
      label: formatDate(d.date, false),
      current: Math.round(d.revenue),
      prev: prevSeries[i] ? Math.round(prevSeries[i].revenue) : null,
    }));
    const ranking = productRanking(lines, prevLines, productMap);
    return {
      range,
      prevRange,
      lines,
      prevLines,
      cur,
      prev,
      pnl,
      curSeries,
      trend,
      ranking,
    };
  }, [orders, earnings, unsettled, products, campaigns, expenses, range, productMap]);
}
