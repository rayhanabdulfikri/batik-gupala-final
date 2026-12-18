import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import DataTable from '../components/DataTable.jsx';
import EmptyState from '../components/EmptyState.jsx';
import Icon from '../components/Icons.jsx';
import LoadingIndicator from '../components/LoadingIndicator.jsx';
import ModalDialog from '../components/ModalDialog.jsx';
import MultiFilter from '../components/MultiFilter.jsx';
import SectionCard from '../components/SectionCard.jsx';
import StatCard from '../components/StatCard.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import TableToolbar from '../components/TableToolbar.jsx';
import { COLORS } from '../components/Charts.jsx';
import { useData } from '../contexts/DataContext.jsx';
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

const typeOptions = [
  { value: 'all', label: 'Semua jenis (Earnings & Withdrawal)' },
  { value: 'Earnings', label: 'Earnings (Dana masuk saldo)' },
  { value: 'Withdrawal', label: 'Withdrawal (Ditarik ke bank)' },
];

const sortOptions = [
  { value: 'all', label: 'Tanggal terbaru (default)' },
  { value: 'date-asc', label: 'Tanggal terlama' },
  { value: 'amount-desc', label: 'Nominal terbesar' },
];

function CashflowChart({ data, mode }) {
  if (!data || data.length === 0) {
    return (
      <div className="gh-chart-empty" style={{ minHeight: 240 }}>
        <EmptyState
          compact
          icon="analytics"
          title="Belum ada data transaksi berhasil pada periode ini."
        />
      </div>
    );
  }
  const axisProps = {
    tick: { fontSize: 11, fill: 'var(--gh-chart-axis)' },
    tickLine: false,
    axisLine: false,
  };
  const tooltipStyle = {
    borderRadius: 10,
    border: '1px solid var(--gh-border)',
    backgroundColor: 'var(--gh-surface)',
    fontSize: 12,
  };

  if (mode === 'earnings' || mode === 'withdrawal') {
    const key = mode === 'earnings' ? 'earnings' : 'withdrawal';
    const color = mode === 'earnings' ? COLORS.success : COLORS.gold;
    const label = mode === 'earnings' ? 'Earnings' : 'Withdrawal';
    return (
      <div style={{ width: '100%', height: 240 }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--gh-border)" />
            <XAxis dataKey="label" {...axisProps} />
            <YAxis
              {...axisProps}
              width={54}
              tickFormatter={(v) => formatCompactRupiah(v).replace('Rp', '')}
            />
            <Tooltip
              contentStyle={tooltipStyle}
              formatter={(v) => [formatRupiah(v), label]}
            />
            <Area
              type="monotone"
              dataKey={key}
              name={label}
              stroke={color}
              fill={color}
              fillOpacity={0.18}
              strokeWidth={2}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (mode === 'compare') {
    return (
      <div style={{ width: '100%', height: 240 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--gh-border)" />
            <XAxis dataKey="label" {...axisProps} />
            <YAxis
              {...axisProps}
              width={54}
              tickFormatter={(v) => formatCompactRupiah(v).replace('Rp', '')}
            />
            <Tooltip
              contentStyle={tooltipStyle}
              formatter={(v, n) => [formatRupiah(v), n]}
            />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar
              dataKey="earnings"
              name="Earnings"
              fill={COLORS.success}
              radius={[4, 4, 0, 0]}
            />
            <Bar
              dataKey="withdrawal"
              name="Withdrawal"
              fill={COLORS.gold}
              radius={[4, 4, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }

  return (
    <div style={{ width: '100%', height: 240 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--gh-border)" />
          <XAxis dataKey="label" {...axisProps} />
          <YAxis
            {...axisProps}
            width={54}
            tickFormatter={(v) => formatCompactRupiah(v).replace('Rp', '')}
          />
          <ReferenceLine y={0} stroke="var(--gh-chart-axis)" />
          <Tooltip
            contentStyle={tooltipStyle}
            formatter={(v) => [formatRupiah(v), 'Arus kas bersih']}
          />
          <Bar dataKey="net" name="Net Movement" radius={[3, 3, 0, 0]}>
            {data.map((d) => (
              <Cell key={d.date} fill={d.net >= 0 ? COLORS.success : COLORS.danger} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// Respons GET /api/funds/withdrawals -> bentuk hasil kalkulator penarikan yang dipakai tampilan ini.
function toCalc(data) {
  const r = data?.ringkasan;
  return {
    kpis: {
      totalEarnings: r?.totalEarnings ?? 0,
      totalWithdrawal: r?.totalWithdrawal ?? 0,
      netMovement: r?.netMovement ?? 0,
      earningsCount: r?.jumlahEarnings ?? 0,
      realizedEarningsCount: r?.earningsBerhasil ?? 0,
      withdrawalCount: r?.jumlahWithdrawal ?? 0,
      realizedWithdrawalCount: r?.withdrawalBerhasil ?? 0,
      pendingOrIssueCount: r?.pendingAtauBermasalah ?? 0,
      totalTransactions: r?.totalTransaksi ?? 0,
      laporanSettlementTotal: data?.laporanPendapatan?.jumlahPenyelesaian ?? null,
      laporanFrom: data?.laporanPendapatan?.periodeMulai ?? null,
      laporanTo: data?.laporanPendapatan?.periodeSelesai ?? null,
    },
    items: (data?.transaksi || []).map((item) => ({
      id: item.idReferensi,
      type: item.jenis,
      requestDate: item.tanggalPermintaan,
      requestDateTime: item.waktuPermintaan,
      successDate: item.tanggalBerhasil,
      successDateTime: item.waktuBerhasil,
      effectiveDate: item.tanggalEfektif,
      amount: item.nominal,
      absAmount: Math.abs(item.nominal),
      status: item.status,
      isRealized: item.berhasil,
      // Server hanya mengirim nomor rekening yang sudah disamarkan.
      maskedBank: item.rekeningBank,
    })),
    dailySeries: (data?.harian || []).map((day) => ({
      date: day.tanggal,
      label: day.tanggal.slice(5),
      earnings: day.earnings,
      withdrawal: day.withdrawal,
      net: day.net,
      cumulative: day.kumulatif,
    })),
  };
}

export function WithdrawalsContent() {
  const { t } = useLanguage();
  const { notify } = useUI();
  // Periode di topbar; perhitungan dikerjakan server.
  const { range } = useData();

  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounce(query, 200).trim().toLowerCase();
  const [filters, setFilters] = useState({
    type: 'all',
    status: 'all',
    requestDate: { min: '', max: '' },
    sort: 'all',
  });
  const [selectedTx, setSelectedTx] = useState(null);

  const dateFrom = filters.requestDate.min;
  const dateTo = filters.requestDate.max;
  const effectiveFrom = dateFrom || range.from || null;
  const effectiveTo = dateTo || range.to || null;
  const effectiveDays = !dateFrom && !dateTo ? range.days || null : null;

  const daysKey = (effectiveDays || []).join(',');
  const withdrawals = useApiQuery(
    () =>
      fundsApi.getWithdrawals({
        from: effectiveFrom,
        to: effectiveTo,
        days: effectiveDays,
      }),
    [effectiveFrom, effectiveTo, daysKey],
  );
  const calc = useMemo(() => toCalc(withdrawals.data), [withdrawals.data]);

  const filterFields = useMemo(() => {
    const uniqueStatus = [
      ...new Set(calc.items.map((i) => i.status).filter(Boolean)),
    ].sort();
    return [
      { key: 'type', label: 'Jenis transaksi', type: 'select', options: typeOptions },
      {
        key: 'status',
        label: 'Status transaksi',
        type: 'select',
        options: [
          { value: 'all', label: 'Semua status' },
          ...uniqueStatus.map((status) => ({ value: status, label: status })),
        ],
      },
      {
        key: 'requestDate',
        label: 'Tanggal permintaan',
        type: 'range',
        inputType: 'date',
      },
      { key: 'sort', label: 'Urutkan', type: 'select', options: sortOptions },
    ];
  }, [calc.items]);

  const filteredItems = useMemo(() => {
    const list = calc.items
      .filter((i) => !debouncedQuery || i.id.toLowerCase().includes(debouncedQuery))
      .filter((i) => filters.type === 'all' || i.type === filters.type)
      .filter((i) => filters.status === 'all' || i.status === filters.status);

    const sortBy = filters.sort;
    return [...list].sort((a, b) => {
      if (sortBy === 'date-asc') {
        return (a.effectiveDate || '').localeCompare(b.effectiveDate || '');
      }
      if (sortBy === 'amount-desc') {
        return b.absAmount - a.absAmount;
      }
      return (b.effectiveDate || '').localeCompare(a.effectiveDate || '');
    });
  }, [calc.items, debouncedQuery, filters]);

  const handleExport = async (type) => {
    try {
      const { exportCsv, exportXlsx } = await import('../utils/export.js');
      const rows = filteredItems.map((row) => ({
        'Jenis Transaksi': row.type,
        'ID Referensi': row.id,
        'Tanggal Permintaan': row.requestDate || '-',
        Nominal: row.amount,
        Status: row.status,
        'Tanggal Berhasil': row.isRealized ? row.successDate || '-' : 'Belum berhasil',
        'Rekening Bank': row.maskedBank,
      }));
      if (type === 'csv') {
        exportCsv(rows, 'penarikan-settlement-gupala.csv');
      } else {
        exportXlsx({ 'Riwayat Penarikan': rows }, 'penarikan-settlement-gupala.xlsx');
      }
      notify('success', t('Ekspor penarikan berhasil'));
    } catch (error) {
      notify('danger', t('Ekspor gagal'), t(error.message));
    }
  };

  const columns = [
    {
      key: 'type',
      header: 'Jenis Transaksi',
      render: (row) => (
        <StatusBadge tone={row.type === 'Earnings' ? 'success' : 'gold'}>
          {row.type}
        </StatusBadge>
      ),
    },
    {
      key: 'id',
      header: 'ID Referensi',
      render: (row) => <span className="gh-mono fw-semibold">{row.id}</span>,
    },
    {
      key: 'requestDate',
      header: 'Tanggal Permintaan',
      hideOnMobile: true,
      render: (row) => formatDate(row.requestDate),
    },
    {
      key: 'amount',
      header: 'Nominal',
      align: 'end',
      render: (row) => (
        <strong className={row.type === 'Earnings' ? 'text-success' : ''}>
          {row.amount < 0 ? '-' : ''}
          {formatRupiah(row.absAmount)}
        </strong>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <StatusBadge tone={row.isRealized ? 'success' : 'warning'}>
          {row.status}
        </StatusBadge>
      ),
    },
    {
      key: 'successDate',
      header: 'Tanggal Berhasil',
      render: (row) =>
        row.isRealized ? (
          formatDate(row.successDate)
        ) : (
          <span className="text-muted-gh">Belum selesai</span>
        ),
    },
    {
      key: 'maskedBank',
      header: 'Rekening Bank',
      hideOnMobile: true,
    },
  ];

  const loadError = withdrawals.error && (
    <div className="gh-result gh-result-fail mb-3" role="alert">
      <Icon name="alert" size={20} />
      <div>
        <strong className="d-block">{t('Data penarikan tidak dapat dimuat')}</strong>
        <span>{t(withdrawals.error.message)}</span>
      </div>
    </div>
  );

  if (!withdrawals.data) {
    return loadError || <LoadingIndicator />;
  }

  return (
    <>
      {loadError}
      <div className="mb-3 px-3 py-2 rounded-3 border bg-white small text-muted-gh d-flex flex-wrap justify-content-between align-items-center gap-2">
        <div>
          <strong className="text-dark">Catatan perbedaan saldo:</strong>{' '}
          <strong>Earnings</strong> adalah dana penyelesaian pesanan yang masuk ke saldo
          TikTok (belum tentu masuk bank). <strong>Withdrawal</strong> adalah dana yang
          ditarik dari saldo TikTok menuju rekening bank. Hanya transaksi berstatus
          berhasil yang masuk total realisasi.
        </div>
        <span className="gh-badge gh-badge-gold">
          Periode: {formatDateRange(effectiveFrom, effectiveTo)}
        </span>
      </div>

      {/* 6 KPI Cards */}
      <div className="row g-3 mb-4">
        <div className="col-12 col-sm-6 col-xl-4">
          <StatCard
            label="Total Earnings (Masuk Saldo TikTok)"
            value={formatRupiah(calc.kpis.totalEarnings)}
            hint={`${formatNumber(calc.kpis.realizedEarningsCount)} transaksi berhasil`}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-4">
          <StatCard
            label="Total Withdrawal (Ditarik ke Bank)"
            value={formatRupiah(calc.kpis.totalWithdrawal)}
            hint={`${formatNumber(calc.kpis.realizedWithdrawalCount)} transaksi berhasil`}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-4">
          <StatCard
            label="Net Movement"
            value={formatRupiah(calc.kpis.netMovement)}
            hint="Total Earnings − Total Withdrawal"
            tone={calc.kpis.netMovement < 0 ? 'warn' : ''}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-4">
          <StatCard
            label="Jumlah Transaksi Earnings"
            value={formatNumber(calc.kpis.earningsCount)}
            hint={`Realisasi: ${formatNumber(calc.kpis.realizedEarningsCount)}`}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-4">
          <StatCard
            label="Jumlah Transaksi Withdrawal"
            value={formatNumber(calc.kpis.withdrawalCount)}
            hint={`Realisasi: ${formatNumber(calc.kpis.realizedWithdrawalCount)}`}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-4">
          <StatCard
            label="Transaksi Pending / Bermasalah"
            value={formatNumber(calc.kpis.pendingOrIssueCount)}
            hint="Tidak dihitung dalam total realisasi"
            tone={calc.kpis.pendingOrIssueCount > 0 ? 'warn' : ''}
          />
        </div>
      </div>

      {calc.kpis.laporanSettlementTotal !== null && (
        <div className="mb-4 px-3 py-2 rounded-3 border bg-white d-flex flex-wrap justify-content-between align-items-center gap-2 small">
          <div>
            <span className="text-muted-gh me-2">
              Pembanding Sheet Laporan!F6 (Jumlah penyelesaian pembayaran):
            </span>
            <strong>{formatRupiah(calc.kpis.laporanSettlementTotal)}</strong>
            {calc.kpis.laporanFrom && (
              <span className="text-muted-gh ms-2">
                (periode {formatDateRange(calc.kpis.laporanFrom, calc.kpis.laporanTo)})
              </span>
            )}
          </div>
          <span className="text-muted-gh">
            Bandingkan hanya dengan periode ekspor file Pendapatan yang sama (tidak
            dicampur antarbulan).
          </span>
        </div>
      )}

      {/* 4 Grafik */}
      <div className="row g-3 mb-4">
        <div className="col-lg-6">
          <SectionCard
            id="wd-earnings-trend"
            className="h-100"
            title="Tren Earnings"
            subtitle="Berdasarkan tanggal berhasil"
          >
            <CashflowChart data={calc.dailySeries} mode="earnings" />
          </SectionCard>
        </div>
        <div className="col-lg-6">
          <SectionCard
            id="wd-withdrawal-trend"
            className="h-100"
            title="Tren Withdrawal"
            subtitle="Berdasarkan tanggal berhasil"
          >
            <CashflowChart data={calc.dailySeries} mode="withdrawal" />
          </SectionCard>
        </div>
        <div className="col-lg-6">
          <SectionCard
            id="wd-compare"
            className="h-100"
            title="Perbandingan Earnings vs Withdrawal"
            subtitle="Dana masuk saldo vs dana ditarik ke bank"
          >
            <CashflowChart data={calc.dailySeries} mode="compare" />
          </SectionCard>
        </div>
        <div className="col-lg-6">
          <SectionCard
            id="wd-net-cashflow"
            className="h-100"
            title="Arus Kas Bersih Platform"
            subtitle="Selisih harian Earnings dan Withdrawal"
          >
            <CashflowChart data={calc.dailySeries} mode="net" />
          </SectionCard>
        </div>
      </div>

      {/* Tabel Riwayat Penarikan */}
      <SectionCard
        id="withdrawals-table"
        flush
        title="Riwayat Penarikan & Settlement"
        subtitle={`${formatNumber(filteredItems.length)} transaksi ditampilkan`}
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
          searchId="withdrawal-search"
          searchName="withdrawalSearch"
          searchLabel="Cari ID referensi"
          searchPlaceholder="Cari ID referensi..."
          searchValue={query}
          onSearchChange={(event) => setQuery(event.target.value)}
        >
          <MultiFilter fields={filterFields} value={filters} onApply={setFilters} />
        </TableToolbar>
        <DataTable
          caption="Tabel riwayat Earnings dan Withdrawal dari sheet Riwayat penarikan"
          columns={columns}
          rows={filteredItems}
          rowKey="id"
          pageSize={10}
          onRowClick={setSelectedTx}
        />
      </SectionCard>

      {selectedTx && (
        <ModalDialog
          open={Boolean(selectedTx)}
          onClose={() => setSelectedTx(null)}
          title={`Detail Transaksi · ${selectedTx.id}`}
        >
          <dl className="row g-2 mb-0 small">
            <dt className="col-5 text-muted-gh">Jenis Transaksi</dt>
            <dd className="col-7 mb-0 fw-semibold">{selectedTx.type}</dd>
            <dt className="col-5 text-muted-gh">ID Referensi</dt>
            <dd className="col-7 mb-0 gh-mono">{selectedTx.id}</dd>
            <dt className="col-5 text-muted-gh">Tanggal Permintaan</dt>
            <dd className="col-7 mb-0">
              {selectedTx.requestDateTime || formatDate(selectedTx.requestDate)}
            </dd>
            <dt className="col-5 text-muted-gh">Tanggal Berhasil</dt>
            <dd className="col-7 mb-0">
              {selectedTx.isRealized
                ? selectedTx.successDateTime || formatDate(selectedTx.successDate)
                : 'Belum berhasil'}
            </dd>
            <dt className="col-5 text-muted-gh">Nominal</dt>
            <dd className="col-7 mb-0 fw-semibold">
              {selectedTx.amount < 0 ? '-' : ''}
              {formatRupiah(selectedTx.absAmount)}
            </dd>
            <dt className="col-5 text-muted-gh">Status</dt>
            <dd className="col-7 mb-0">{selectedTx.status}</dd>
            <dt className="col-5 text-muted-gh">Rekening Bank</dt>
            <dd className="col-7 mb-0">{selectedTx.maskedBank}</dd>
          </dl>
        </ModalDialog>
      )}
    </>
  );
}
