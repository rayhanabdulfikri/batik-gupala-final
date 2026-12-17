import { useMemo, useState } from 'react';
import DeltaBadge from '../components/DeltaBadge.jsx';
import FilterSelect from '../components/FilterSelect.jsx';
import Icon from '../components/Icons.jsx';
import InfoTip from '../components/InfoTip.jsx';
import NoDataGuard from '../components/NoDataGuard.jsx';
import PageHeader from '../components/PageHeader.jsx';
import SectionCard from '../components/SectionCard.jsx';
import { CompareBars, HBars, ProfitBars, TrendChart } from '../components/Charts.jsx';
import ProductPerformanceTab from '../components/analytics/ProductPerformanceTab.jsx';
import ChannelPerformanceTab from '../components/analytics/ChannelPerformanceTab.jsx';
import MarketingFunnelTab from '../components/analytics/MarketingFunnelTab.jsx';
import CreatorPerformanceTab from '../components/analytics/CreatorPerformanceTab.jsx';
import AdvertisingPerformanceTab from '../components/analytics/AdvertisingPerformanceTab.jsx';
import { useData } from '../contexts/DataContext.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import { useUI } from '../contexts/UIContext.jsx';
import useDocumentTitle from '../hooks/useDocumentTitle.js';
import usePeriodData from '../hooks/usePeriodData.js';
import { getFeatureHelp } from '../utils/featureHelp.js';
import {
  buildOrderAttribution,
  getAdvertisingMetrics,
  getProductListData,
  getProductListReports,
} from '../utils/marketing.js';
import {
  buildPnl,
  dailyProfit,
  dailySeries,
  filterByRange,
  groupLines,
  growth,
  hppTotals,
  isCancel,
  isReturn,
  summarize,
} from '../utils/metrics.js';
import {
  formatDate,
  formatDateRange,
  formatNumber,
  formatPercent,
  formatRupiah,
} from '../utils/format.js';

const sizeOrder = [
  'S',
  'M',
  'L',
  'XL',
  'XXL',
  'XXXL',
  'XXXXL',
  'XXXXXL',
  'Kain',
  'All size',
];

const groupOptions = [
  { value: 'type', label: 'Jenis' },
  { value: 'motif', label: 'Motif' },
];

function PeriodInputs({ legend, value, onChange, bounds }) {
  const { t } = useLanguage();
  const prefix = legend.replace(/\s/g, '-').toLowerCase();
  return (
    <fieldset className="gh-period-box">
      <legend className="gh-label">{legend}</legend>
      <div className="d-flex flex-wrap align-items-center gap-2">
        <input
          id={`${prefix}-from`}
          name={`${prefix}From`}
          type="date"
          className="form-control gh-input"
          aria-label={`${legend}: ${t('Mulai')}`}
          min={bounds.min}
          max={bounds.max}
          value={value.from || ''}
          onChange={(event) => onChange({ ...value, from: event.target.value })}
        />
        <span aria-hidden="true">–</span>
        <input
          id={`${prefix}-to`}
          name={`${prefix}To`}
          type="date"
          className="form-control gh-input"
          aria-label={`${legend}: ${t('Akhir')}`}
          min={bounds.min}
          max={bounds.max}
          value={value.to || ''}
          onChange={(event) => onChange({ ...value, to: event.target.value })}
        />
      </div>
    </fieldset>
  );
}

const marketingTabs = [
  { id: 'product-performance', label: 'Product Performance' },
  { id: 'channel-performance', label: 'Channel Performance' },
  { id: 'marketing-funnel', label: 'Marketing Funnel' },
  { id: 'creator-performance', label: 'Creator Performance' },
  { id: 'advertising-performance', label: 'Advertising Performance' },
  { id: 'sales-comparison', label: 'Perbandingan & Laba' },
];

