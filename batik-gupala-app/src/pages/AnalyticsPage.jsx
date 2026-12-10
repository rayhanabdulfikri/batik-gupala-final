import { useMemo, useState } from 'react';
import DeltaBadge from '../components/DeltaBadge.jsx';
import FilterSelect from '../components/FilterSelect.jsx';
import Icon from '../components/Icons.jsx';
import NoDataGuard from '../components/NoDataGuard.jsx';
import PageHeader from '../components/PageHeader.jsx';
import SectionCard from '../components/SectionCard.jsx';
import { CompareBars, HBars, ProfitBars } from '../components/Charts.jsx';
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
import {
  buildOrderAttribution,
  getAdvertisingAvailability,
  getProductListData,
  getProductListReports,
} from '../utils/marketing.js';
import {
  dailyProfit,
  filterByRange,
  groupLines,
  growth,
  summarize,
} from '../utils/metrics.js';
import {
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
  const advertising = useMemo(() => getAdvertisingAvailability(store), [store]);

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

  const profitData = useMemo(
    () => dailyProfit(store, period.range.from, period.range.to, period.range.days),
    [store, period.range],
  );
  const lossDays = profitData.filter((item) => item.profit < 0).length;
  const sizes = groupLines(period.lines, (line) => line.size).sort(
    (x, y) => sizeOrder.indexOf(x.name) - sizeOrder.indexOf(y.name),
  );
  const provinces = groupLines(period.lines, (line) => line.province).slice(0, 7);
  const channels = groupLines(period.lines, (line) => line.channel);

  const metricRows = [
    { label: 'Revenue', a: summaryA.revenue, b: summaryB.revenue, format: formatRupiah },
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
                  <th scope="col">{t('Metrik')}</th>
                  <th scope="col" className="text-end">
                    {t('Periode A')}
                  </th>
                  <th scope="col" className="text-end">
                    {t('Periode B')}
                  </th>
                  <th scope="col" className="text-end">
                    {t('Selisih')}
                  </th>
                  <th scope="col" className="text-end">
                    {t('Perubahan')}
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
              range: formatDateRange(period.range.from, period.range.to),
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
