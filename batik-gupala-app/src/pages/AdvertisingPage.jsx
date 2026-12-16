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
import MultiFilter from '../components/MultiFilter.jsx';
import SectionCard from '../components/SectionCard.jsx';
import StatCard from '../components/StatCard.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import TableToolbar from '../components/TableToolbar.jsx';
import { COLORS } from '../components/Charts.jsx';
import { useData } from '../contexts/DataContext.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import { useUI } from '../contexts/UIContext.jsx';
import useDebounce from '../hooks/useDebounce.js';
import { getAdvertisingCoverage } from '../utils/marketing.js';
import {
  eachDay,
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

export function AdvertisingContent() {
  const { t } = useLanguage();
  const { notify } = useUI();
  const { marketingInvoices, productListReports } = useData();
  const coverage = useMemo(
    () => getAdvertisingCoverage({ marketingInvoices, productListReports }),
    [marketingInvoices, productListReports],
  );

  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounce(query, 200).trim().toLowerCase();
  const [filters, setFilters] = useState({
    issueDate: { min: '', max: '' },
    status: 'all',
    paymentStatus: 'all',
    sort: 'date-desc',
  });

  const effectiveFrom = filters.issueDate.min || coverage.invoiceFrom;
  const effectiveTo = filters.issueDate.max || coverage.invoiceTo;

  const invoicesInRange = useMemo(() => {
    if (!marketingInvoices || marketingInvoices.length === 0) {
      return [];
    }
    return marketingInvoices.filter(
      (invoice) =>
        (!effectiveFrom || invoice.date >= effectiveFrom) &&
        (!effectiveTo || invoice.date <= effectiveTo),
    );
  }, [marketingInvoices, effectiveFrom, effectiveTo]);

  const totals = useMemo(
    () =>
      invoicesInRange.reduce(
        (acc, invoice) => {
          const amountWithTax =
            Number(invoice.amountWithTax) ||
            (Number(invoice.amountNoTax) || 0) + (Number(invoice.tax) || 0);
          acc.withTax += amountWithTax;
          acc.noTax += Number(invoice.amountNoTax) || 0;
          acc.tax += Number(invoice.tax) || 0;
          acc.unpaid += Number(invoice.unpaid) || 0;
          return acc;
        },
        { withTax: 0, noTax: 0, tax: 0, unpaid: 0 },
      ),
    [invoicesInRange],
  );

  const dailyData = useMemo(() => {
    if (!effectiveFrom || !effectiveTo || effectiveFrom > effectiveTo) {
      return [];
    }
    const byDate = new Map();
    invoicesInRange.forEach((invoice) => {
      if (!invoice.date) {
        return;
      }
      const value =
        Number(invoice.amountWithTax) ||
        (Number(invoice.amountNoTax) || 0) + (Number(invoice.tax) || 0);
      byDate.set(invoice.date, (byDate.get(invoice.date) || 0) + value);
    });
    return eachDay(effectiveFrom, effectiveTo).map((date) => ({
      date,
      label: formatDate(date, false),
      spend: Math.round(byDate.get(date) || 0),
    }));
  }, [invoicesInRange, effectiveFrom, effectiveTo]);

  const statusOptions = useMemo(
    () =>
      [
        ...new Set(marketingInvoices.map((invoice) => invoice.status).filter(Boolean)),
      ].sort(),
    [marketingInvoices],
  );
  const paymentOptions = useMemo(
    () =>
      [
        ...new Set(
          marketingInvoices.map((invoice) => invoice.paymentStatus).filter(Boolean),
        ),
      ].sort(),
    [marketingInvoices],
  );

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
