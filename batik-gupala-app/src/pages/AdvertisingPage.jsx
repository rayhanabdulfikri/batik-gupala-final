import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import DataTable from '../components/DataTable.jsx';
import EmptyState from '../components/EmptyState.jsx';
import Icon from '../components/Icons.jsx';
import LoadingIndicator from '../components/LoadingIndicator.jsx';
import MultiFilter from '../components/MultiFilter.jsx';
import SectionCard from '../components/SectionCard.jsx';
import StatCard from '../components/StatCard.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import TableToolbar from '../components/TableToolbar.jsx';
import { COLORS } from '../components/Charts.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import { useUI } from '../contexts/UIContext.jsx';
import useApiQuery from '../hooks/useApiQuery.js';
import useDebounce from '../hooks/useDebounce.js';
import { fundsApi } from '../services/api.js';
import {
  formatCompactRupiah,
  formatDate,
  formatDateRange,
  formatNumber,
  formatRupiah,
} from '../utils/format.js';

const sortOptions = [
  { value: 'date-desc', label: 'Tanggal terbaru (default)' },
  { value: 'date-asc', label: 'Tanggal terlama' },
  { value: 'amount-desc', label: 'Biaya terbesar' },
];

const statusTone = (label = '') => {
  const value = label.toLowerCase();
  if (value.includes('paid') || value.includes('settled')) {
    return 'success';
  }
  if (value.includes('unpaid') || value.includes('overdue')) {
    return 'danger';
  }
  if (value.includes('pending')) {
    return 'warning';
  }
  return 'neutral';
};

