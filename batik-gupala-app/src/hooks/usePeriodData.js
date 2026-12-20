import { useMemo } from 'react';
import { useData } from '../contexts/DataContext.jsx';
import {
  buildPnl,
  cancelledProductRanking,
  cancelledSummary,
  cancelledTypeTotals,
  dailySeries,
  filterByRange,
  groupLines,
  lineTypeCode,
  marketingTotals,
  previousRange,
  productRanking,
  summarize,
} from '../utils/metrics.js';
import { formatDate, formatDateRange, toIso } from '../utils/format.js';
import { formatDaySelection } from '../utils/dateRange.js';

// Tanggal pembanding: hari yang sama pada bulan sebelumnya
const shiftToPreviousMonth = (iso) => {
  const [year, month, day] = iso.split('-').map(Number);
  const lastDay = new Date(year, month - 1, 0).getDate();
  return toIso(new Date(year, month - 2, Math.min(day, lastDay)));
};

// Menghitung seluruh metrik untuk periode terpilih + periode pembanding (satu sumber untuk banyak halaman).
// `rangeOverride` dipakai untuk cetak laporan dengan periode bebas tanpa mengubah filter topbar.
export default function usePeriodData(rangeOverride = null) {
  const {
    orders,
    earnings,
    unsettled,
    products,
    campaigns,
    expenses,
    marketingInvoices,
    productCategories,
    range: globalRange,
    productMap,
  } = useData();
  const range = rangeOverride || globalRange;
  return useMemo(() => {
    const prevRange = previousRange(range);
    const lines = filterByRange(orders, range.from, range.to, 'date', range.days);
    const prevDays = range.days ? range.days.map(shiftToPreviousMonth) : null;
    const prevLines = filterByRange(
      orders,
      prevRange.from,
      prevRange.to,
      'date',
      prevDays,
    );
    // Label periode pembanding yang konkret, agar delta tidak sekadar "periode pembanding".
    const prevLabel = prevRange.from
      ? range.days?.length
        ? formatDaySelection(prevDays)
        : formatDateRange(prevRange.from, prevRange.to)
      : '';
    const cur = summarize(lines);
    const prev = summarize(prevLines);
    const store = {
      orders,
      earnings,
      unsettled,
      products,
      productCategories,
      campaigns,
      expenses,
      marketingInvoices,
    };
    const pnl = range.from ? buildPnl(store, range.from, range.to, range.days) : null;
    const curSeries = range.from
      ? dailySeries(lines, range.from, range.to, range.days)
      : [];
    const prevSeries = prevRange.from
      ? dailySeries(prevLines, prevRange.from, prevRange.to, prevDays)
      : [];
    const trend = curSeries.map((d, i) => ({
      label: formatDate(d.date, false),
      current: Math.round(d.revenue),
      prev: prevSeries[i] ? Math.round(prevSeries[i].revenue) : null,
    }));
    const ranking = productRanking(lines, prevLines, productMap);
    const cancelled = cancelledSummary(lines);
    const cancelledProducts = cancelledProductRanking(lines);
    const cancelledTypes = cancelledTypeTotals(lines, productCategories);
    // Dikelompokkan per kode kategori (awalan SKU Seller), bukan label tampilan,
    // agar kategori tambahan (mis. COBA/coba) tetap cocok dengan daftar kategori.
    const typeTotals = groupLines(lines, lineTypeCode).map((item) => ({
      ...item,
      name: item.name || 'Lainnya',
    }));
    const marketing = marketingTotals(
      marketingInvoices,
      range.from,
      range.to,
      range.days,
    );
    return {
      range,
      prevRange,
      prevLabel,
      lines,
      prevLines,
      cur,
      prev,
      pnl,
      curSeries,
      trend,
      ranking,
      typeTotals,
      cancelled,
      cancelledProducts,
      cancelledTypes,
      marketing,
    };
  }, [
    orders,
    earnings,
    unsettled,
    products,
    campaigns,
    expenses,
    marketingInvoices,
    productCategories,
    range,
    productMap,
  ]);
}
