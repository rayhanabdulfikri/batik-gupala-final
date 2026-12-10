import { useMemo, useState } from 'react';
import DataTable from '../DataTable.jsx';
import EmptyState from '../EmptyState.jsx';
import FilterSelect from '../FilterSelect.jsx';
import SectionCard from '../SectionCard.jsx';
import StatCard from '../StatCard.jsx';
import StatusBadge from '../StatusBadge.jsx';
import { COLORS, HBars } from '../Charts.jsx';
import { useLanguage } from '../../contexts/LanguageContext.jsx';
import { formatNumber, formatRupiah } from '../../utils/format.js';

const sortOptions = [
  { value: 'gmv', label: 'Urutkan: GMV tertinggi' },
  { value: 'unitsSold', label: 'Urutkan: Produk terjual tertinggi' },
  { value: 'skuOrders', label: 'Urutkan: Pesanan SKU tertinggi' },
  { value: 'orders', label: 'Urutkan: Pesanan tertinggi' },
  { value: 'aov', label: 'Urutkan: AOV tertinggi' },
  { value: 'refund', label: 'Urutkan: Pengembalian dana tertinggi' },
];

const shortLabel = (name = '') => {
  const words = String(name).trim().split(/\s+/).filter(Boolean);
  if (words.length <= 3) {
    return words.join(' ');
  }
  return `${words.slice(0, 3).join(' ')}...`;
};

const qualityTone = {
  OK: 'success',
  INFO: 'neutral',
  PERIKSA: 'warning',
};