function DailySpendChart({ data }) {
  const { t } = useLanguage();
  if (!data || data.length === 0) {
    return (
      <div className="gh-chart-empty" style={{ minHeight: 240 }}>
        <EmptyState
          compact
          icon="analytics"
          title={t('Belum ada invoice biaya iklan pada periode ini.')}
        />
      </div>
    );
  }
  const axisProps = {
    tick: { fontSize: 11, fill: 'var(--gh-chart-axis)' },
    tickLine: false,
    axisLine: false,
  };

  return (
    <div style={{ width: '100%', height: 260 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--gh-border)" />
          <XAxis dataKey="label" {...axisProps} minTickGap={12} />
          <YAxis
            {...axisProps}
            width={54}
            tickFormatter={(value) => formatCompactRupiah(value).replace('Rp', '')}
          />
          <Tooltip
            contentStyle={{
              borderRadius: 10,
              border: '1px solid var(--gh-border)',
              backgroundColor: 'var(--gh-surface)',
              fontSize: 12,
            }}
            formatter={(value) => [formatRupiah(value), t('Biaya iklan')]}
          />
          <Bar
            dataKey="spend"
            name={t('Biaya iklan')}
            fill={COLORS.gold}
            radius={[3, 3, 0, 0]}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// Respons GET /api/funds/ad-invoices -> bentuk yang dipakai tampilan ini.
const toInvoice = (item) => ({
  id: item.noInvoice,
  invoiceNo: item.noInvoice,
  date: item.tanggal,
  accountName: item.namaAkun,
  amountNoTax: item.tanpaPajak,
  tax: item.pajak,
  amountWithTax: item.denganPajak,
  status: item.statusInvoice,
  paymentStatus: item.statusPembayaran,
  unpaid: item.sisaTagihan,
});

export function AdvertisingContent() {
  const { t } = useLanguage();
  const { notify } = useUI();

  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounce(query, 200).trim().toLowerCase();
  const [filters, setFilters] = useState({
    issueDate: { min: '', max: '' },
    status: 'all',
    paymentStatus: 'all',
    sort: 'date-desc',
  });

  // Tanpa rentang tanggal terbit, server memakai rentang seluruh invoice.
  const ads = useApiQuery(
    () =>
      fundsApi.getAdInvoices({
        from: filters.issueDate.min,
        to: filters.issueDate.max,
      }),
    [filters.issueDate.min, filters.issueDate.max],
  );
  const data = ads.data;
  const coverage = {
    invoiceFrom: data?.cakupan.invoiceDari ?? null,
    invoiceTo: data?.cakupan.invoiceSampai ?? null,
    invoiceCount: data?.cakupan.jumlahInvoice ?? 0,
    productFrom: data?.cakupan.productListDari ?? null,
    productTo: data?.cakupan.productListSampai ?? null,
    exact: data?.cakupan.samaPersis ?? false,
  };
  const effectiveFrom = data?.periode.dari ?? null;
  const effectiveTo = data?.periode.sampai ?? null;

  const invoicesInRange = useMemo(() => (data?.invoice || []).map(toInvoice), [data]);

  const totals = {
    withTax: data?.ringkasan.denganPajak ?? 0,
    noTax: data?.ringkasan.tanpaPajak ?? 0,
    tax: data?.ringkasan.pajak ?? 0,
    unpaid: data?.ringkasan.belumDibayar ?? 0,
  };

  const dailyData = useMemo(
    () =>
      (data?.harian || []).map((day) => ({
        date: day.tanggal,
        label: formatDate(day.tanggal, false),
        spend: day.biaya,
      })),
    [data],
  );

  const statusOptions = useMemo(() => data?.opsiStatusInvoice || [], [data]);
  const paymentOptions = useMemo(() => data?.opsiStatusPembayaran || [], [data]);

  const filteredItems = useMemo(() => {
    const list = invoicesInRange
      .filter(
        (invoice) =>
          !debouncedQuery ||
          invoice.invoiceNo.toLowerCase().includes(debouncedQuery) ||
          (invoice.accountName || '').toLowerCase().includes(debouncedQuery),
      )
      .filter((invoice) => filters.status === 'all' || invoice.status === filters.status)
      .filter(
        (invoice) =>
          filters.paymentStatus === 'all' ||
          invoice.paymentStatus === filters.paymentStatus,
      );
    return [...list].sort((a, b) => {
      if (filters.sort === 'date-asc') {
        return (a.date || '').localeCompare(b.date || '');
      }
      if (filters.sort === 'amount-desc') {
        return (Number(b.amountWithTax) || 0) - (Number(a.amountWithTax) || 0);
      }
      return (b.date || '').localeCompare(a.date || '');
    });
  }, [
    invoicesInRange,
    debouncedQuery,
    filters.status,
    filters.paymentStatus,
    filters.sort,
  ]);

  const handleExport = async (type) => {
    try {
      const { exportCsv, exportXlsx } = await import('../utils/export.js');
      const rows = filteredItems.map((row) => ({
        'No. Invoice': row.invoiceNo,
        Tanggal: row.date || '-',
        Account: row.accountName || '-',
        'Biaya w/o tax': row.amountNoTax,
        Pajak: row.tax,
        'Biaya w/ tax': row.amountWithTax,
        'Invoice status': row.status || '-',
        'Payment status': row.paymentStatus || '-',
        'Unpaid amount': row.unpaid || 0,
      }));
      if (type === 'csv') {
        exportCsv(rows, 'biaya-iklan-gupala.csv');
      } else {
        exportXlsx({ 'Biaya Iklan': rows }, 'biaya-iklan-gupala.xlsx');
      }
      notify('success', t('Ekspor biaya iklan berhasil'));
    } catch (error) {
      notify('danger', t('Ekspor gagal'), t(error.message));
    }
  };

  const columns = [
    {
      key: 'invoiceNo',
      header: 'No. Invoice',
      render: (row) => <span className="gh-mono fw-semibold">{row.invoiceNo}</span>,
    },
    {
      key: 'date',
      header: 'Tanggal',
      render: (row) => formatDate(row.date),
    },
    {
      key: 'accountName',
      header: 'Account',
      hideOnMobile: true,
      render: (row) => row.accountName || '-',
    },
    {
      key: 'amountNoTax',
      header: 'Biaya w/o tax',
      align: 'end',
      hideOnMobile: true,
      render: (row) => formatRupiah(row.amountNoTax || 0),
    },
    {
      key: 'tax',
      header: 'Pajak',
      align: 'end',
      hideOnMobile: true,
      render: (row) => formatRupiah(row.tax || 0),
    },
    {
      key: 'amountWithTax',
      header: 'Biaya w/ tax',
      align: 'end',
      render: (row) => <strong>{formatRupiah(row.amountWithTax || 0)}</strong>,
    },
    {
      key: 'status',
      header: 'Invoice status',
      render: (row) => (
        <StatusBadge tone={statusTone(row.status)}>{row.status || '-'}</StatusBadge>
      ),
    },
    {
      key: 'paymentStatus',
      header: 'Payment status',
      hideOnMobile: true,
      render: (row) => (
        <StatusBadge tone={statusTone(row.paymentStatus)}>
          {row.paymentStatus || '-'}
        </StatusBadge>
      ),
    },
  ];

  const filterFields = useMemo(
    () => [
      { key: 'issueDate', label: 'Tanggal issue', type: 'range', inputType: 'date' },
      {
        key: 'status',
        label: 'Invoice status',
        type: 'select',
        options: [
          { value: 'all', label: 'Semua status' },
          ...statusOptions.map((status) => ({ value: status, label: status })),
        ],
      },
      {
        key: 'paymentStatus',
        label: 'Payment status',
        type: 'select',
        options: [
          { value: 'all', label: 'Semua payment status' },
          ...paymentOptions.map((status) => ({ value: status, label: status })),
        ],
      },
      { key: 'sort', label: 'Urutkan', type: 'select', options: sortOptions },
    ],
    [statusOptions, paymentOptions],
  );

  if (!data) {
    return ads.error ? (
      <div className="gh-result gh-result-fail" role="alert">
        <Icon name="alert" size={20} />
        <div>
          <strong className="d-block">{t('Biaya iklan tidak dapat dimuat')}</strong>
          <span>{t(ads.error.message)}</span>
        </div>
      </div>
    ) : (
      <LoadingIndicator />
    );
  }

  if (coverage.invoiceCount === 0) {
    return (
      <SectionCard id="ads-empty" title={t('Riwayat biaya iklan')}>
        <EmptyState
          icon="database"
          title={t('Belum ada invoice biaya iklan')}
          text={t(
            'Unggah file invoice TikTok Shop (Invoice No., Issue date, Invoice amount) melalui Impor Data agar riwayat biaya iklan dan metrik ROAS dapat dihitung.',
          )}
        />
      </SectionCard>
    );
  }

  return (
    <>
      {ads.error && (
        <div className="gh-result gh-result-fail mb-3" role="alert">
          <Icon name="alert" size={20} />
          <div>
            <strong className="d-block">{t('Biaya iklan tidak dapat dimuat')}</strong>
            <span>{t(ads.error.message)}</span>
          </div>
        </div>
      )}
      <div className="mb-3 px-3 py-2 rounded-3 border bg-white small text-muted-gh d-flex flex-wrap justify-content-between align-items-center gap-2">
        <div>
          <strong className="text-dark">{t('Periode biaya iklan')}:</strong>{' '}
          {formatDateRange(coverage.invoiceFrom, coverage.invoiceTo)} ·{' '}
          {formatNumber(coverage.invoiceCount)} {t('invoice')}
          {coverage.productFrom && (
            <>
              {' · '}
              <strong className="text-dark">Product List:</strong>{' '}
              {formatDateRange(coverage.productFrom, coverage.productTo)}
            </>
          )}
        </div>
        <span
          className={`gh-badge ${
            coverage.exact
              ? 'gh-badge-success'
              : coverage.productFrom
                ? 'gh-badge-gold'
                : 'gh-badge-neutral'
          }`}
        >
          {!coverage.productFrom
            ? t('Product List belum diimpor')
            : coverage.exact
              ? t('Rentang sama dengan Product List')
              : t('Rentang berbeda dengan Product List')}
        </span>
      </div>

      <div className="row g-3 mb-4">
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label={t('Total biaya iklan (w/ tax)')}
            value={formatRupiah(totals.withTax)}
            hint={formatDateRange(effectiveFrom, effectiveTo)}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label={t('Biaya tanpa pajak')}
            value={formatRupiah(totals.noTax)}
            hint={t('Invoice amount (w/o tax)')}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label={t('Pajak')}
            value={formatRupiah(totals.tax)}
            hint={t('Total tax amount')}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label={t('Jumlah invoice')}
            value={formatNumber(invoicesInRange.length)}
            hint={t('Belum dibayar: {value}', {
              value: formatRupiah(totals.unpaid),
            })}
            tone={totals.unpaid > 0 ? 'warn' : ''}
          />
        </div>
      </div>

      <SectionCard
        id="ads-daily"
        className="mb-4"
        title={t('Biaya iklan harian')}
        subtitle={t('Berdasarkan tanggal issue invoice · {range}', {
          range: formatDateRange(effectiveFrom, effectiveTo),
        })}
      >
        <DailySpendChart data={dailyData} />
      </SectionCard>

      <SectionCard
        id="ads-table"
        flush
        title={t('Riwayat biaya iklan')}
        subtitle={t('{count} invoice ditampilkan', {
          count: formatNumber(filteredItems.length),
        })}
        action={
          <div className="d-flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary gh-icon-text"
              onClick={() => handleExport('csv')}
              disabled={filteredItems.length === 0}
            >
              <Icon name="download" size={15} /> CSV
            </button>
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary gh-icon-text"
              onClick={() => handleExport('xlsx')}
              disabled={filteredItems.length === 0}
            >
              <Icon name="excel" size={15} /> XLSX
            </button>
          </div>
        }
      >
        <TableToolbar
          searchId="ads-search"
          searchName="adsSearch"
          searchLabel={t('Cari nomor invoice atau account')}
          searchPlaceholder={t('Cari nomor invoice atau account...')}
          searchValue={query}
          onSearchChange={(event) => setQuery(event.target.value)}
        >
          <MultiFilter fields={filterFields} value={filters} onApply={setFilters} />
        </TableToolbar>
        <DataTable
          caption={t('Tabel riwayat invoice biaya iklan TikTok Shop')}
          columns={columns}
          rows={filteredItems}
          rowKey="id"
          pageSize={10}
          emptyTitle={t('Belum ada invoice pada periode ini')}
        />
      </SectionCard>
    </>
  );
}