function AnalyticsContent() {
  const { t } = useLanguage();
  const { notify } = useUI();
  const store = useData();
  const period = usePeriodData();
  const [activeTab, setActiveTab] = useState('product-performance');
  const [periodA, setPeriodA] = useState({
    from: period.prevRange.from,
    to: period.prevRange.to,
  });
  const [periodB, setPeriodB] = useState({
    from: period.range.from,
    to: period.range.to,
  });
  const [groupBy, setGroupBy] = useState('type');
  const [compareMetric1, setCompareMetric1] = useState('omzet');
  const [compareMetric2, setCompareMetric2] = useState('grossProfit');
  const productListReports = useMemo(() => getProductListReports(store), [store]);
  const [selectedReportId, setSelectedReportId] = useState('');
  const [selectedProductId, setSelectedProductId] = useState('ALL');
  const activeReportId =
    selectedReportId && productListReports.some((r) => r.reportId === selectedReportId)
      ? selectedReportId
      : productListReports[0]?.reportId || '';

  const productList = useMemo(
    () => getProductListData(store, activeReportId, selectedProductId),
    [store, activeReportId, selectedProductId],
  );
  const reportOptions = useMemo(
    () =>
      productListReports.map((r) => ({
        value: r.reportId,
        label: r.reportingPeriod || r.sourceFileName || r.reportId,
      })),
    [productListReports],
  );
  const productFilterOptions = useMemo(() => {
    const all = productList?.allProducts || [];
    const sorted = [...all]
      .filter((p) => p.productId)
      .sort((a, b) => (b.gmv || 0) - (a.gmv || 0));
    const shortenOption = (name = '') =>
      name.length > 46 ? `${name.slice(0, 43)}...` : name;
    return [
      { value: 'ALL', label: `Semua produk (${all.length})` },
      ...sorted.map((p) => ({
        value: p.productId,
        label: shortenOption(p.name),
      })),
    ];
  }, [productList?.allProducts]);
  const activeProductId =
    selectedProductId !== 'ALL' &&
    productFilterOptions.some((o) => o.value === selectedProductId)
      ? selectedProductId
      : 'ALL';
  const isProductListTab = [
    'product-performance',
    'channel-performance',
    'marketing-funnel',
    'creator-performance',
    'advertising-performance',
  ].includes(activeTab);
  const attribution = useMemo(() => buildOrderAttribution(period.lines), [period.lines]);
  const advertising = useMemo(
    () => getAdvertisingMetrics(store, activeReportId),
    [store, activeReportId],
  );

  const linesA = useMemo(
    () => filterByRange(store.orders, periodA.from, periodA.to),
    [store.orders, periodA],
  );
  const linesB = useMemo(
    () => filterByRange(store.orders, periodB.from, periodB.to),
    [store.orders, periodB],
  );
  const summaryA = useMemo(() => summarize(linesA), [linesA]);
  const summaryB = useMemo(() => summarize(linesB), [linesB]);
  const isValidPeriod =
    periodA.from &&
    periodA.to &&
    periodB.from &&
    periodB.to &&
    periodA.from <= periodA.to &&
    periodB.from <= periodB.to;
  const pnlA = useMemo(
    () =>
      periodA.from && periodA.to && periodA.from <= periodA.to
        ? buildPnl(store, periodA.from, periodA.to)
        : null,
    [store, periodA],
  );
  const pnlB = useMemo(
    () =>
      periodB.from && periodB.to && periodB.from <= periodB.to
        ? buildPnl(store, periodB.from, periodB.to)
        : null,
    [store, periodB],
  );
  const seriesA = useMemo(
    () =>
      periodA.from && periodA.to && periodA.from <= periodA.to
        ? dailySeries(linesA, periodA.from, periodA.to)
        : [],
    [linesA, periodA],
  );
  const seriesB = useMemo(
    () =>
      periodB.from && periodB.to && periodB.from <= periodB.to
        ? dailySeries(linesB, periodB.from, periodB.to)
        : [],
    [linesB, periodB],
  );
  const hppByDateA = useMemo(
    () => hppTotals(linesA, store.productMap, store.productCategories).byDate,
    [linesA, store.productMap, store.productCategories],
  );
  const hppByDateB = useMemo(
    () => hppTotals(linesB, store.productMap, store.productCategories).byDate,
    [linesB, store.productMap, store.productCategories],
  );
  const profitData = useMemo(
    () =>
      periodB.from && periodB.to && periodB.from <= periodB.to
        ? dailyProfit(store, periodB.from, periodB.to)
        : [],
    [store, periodB],
  );
  const profitSeriesA = useMemo(
    () =>
      periodA.from && periodA.to && periodA.from <= periodA.to
        ? dailyProfit(store, periodA.from, periodA.to)
        : [],
    [store, periodA],
  );
  const profitMapA = useMemo(
    () => Object.fromEntries(profitSeriesA.map((day) => [day.date, day.profit])),
    [profitSeriesA],
  );
  const profitMapB = useMemo(
    () => Object.fromEntries(profitData.map((day) => [day.date, day.profit])),
    [profitData],
  );

  // Metrik yang bisa dipilih untuk grafik perbandingan antarperiode.
  const compareMetricOptions = [
    { value: 'omzet', label: t('Omzet'), type: 'money' },
    { value: 'revenue', label: 'Revenue', type: 'money' },
    { value: 'hpp', label: t('HPP'), type: 'money' },
    { value: 'grossProfit', label: t('GPM (laba kotor)'), type: 'money' },
    { value: 'fees', label: t('Total fee platform'), type: 'money' },
    { value: 'netProfit', label: t('Laba bersih'), type: 'money' },
    { value: 'orders', label: t('Jumlah order'), type: 'number' },
    { value: 'units', label: t('Unit terjual'), type: 'number' },
  ];

  const metricValue = (metricId, day, hppMap, profitMap) => {
    if (!day) {
      return null;
    }
    const values = {
      omzet: day.omzet,
      revenue: day.revenue,
      hpp: hppMap[day.date] || 0,
      grossProfit: day.revenue - (hppMap[day.date] || 0),
      fees: day.fees,
      netProfit: profitMap[day.date] || 0,
      orders: day.orders,
      units: day.units,
    };
    return values[metricId] ?? 0;
  };

  const buildCompareSeries = (metricId, series, hppMap, profitMap) =>
    series.map((day) => ({
      label: formatDate(day.date, false),
      current: Math.round(metricValue(metricId, day, hppMap, profitMap)),
    }));

  const metricMeta = (metricId) =>
    compareMetricOptions.find((item) => item.value === metricId) ||
    compareMetricOptions[0];
  const compareSubtitleLabels = {
    omzet: 'Omzet harian',
    revenue: 'Revenue harian',
    hpp: 'HPP harian',
    grossProfit: 'Revenue dikurangi HPP',
    fees: 'Total fee platform harian',
    netProfit: 'Laba bersih harian',
    orders: 'Jumlah order harian',
    units: 'Unit terjual harian',
  };
  const compareSubtitle = (metricId) =>
    t('{label} · {current} dan {previous}', {
      label: t(compareSubtitleLabels[metricId] || compareSubtitleLabels.omzet),
      current: formatDateRange(periodB.from, periodB.to),
      previous: formatDateRange(periodA.from, periodA.to),
    });
  const compareOptions = compareMetricOptions.map(({ value, label }) => ({
    value,
    label,
  }));
  const chart1A = buildCompareSeries(compareMetric1, seriesA, hppByDateA, profitMapA);
  const chart1B = buildCompareSeries(compareMetric1, seriesB, hppByDateB, profitMapB);
  const chart2A = buildCompareSeries(compareMetric2, seriesA, hppByDateA, profitMapA);
  const chart2B = buildCompareSeries(compareMetric2, seriesB, hppByDateB, profitMapB);

  const groupKey = groupBy === 'type' ? (line) => line.type : (line) => line.motif;
  const totalsA = Object.fromEntries(
    groupLines(linesA, groupKey).map((item) => [item.name, item.revenue]),
  );
  const totalsB = Object.fromEntries(
    groupLines(linesB, groupKey).map((item) => [item.name, item.revenue]),
  );
  const groupNames = [...new Set([...Object.keys(totalsA), ...Object.keys(totalsB)])];
  const compareData = groupNames
    .map((name) => ({
      name,
      a: Math.round(totalsA[name] || 0),
      b: Math.round(totalsB[name] || 0),
    }))
    .sort((x, y) => y.b - x.b)
    .slice(0, 7);

  const lossDays = profitData.filter((item) => item.profit < 0).length;
  const sizes = groupLines(linesB, (line) => line.size).sort(
    (x, y) => sizeOrder.indexOf(x.name) - sizeOrder.indexOf(y.name),
  );
  const provinces = groupLines(linesB, (line) => line.province).slice(0, 7);
  const channels = groupLines(linesB, (line) => line.channel);

  // Pembatalan periode B dihitung per Order ID dari baris pesanan batal di periode
  // tersebut (tanggal pesanan, sama dengan metrik lain di halaman ini), lalu
  // dilengkapi pembatal dan alasannya. Baris pesanan tanpa info pembatalan
  // tetap dihitung ke kategori "Tidak tercatat" agar totalnya cocok.
  const cancelOrders = useMemo(() => {
    const map = new Map();
    linesB.forEach((line) => {
      if (!isCancel(line)) {
        return;
      }
      const order = map.get(line.orderId) || { cancelBy: '', reason: '', net: 0 };
      if (!order.cancelBy && line.cancelBy) {
        order.cancelBy = line.cancelBy;
      }
      if (!order.reason && line.cancelReason) {
        order.reason = line.cancelReason;
      }
      order.net +=
        (Number(line.gross) || 0) - (Number(line.sellerDiscount ?? line.discount ?? 0) || 0);
      map.set(line.orderId, order);
    });
    return [...map.values()];
  }, [linesB]);
  const cancelByRows = useMemo(() => {
    const map = new Map();
    cancelOrders.forEach((order) => {
      const key = order.cancelBy || 'Tidak tercatat';
      map.set(key, (map.get(key) || 0) + 1);
    });
    return [...map.entries()]
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [cancelOrders]);
  const cancelReasonRows = useMemo(() => {
    const map = new Map();
    cancelOrders.forEach((order) => {
      const key = order.reason || 'Tidak tercatat';
      map.set(key, (map.get(key) || 0) + 1);
    });
    return [...map.entries()]
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);
  }, [cancelOrders]);
  const returnOrderCount = useMemo(
    () => new Set(linesB.filter(isReturn).map((line) => line.orderId)).size,
    [linesB],
  );
  const cancelValue = cancelOrders.reduce((sum, order) => sum + order.net, 0);

  const marketingA = pnlA?.marketing.total || 0;
  const marketingB = pnlB?.marketing.total || 0;
  const hppTotalA = pnlA?.hpp.total || 0;
  const hppTotalB = pnlB?.hpp.total || 0;
  const grossProfitA = pnlA?.grossProfit || 0;
  const grossProfitB = pnlB?.grossProfit || 0;
  const costPerA = summaryA.units ? marketingA / summaryA.units : 0;
  const costPerB = summaryB.units ? marketingB / summaryB.units : 0;
  const revenuePerA = summaryA.units ? summaryA.revenue / summaryA.units : 0;
  const revenuePerB = summaryB.units ? summaryB.revenue / summaryB.units : 0;
  const netPerA = summaryA.units ? (grossProfitA - marketingA) / summaryA.units : 0;
  const netPerB = summaryB.units ? (grossProfitB - marketingB) / summaryB.units : 0;

  const metricRows = [
    { label: t('Omzet'), a: summaryA.omzet, b: summaryB.omzet, format: formatRupiah },
    { label: 'Revenue', a: summaryA.revenue, b: summaryB.revenue, format: formatRupiah },
    { label: t('HPP'), a: hppTotalA, b: hppTotalB, format: formatRupiah },
    {
      label: t('GPM (laba kotor)'),
      a: grossProfitA,
      b: grossProfitB,
      format: formatRupiah,
    },
    {
      label: t('Margin kotor'),
      a: summaryA.revenue ? grossProfitA / summaryA.revenue : null,
      b: summaryB.revenue ? grossProfitB / summaryB.revenue : null,
      format: formatPercent,
    },
    {
      label: t('Total fee platform'),
      a: pnlA?.fees.total || 0,
      b: pnlB?.fees.total || 0,
      format: formatRupiah,
    },
    {
      label: t('Jumlah order'),
      a: summaryA.orders,
      b: summaryB.orders,
      format: formatNumber,
    },
    {
      label: t('Unit terjual'),
      a: summaryA.units,
      b: summaryB.units,
      format: formatNumber,
    },
    {
      label: t('Revenue per pcs'),
      a: summaryA.revenuePerPcs,
      b: summaryB.revenuePerPcs,
      format: formatRupiah,
    },
    {
      label: t('Nilai rata-rata order'),
      a: summaryA.aov,
      b: summaryB.aov,
      format: formatRupiah,
    },
    { label: 'Cost/Product', a: costPerA, b: costPerB, format: formatRupiah },
    {
      label: 'Revenue/Product',
      a: revenuePerA,
      b: revenuePerB,
      format: formatRupiah,
    },
    { label: 'Net Profit/Product', a: netPerA, b: netPerB, format: formatRupiah },
  ];

  const handleExport = async () => {
    try {
      const { exportCsv } = await import('../utils/export.js');
      const rows = metricRows.map((row) => ({
        [t('Metrik')]: row.label,
        [`A (${formatDateRange(periodA.from, periodA.to)})`]: row.format(row.a),
        [`B (${formatDateRange(periodB.from, periodB.to)})`]: row.format(row.b),
        [t('Selisih')]: row.format(row.b - row.a),
        [t('Perubahan')]:
          growth(row.b, row.a) === null ? '-' : formatPercent(growth(row.b, row.a)),
      }));
      exportCsv(rows, 'analitik-gupala.csv');
      notify('success', t('Ekspor analitik berhasil'));
    } catch (error) {
      notify('danger', t('Ekspor gagal'), t(error.message));
    }
  };

  const profitSubtitle =
    lossDays > 0
      ? t('{days} hari rugi — biasanya karena pengeluaran besar atau iklan tinggi', {
          days: lossDays,
        })
      : t('Setelah HPP, biaya platform, iklan, dan pengeluaran');

  return (
    <>
      <nav aria-label={t('Tab Analitik Pemasaran')} className="gh-scroll-x mb-4">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
          <ul className="nav flex-wrap gap-2" role="tablist">
            {marketingTabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <li key={tab.id} className="nav-item" role="presentation">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    className={`gh-tab-link ${isActive ? 'active' : ''}`}
                    onClick={() => setActiveTab(tab.id)}
                  >
                    {t(tab.label)}
                  </button>
                </li>
              );
            })}
          </ul>
          {isProductListTab && reportOptions.length > 0 && (
            <div className="d-flex flex-wrap align-items-center gap-2">
              <FilterSelect
                legend={t('Periode Laporan')}
                name="pl-report-horizon"
                value={activeReportId}
                options={reportOptions}
                onChange={(nextId) => {
                  setSelectedReportId(nextId);
                  setSelectedProductId('ALL');
                }}
              />
              {productFilterOptions.length > 1 && (
                <FilterSelect
                  legend={t('Filter Produk')}
                  name="pl-product-filter"
                  value={activeProductId}
                  options={productFilterOptions}
                  onChange={setSelectedProductId}
                />
              )}
            </div>
          )}
        </div>
      </nav>

      {isProductListTab && productList?.selectedProduct && (
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3 px-3 py-2 rounded-3 border bg-white">
          <div className="small">
            <span className="text-muted-gh me-1">Filter produk aktif:</span>
            <strong>{productList.selectedProduct.name}</strong>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary"
            onClick={() => setSelectedProductId('ALL')}
          >
            Tampilkan semua produk
          </button>
        </div>
      )}

      {activeTab === 'product-performance' && (
        <ProductPerformanceTab productList={productList} />
      )}
      {activeTab === 'channel-performance' && (
        <ChannelPerformanceTab productList={productList} attribution={attribution} />
      )}
      {activeTab === 'marketing-funnel' && (
        <MarketingFunnelTab productList={productList} />
      )}
      {activeTab === 'creator-performance' && (
        <CreatorPerformanceTab productList={productList} attribution={attribution} />
      )}
      {activeTab === 'advertising-performance' && (
        <AdvertisingPerformanceTab
          advertising={advertising}
          selectedProductName={productList?.selectedProduct?.name}
        />
      )}

      {activeTab === 'sales-comparison' && (
        <>
          <SectionCard
            id="compare"
            className="mb-4"
            title={t('Perbandingan antarperiode')}
            subtitle={t('Pilih dua periode untuk melihat selisih dan persentase')}
            action={
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary gh-icon-text"
                onClick={handleExport}
                disabled={!isValidPeriod}
              >
                <Icon name="download" size={16} /> {t('Ekspor analitik')}
              </button>
            }
          >
            <div className="row g-3 mb-3">
              <div className="col-lg-6">
                <PeriodInputs
                  legend={t('Periode A')}
                  value={periodA}
                  onChange={setPeriodA}
                  bounds={store.bounds}
                />
              </div>
              <div className="col-lg-6">
                <PeriodInputs
                  legend={t('Periode B')}
                  value={periodB}
                  onChange={setPeriodB}
                  bounds={store.bounds}
                />
              </div>
            </div>
            {isValidPeriod ? (
              <div
                className="table-responsive gh-scroll"
                tabIndex={0}
                role="region"
                aria-label={t('Perbandingan metrik periode A dan B')}
              >
                <table className="table gh-table mb-0">
                  <caption className="visually-hidden">
                    {t('Perbandingan metrik periode A dan B')}
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">
                        {t('Metrik')}
                        <InfoTip text={getFeatureHelp(t('Metrik'))} />
                      </th>
                      <th scope="col" className="text-end">
                        {t('Periode A')}
                        <InfoTip text={getFeatureHelp(t('Periode A'))} align="end" />
                      </th>
                      <th scope="col" className="text-end">
                        {t('Periode B')}
                        <InfoTip text={getFeatureHelp(t('Periode B'))} align="end" />
                      </th>
                      <th scope="col" className="text-end">
                        {t('Selisih')}
                        <InfoTip text={getFeatureHelp(t('Selisih'))} align="end" />
                      </th>
                      <th scope="col" className="text-end">
                        {t('Perubahan')}
                        <InfoTip text={getFeatureHelp(t('Perubahan'))} align="end" />
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {metricRows.map((row) => (
                      <tr key={row.label}>
                        <th scope="row">{row.label}</th>
                        <td className="text-end">{row.format(row.a)}</td>
                        <td className="text-end">{row.format(row.b)}</td>
                        <td className="text-end">
                          {row.b - row.a >= 0 ? '+' : '-'}
                          {row.format(Math.abs(row.b - row.a))}
                        </td>
                        <td className="text-end">
                          <DeltaBadge value={growth(row.b, row.a)} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-danger-gh mb-0" role="alert">
                {t(
                  'Lengkapi kedua periode; tanggal mulai tidak boleh setelah tanggal akhir.',
                )}
              </p>
            )}
          </SectionCard>

          <div className="row g-3 mb-4">
            <div className="col-lg-6">
              <SectionCard
                id="omzet-compare"
                className="h-100"
                title={t('Perbandingan {metric}', {
                  metric: metricMeta(compareMetric1).label,
                })}
                subtitle={compareSubtitle(compareMetric1)}
                action={
                  <FilterSelect
                    legend={t('Pilih metrik grafik')}
                    name="compare-metric-1"
                    value={compareMetric1}
                    options={compareOptions}
                    onChange={setCompareMetric1}
                  />
                }
              >
                <div className="d-grid gap-3">
                  <div>
                    <h3 className="gh-label mb-1">
                      {t('Periode A')} · {formatDateRange(periodA.from, periodA.to)}
                    </h3>
                    <TrendChart
                      data={chart1A}
                      height={190}
                      currentLabel={t('Periode A')}
                      showPrev={false}
                      valueType={metricMeta(compareMetric1).type}
                    />
                  </div>
                  <div>
                    <h3 className="gh-label mb-1">
                      {t('Periode B')} · {formatDateRange(periodB.from, periodB.to)}
                    </h3>
                    <TrendChart
                      data={chart1B}
                      height={190}
                      currentLabel={t('Periode B')}
                      showPrev={false}
                      valueType={metricMeta(compareMetric1).type}
                    />
                  </div>
                </div>
              </SectionCard>
            </div>
            <div className="col-lg-6">
              <SectionCard
                id="gross-compare"
                className="h-100"
                title={t('Perbandingan {metric}', {
                  metric: metricMeta(compareMetric2).label,
                })}
                subtitle={compareSubtitle(compareMetric2)}
                action={
                  <FilterSelect
                    legend={t('Pilih metrik grafik')}
                    name="compare-metric-2"
                    value={compareMetric2}
                    options={compareOptions}
                    onChange={setCompareMetric2}
                  />
                }
              >
                <div className="d-grid gap-3">
                  <div>
                    <h3 className="gh-label mb-1">
                      {t('Periode A')} · {formatDateRange(periodA.from, periodA.to)}
                    </h3>
                    <TrendChart
                      data={chart2A}
                      height={190}
                      currentLabel={t('Periode A')}
                      showPrev={false}
                      valueType={metricMeta(compareMetric2).type}
                    />
                  </div>
                  <div>
                    <h3 className="gh-label mb-1">
                      {t('Periode B')} · {formatDateRange(periodB.from, periodB.to)}
                    </h3>
                    <TrendChart
                      data={chart2B}
                      height={190}
                      currentLabel={t('Periode B')}
                      showPrev={false}
                      valueType={metricMeta(compareMetric2).type}
                    />
                  </div>
                </div>
              </SectionCard>
            </div>
          </div>

          <div className="row g-3 mb-4">
            <div className="col-lg-7">
              <SectionCard
                id="groups"
                title={t('Revenue per kelompok')}
                subtitle={t('Periode A dibanding periode B')}
                action={
                  <FilterSelect
                    legend={t('Kelompokkan berdasarkan')}
                    name="group-by"
                    value={groupBy}
                    options={groupOptions}
                    onChange={setGroupBy}
                  />
                }
              >
                <CompareBars
                  data={compareData}
                  label={t('Revenue per kelompok produk')}
                  aLabel={t('Periode A')}
                  bLabel={t('Periode B')}
                />
              </SectionCard>
            </div>
            <div className="col-lg-5">
              <SectionCard
                id="sizes"
                title={t('Penjualan per ukuran')}
                subtitle={t('Unit terjual · {range}', {
                  range: formatDateRange(periodB.from, periodB.to),
                })}
              >
                <HBars
                  data={sizes}
                  valueKey="units"
                  money={false}
                  label={t('Unit terjual per ukuran')}
                />
              </SectionCard>
            </div>
          </div>

          <SectionCard
            id="profit"
            className="mb-4"
            title={t('Laba bersih harian')}
            subtitle={profitSubtitle}
          >
            <ProfitBars data={profitData} label={t('Laba bersih')} />
          </SectionCard>

          <div className="row g-3">
            <div className="col-lg-6">
              <SectionCard
                id="provinces"
                title={t('Provinsi teratas')}
                subtitle={t('Berdasarkan revenue')}
              >
                <HBars data={provinces} label={t('Revenue per provinsi')} />
              </SectionCard>
            </div>
            <div className="col-lg-6">
              <SectionCard
                id="channels"
                title={t('Kanal penjualan')}
                subtitle={t('Asal pesanan di TikTok Shop')}
              >
                <HBars data={channels} label={t('Revenue per kanal')} />
              </SectionCard>
            </div>
          </div>

          <div className="row g-3 mt-1">
            <div className="col-lg-6">
              <SectionCard
                id="cancel-by"
                title={t('Pembatalan per pembatal')}
                subtitle={t(
                  '{orders} order dibatalkan ({value}) · {returns} order retur',
                  {
                    orders: formatNumber(cancelOrders.length),
                    value: formatRupiah(cancelValue),
                    returns: formatNumber(returnOrderCount),
                  },
                )}
              >
                <HBars
                  data={cancelByRows}
                  valueKey="value"
                  money={false}
                  height={220}
                  label={t('Jumlah order dibatalkan per pembatal')}
                />
              </SectionCard>
            </div>
            <div className="col-lg-6">
              <SectionCard
                id="cancel-reason"
                title={t('Alasan pembatalan terbanyak')}
                subtitle={t('Delapan alasan teratas · {range}', {
                  range: formatDateRange(periodB.from, periodB.to),
                })}
              >
                <HBars
                  data={cancelReasonRows}
                  valueKey="value"
                  money={false}
                  height={260}
                  label={t('Jumlah order per alasan pembatalan')}
                />
              </SectionCard>
            </div>
          </div>
        </>
      )}
    </>
  );
}

export default function AnalyticsPage() {
  const { t } = useLanguage();
  const { range } = useData();
  useDocumentTitle(t('Analitik'));
  return (
    <>
      <PageHeader
        title={t('Analitik')}
        description={t('Temukan pola penjualan dan peluang pertumbuhan bisnis.')}
      />
      <NoDataGuard>
        <AnalyticsContent key={`${range.from}-${range.to}`} />
      </NoDataGuard>
    </>
  );
}