export default function ProductPerformanceTab({ productList }) {
  const { t } = useLanguage();
  const [sortBy, setSortBy] = useState('gmv');
  const [query, setQuery] = useState('');

  const products = useMemo(() => productList?.products || [], [productList]);

  const filteredAndSorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? products.filter(
          (p) =>
            (p.name || '').toLowerCase().includes(q) ||
            (p.productId || '').toLowerCase().includes(q),
        )
      : products;
    return [...list].sort((a, b) => (b[sortBy] || 0) - (a[sortBy] || 0));
  }, [products, sortBy, query]);

  if (!productList) {
    return (
      <SectionCard
        id="pl-product-empty"
        title={t('Performa Produk (Product List)')}
        subtitle={t('Sumber agregat periode pelaporan TikTok Shop (product_list_*.xlsx)')}
      >
        <EmptyState
          icon="products"
          title={t('Data Product List belum tersedia')}
          text={t(
            'Unggah laporan agregat Product List di menu Impor Data untuk menampilkan ringkasan KPI, grafik Top 10 produk, dan tabel peringkat tanpa data simulasi.',
          )}
        />
      </SectionCard>
    );
  }

  const summary = productList.summary || {
    uniqueProducts: products.length,
    totalGmv: products.reduce((s, p) => s + (p.gmv || 0), 0),
    totalUnits: products.reduce((s, p) => s + (p.unitsSold || 0), 0),
    totalSkuOrders: products.reduce((s, p) => s + (p.skuOrders || 0), 0),
    totalProductOrders: products.reduce((s, p) => s + (p.orders || 0), 0),
    totalRefund: products.reduce((s, p) => s + (p.refund || 0), 0),
    reportDays: productList.reportDays ?? null,
  };

  const buildTop10 = (field) =>
    [...products]
      .filter((p) => (p[field] || 0) > 0)
      .sort((a, b) => (b[field] || 0) - (a[field] || 0))
      .slice(0, 10)
      .map((p) => ({
        name: shortLabel(p.name),
        fullName: p.name,
        value: p[field] || 0,
      }));

  const topByGmv = buildTop10('gmv');
  const topByUnits = buildTop10('unitsSold');
  const topBySkuOrders = buildTop10('skuOrders');
  const topByRefund = buildTop10('refund');

  const columns = [
    {
      key: 'name',
      header: 'Nama Produk',
      render: (row) => <span className="gh-clamp fw-semibold">{row.name}</span>,
    },
    {
      key: 'productId',
      header: 'ID Produk',
      hideOnMobile: true,
      render: (row) => <span className="gh-mono">{row.productId || '-'}</span>,
    },
    {
      key: 'gmv',
      header: 'GMV',
      align: 'end',
      render: (row) => formatRupiah(row.gmv || 0),
    },
    {
      key: 'skuOrders',
      header: 'Pesanan SKU',
      align: 'end',
      render: (row) => formatNumber(row.skuOrders || 0),
    },
    {
      key: 'orders',
      header: 'Pesanan',
      align: 'end',
      hideOnMobile: true,
      render: (row) => formatNumber(row.orders || 0),
    },
    {
      key: 'unitsSold',
      header: 'Produk Terjual',
      align: 'end',
      render: (row) => formatNumber(row.unitsSold || 0),
    },
    {
      key: 'aov',
      header: 'AOV',
      align: 'end',
      hideOnMobile: true,
      render: (row) => formatRupiah(row.aov || 0),
    },
    {
      key: 'refund',
      header: 'Refund',
      align: 'end',
      hideOnMobile: true,
      render: (row) => formatRupiah(row.refund || 0),
    },
    {
      key: 'classification',
      header: 'Rentang GMV',
      hideOnMobile: true,
      render: (row) => (
        <StatusBadge tone={(row.gmv || 0) > 0 ? 'gold' : 'neutral'}>
          {row.classification || '-'}
        </StatusBadge>
      ),
    },
  ];

  const qualityRows = productList.qualityChecks || [];
  const qualityColumns = [
    { key: 'check', header: 'Pemeriksaan', render: (r) => <strong>{r.check}</strong> },
    {
      key: 'result',
      header: 'Hasil',
      align: 'end',
      render: (r) => formatNumber(r.result),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <StatusBadge tone={qualityTone[r.status] || 'neutral'}>{r.status}</StatusBadge>
      ),
    },
    { key: 'note', header: 'Interpretasi' },
  ];

  return (
    <>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <div className="d-flex flex-wrap align-items-center gap-2">
          {productList.reportingPeriod && (
            <span className="gh-badge gh-badge-gold">
              Periode laporan: {productList.reportingPeriod}
            </span>
          )}
          {summary.reportDays !== null && (
            <span className="gh-badge gh-badge-neutral">
              Jangkauan: {formatNumber(summary.reportDays)} hari kalender
            </span>
          )}
        </div>
        <span className="gh-text-micro text-muted-gh">
          {t('Data agregat satu periode laporan · bukan deret waktu harian')}
        </span>
      </div>

      {/* 01_ringkasan_kpi */}
      <div className="row g-3 mb-4">
        <div className="col-12 col-sm-6 col-xl-4">
          <StatCard
            label="Jumlah Produk"
            value={formatNumber(summary.uniqueProducts)}
            hint="Produk unik dalam report"
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-4">
          <StatCard
            label="GMV Produk"
            value={formatRupiah(summary.totalGmv)}
            hint="Metrik marketplace, bukan otomatis settlement"
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-4">
          <StatCard
            label="Produk Terjual"
            value={formatNumber(summary.totalUnits)}
            hint="Total unit terjual"
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-4">
          <StatCard
            label="Pesanan SKU"
            value={formatNumber(summary.totalSkuOrders)}
            hint="Agregat grain SKU"
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-4">
          <StatCard
            label="Pesanan (laporan produk)"
            value={formatNumber(summary.totalProductOrders)}
            hint="Agregat per produk, bukan Order ID unik"
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-4">
          <StatCard
            label="Pengembalian Dana"
            value={formatRupiah(summary.totalRefund)}
            hint="Disajikan terpisah dari GMV"
          />
        </div>
      </div>

      {/* 03_top10_gmv, 04_top10_unit_terjual, 05_top10_pesanan_sku, 10_top10_refund */}
      <div className="row g-3 mb-4">
        <div className="col-lg-6">
          <SectionCard
            id="top-gmv"
            className="h-100"
            title="Top 10 Produk berdasarkan GMV"
            subtitle={`Periode: ${productList.reportingPeriod || '-'}`}
          >
            <HBars
              data={topByGmv}
              valueKey="value"
              label="GMV"
              money
              barColor={COLORS.gold}
              height={320}
            />
          </SectionCard>
        </div>
        <div className="col-lg-6">
          <SectionCard
            id="top-units"
            className="h-100"
            title="Top 10 Produk berdasarkan Unit Terjual"
            subtitle={`Periode: ${productList.reportingPeriod || '-'}`}
          >
            <HBars
              data={topByUnits}
              valueKey="value"
              label="Produk Terjual"
              money={false}
              barColor={COLORS.gold}
              valueFormatter={(v) => formatNumber(v)}
              height={300}
            />
          </SectionCard>
        </div>
        <div className="col-lg-6">
          <SectionCard
            id="top-sku-orders"
            className="h-100"
            title="Top 10 Produk berdasarkan Pesanan SKU"
            subtitle="Grain pesanan SKU, bukan unique Order ID marketplace"
          >
            <HBars
              data={topBySkuOrders}
              valueKey="value"
              label="Pesanan SKU"
              money={false}
              barColor={COLORS.gold}
              valueFormatter={(v) => formatNumber(v)}
              height={300}
            />
          </SectionCard>
        </div>
        <div className="col-lg-6">
          <SectionCard
            id="top-refund"
            className="h-100"
            title="Top 10 Produk berdasarkan Pengembalian Dana"
            subtitle="Disajikan terpisah dari GMV sesuai aturan bisnis"
          >
            <HBars
              data={topByRefund}
              valueKey="value"
              label="Pengembalian Dana"
              money
              barColor={COLORS.danger}
              height={320}
            />
          </SectionCard>
        </div>
      </div>

      <SectionCard
        id="product-ranking"
        className="mb-4"
        flush
        title={t('Peringkat Produk')}
        subtitle={t('{count} produk pada periode pelaporan', {
          count: formatNumber(filteredAndSorted.length),
        })}
        action={
          <div className="d-flex flex-wrap gap-2">
            <input
              type="search"
              className="form-control form-control-sm gh-input"
              placeholder={t('Cari nama / ID produk...')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label={t('Cari nama atau ID produk')}
              style={{ minWidth: 190 }}
            />
            <FilterSelect
              legend={t('Urutkan produk')}
              name="pl-product-sort"
              value={sortBy}
              options={sortOptions}
              onChange={setSortBy}
            />
          </div>
        }
      >
        <DataTable
          caption={t('Peringkat produk berdasarkan Product List')}
          columns={columns}
          rows={filteredAndSorted}
          rowKey="productId"
          pageSize={10}
        />
      </SectionCard>

      {qualityRows.length > 0 && (
        <SectionCard
          id="pl-quality-checks"
          flush
          title="Pemeriksaan Kualitas Data (Product List)"
          subtitle="Rekonsiliasi D = E + H + K + R dan validasi struktur sumber"
        >
          <DataTable
            caption="Hasil pemeriksaan kualitas data Product List"
            columns={qualityColumns}
            rows={qualityRows}
            rowKey="id"
            pageSize={10}
          />
        </SectionCard>
      )}
    </>
  );
}
