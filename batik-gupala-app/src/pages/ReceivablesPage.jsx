import { useMemo, useState } from 'react';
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
import { COLORS, HBars } from '../components/Charts.jsx';
import { useData } from '../contexts/DataContext.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import { useUI } from '../contexts/UIContext.jsx';
import useApiQuery from '../hooks/useApiQuery.js';
import useDebounce from '../hooks/useDebounce.js';
import { fundsApi } from '../services/api.js';
import {
  formatDate,
  formatDateRange,
  formatNumber,
  formatRupiah,
} from '../utils/format.js';

const sortOptions = [
  { value: 'all', label: 'Nominal tertinggi (default)' },
  { value: 'nominal-asc', label: 'Nominal terendah' },
  { value: 'date-desc', label: 'Tanggal terbaru' },
  { value: 'date-asc', label: 'Tanggal terlama' },
];

const statusTone = (row) => {
  if (row.isUnmatched || row.statusMismatch) {
    return 'danger';
  }
  if (row.isOverdue) {
    return 'warning';
  }
  if (row.category === 'Perlu Dikirim') {
    return 'gold';
  }
  if (row.category === 'Sedang Transit') {
    return 'info';
  }
  return 'neutral';
};

const jumlahNominal = (value) => ({ count: value?.jumlah ?? 0, amount: value?.nominal ?? 0 });

// Respons GET /api/funds/receivables -> bentuk hasil kalkulator piutang yang dipakai tampilan ini.
function toCalc(data) {
  const r = data?.ringkasan;
  const toShip = jumlahNominal(r?.perluDikirim);
  const inTransit = jumlahNominal(r?.sedangTransit);
  const waiting = jumlahNominal(r?.terkirimMenunggu);
  const overdue = jumlahNominal(r?.melewatiEstimasi);
  return {
    kpis: {
      totalReceivables: r?.totalPiutang ?? 0,
      receivablesOrderCount: r?.jumlahPesanan ?? 0,
      toShipCount: toShip.count,
      toShipAmount: toShip.amount,
      inTransitCount: inTransit.count,
      inTransitAmount: inTransit.amount,
      deliveredWaitingCount: waiting.count,
      deliveredWaitingAmount: waiting.amount,
      overdueCount: overdue.count,
      overdueAmount: overdue.amount,
      unreconciledCount: r?.belumDirekonsiliasi ?? 0,
      unmatchedCount: r?.unmatched ?? 0,
      returnsCount: r?.jumlahRetur ?? 0,
      snapshotUnsettledTotal: data?.snapshot?.totalEstimasi ?? 0,
      snapshotAt: data?.snapshot?.waktuPengunduhan ?? null,
      dominantStatusName: r?.statusDominan ?? '-',
    },
    items: (data?.piutang || []).map((item) => ({
      id: item.idPesanan,
      orderId: item.idPesanan,
      orderDate: item.tanggalPesanan,
      status: item.status,
      substatus: item.substatus,
      category: item.kategori,
      cancelType: item.jenisBatalRetur,
      shippedTime: item.waktuDikirim,
      deliveredTime: item.waktuDiterima,
      paymentMethod: item.metodePembayaran,
      shippingProvider: item.jasaKirim,
      estSettlementDate: item.estimasiPenyelesaian,
      reason: item.alasan,
      nominal: item.nominal,
      hasUnsettledRecord: item.adaDiStatusPembayaran,
      isUnmatched: item.unmatched,
      isOverdue: item.melewatiEstimasi,
      statusMismatch: item.statusTidakSesuai,
      agingDays: item.umurHari,
      agingBasis: item.dasarUmur,
      agingBucket: item.kelompokUmur,
      skuLines: item.rincian.map((line, index) => ({
        key: `${line.idSku || 'sku'}-${index}`,
        skuId: line.idSku,
        sellerSku: line.sellerSku,
        productName: line.namaProduk,
        skuName: line.namaSku,
        qty: line.jumlah,
        net: line.nilaiBersih ?? 0,
        // Baris dari Status Pembayaran menampilkan estimasi penyelesaian, bukan nilai bersih.
        ...(line.estimasiNominal !== null && { estSettlement: line.estimasiNominal }),
      })),
    })),
    returns: (data?.retur || []).map((item) => ({
      orderId: item.idPesanan,
      status: item.status,
      cancelType: item.jenisBatalRetur,
      reason: item.keterangan,
      estSettlement: item.nominalSnapshot,
    })),
    statusComposition: (data?.komposisiStatus || []).map((item) => ({
      name: item.nama,
      count: item.jumlah,
      amount: item.nominal,
      color: item.warna,
    })),
    agingDistribution: (data?.distribusiUmur || []).map((item) => ({
      name: item.nama,
      count: item.jumlah,
      amount: item.nominal,
    })),
    snapshotTrend: (data?.trenSnapshot || []).map((item) => ({
      // HBars memakai `name` sebagai label sumbu dan key.
      name: item.label,
      label: item.label,
      downloadedAt: item.waktuPengunduhan,
      amount: item.nominal,
      orderCount: item.jumlahPesanan,
    })),
  };
}

export function ReceivablesContent() {
  const { t } = useLanguage();
  const { notify } = useUI();
  // Periode di topbar; perhitungan piutang dikerjakan server.
  const { range } = useData();

  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounce(query, 200).trim().toLowerCase();
  const [selectedOrder, setSelectedOrder] = useState(null);

  const daysKey = (range.days || []).join(',');
  const receivables = useApiQuery(
    () => fundsApi.getReceivables({ from: range.from, to: range.to, days: range.days }),
    [range.from, range.to, daysKey],
  );
  const calc = useMemo(() => toCalc(receivables.data), [receivables.data]);

  const filterFields = useMemo(() => {
    const uniqueVals = (arr) =>
      [...new Set(arr.filter((v) => v && v !== '-'))].sort().map((v) => ({
        value: v,
        label: v,
      }));
    return [
      {
        key: 'categories',
        label: 'Status Piutang',
        type: 'checkbox',
        options: [
          { value: 'Perlu Dikirim', label: 'Perlu Dikirim' },
          { value: 'Sedang Transit', label: 'Sedang Transit' },
          {
            value: 'Terkirim, Menunggu Penyelesaian',
            label: 'Terkirim, Menunggu Penyelesaian',
          },
        ],
      },
      {
        key: 'substatus',
        label: 'Substatus',
        type: 'select',
        options: [
          { value: 'all', label: 'Semua substatus' },
          ...uniqueVals(calc.items.map((i) => i.substatus)),
        ],
      },
      {
        key: 'aging',
        label: 'Umur Piutang',
        type: 'checkbox',
        options: [
          { value: '0–1 hari', label: '0–1 hari' },
          { value: '2–3 hari', label: '2–3 hari' },
          { value: '> 3 hari', label: '> 3 hari' },
        ],
      },
      {
        key: 'reason',
        label: 'Alasan Penunggakan',
        type: 'select',
        options: [
          { value: 'all', label: 'Semua alasan' },
          ...uniqueVals(calc.items.map((i) => i.reason)),
        ],
      },
      {
        key: 'payment',
        label: 'Payment Method',
        type: 'select',
        options: [
          { value: 'all', label: 'Semua metode' },
          ...uniqueVals(calc.items.map((i) => i.paymentMethod)),
        ],
      },
      { key: 'nominal', label: 'Nominal Piutang', type: 'range', unit: 'Rp' },
      { key: 'sort', label: 'Urutkan', type: 'select', options: sortOptions },
    ];
  }, [calc.items]);

  const [filters, setFilters] = useState(() => ({
    categories: [],
    substatus: 'all',
    aging: [],
    reason: 'all',
    payment: 'all',
    nominal: { min: '', max: '' },
    sort: 'all',
  }));

  const filteredItems = useMemo(() => {
    const list = calc.items
      .filter(
        (item) =>
          !debouncedQuery ||
          item.orderId.toLowerCase().includes(debouncedQuery) ||
          item.reason.toLowerCase().includes(debouncedQuery),
      )
      .filter(
        (item) =>
          filters.categories.length === 0 || filters.categories.includes(item.category),
      )
      .filter(
        (item) => filters.substatus === 'all' || item.substatus === filters.substatus,
      )
      .filter(
        (item) => filters.aging.length === 0 || filters.aging.includes(item.agingBucket),
      )
      .filter((item) => filters.reason === 'all' || item.reason === filters.reason)
      .filter(
        (item) => filters.payment === 'all' || item.paymentMethod === filters.payment,
      )
      .filter((item) => {
        const val = item.nominal ?? 0;
        const minOk = filters.nominal.min === '' || val >= Number(filters.nominal.min);
        const maxOk = filters.nominal.max === '' || val <= Number(filters.nominal.max);
        return minOk && maxOk;
      });

    const sortBy = filters.sort;
    return [...list].sort((a, b) => {
      if (sortBy === 'nominal-asc') {
        return (a.nominal ?? -1) - (b.nominal ?? -1);
      }
      if (sortBy === 'date-desc') {
        return (b.orderDate || '').localeCompare(a.orderDate || '');
      }
      if (sortBy === 'date-asc') {
        return (a.orderDate || '').localeCompare(b.orderDate || '');
      }
      return (b.nominal ?? -1) - (a.nominal ?? -1);
    });
  }, [calc.items, debouncedQuery, filters]);

  const handleExport = async (type) => {
    try {
      const { exportCsv, exportXlsx } = await import('../utils/export.js');
      const rows = filteredItems.map((row) => ({
        'Order ID': row.orderId,
        'Tanggal Pesanan': row.orderDate || '-',
        Status: row.status,
        Substatus: row.substatus,
        'Kategori Piutang': row.category,
        'Tipe Cancel/Return': row.cancelType,
        'Shipped Time': row.shippedTime || '-',
        'Delivered Time': row.deliveredTime || '-',
        'Payment Method': row.paymentMethod,
        'Shipping Provider': row.shippingProvider,
        'Estimasi Penyelesaian': row.estSettlementDate || '-',
        'Alasan Penunggakan': row.reason,
        'Umur Piutang':
          row.agingDays !== null ? `${row.agingDays} hari (${row.agingBasis})` : '-',
        'Nominal Piutang': row.hasUnsettledRecord
          ? row.nominal
          : 'Nominal belum direkonsiliasi',
      }));
      if (type === 'csv') {
        exportCsv(rows, 'piutang-tiktok-gupala.csv');
      } else {
        exportXlsx({ 'Piutang TikTok': rows }, 'piutang-tiktok-gupala.xlsx');
      }
      notify('success', t('Ekspor piutang berhasil'));
    } catch (error) {
      notify('danger', t('Ekspor gagal'), t(error.message));
    }
  };

  const columns = [
    {
      key: 'orderId',
      header: 'Order ID',
      render: (row) => (
        <div>
          <span className="gh-mono fw-semibold d-block">{row.orderId}</span>
          {row.isUnmatched && <StatusBadge tone="danger">Unmatched</StatusBadge>}
          {row.isOverdue && <StatusBadge tone="warning">Melewati estimasi</StatusBadge>}
        </div>
      ),
    },
    {
      key: 'orderDate',
      header: 'Tanggal Pesanan',
      render: (row) => formatDate(row.orderDate),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <StatusBadge tone={statusTone(row)}>{row.status}</StatusBadge>,
    },
    { key: 'substatus', header: 'Substatus', hideOnMobile: true },
    { key: 'cancelType', header: 'Cancel/Return', hideOnMobile: true },
    {
      key: 'shippedTime',
      header: 'Shipped Time',
      hideOnMobile: true,
      render: (row) => formatDate(row.shippedTime),
    },
    {
      key: 'deliveredTime',
      header: 'Delivered Time',
      hideOnMobile: true,
      render: (row) => formatDate(row.deliveredTime),
    },
    { key: 'paymentMethod', header: 'Payment Method', hideOnMobile: true },
    { key: 'shippingProvider', header: 'Shipping Provider', hideOnMobile: true },
    {
      key: 'estSettlementDate',
      header: 'Estimasi Penyelesaian',
      hideOnMobile: true,
      render: (row) => formatDate(row.estSettlementDate),
    },
    { key: 'reason', header: 'Alasan Penunggakan', hideOnMobile: true },
    {
      key: 'nominal',
      header: 'Nominal Piutang',
      align: 'end',
      render: (row) =>
        row.hasUnsettledRecord ? (
          <strong>{formatRupiah(row.nominal || 0)}</strong>
        ) : (
          <StatusBadge tone="neutral">Nominal belum direkonsiliasi</StatusBadge>
        ),
    },
  ];

  if (!receivables.data) {
    return receivables.error ? (
      <div className="gh-result gh-result-fail" role="alert">
        <Icon name="alert" size={20} />
        <div>
          <strong className="d-block">{t('Data piutang tidak dapat dimuat')}</strong>
          <span>{t(receivables.error.message)}</span>
        </div>
      </div>
    ) : (
      <LoadingIndicator />
    );
  }

  return (
    <>
      {receivables.error && (
        <div className="gh-result gh-result-fail mb-3" role="alert">
          <Icon name="alert" size={20} />
          <div>
            <strong className="d-block">{t('Data piutang tidak dapat dimuat')}</strong>
            <span>{t(receivables.error.message)}</span>
          </div>
        </div>
      )}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <div className="d-flex flex-wrap align-items-center gap-2">
          <span className="gh-badge gh-badge-gold">
            Data piutang diperbarui pada:{' '}
            {calc.kpis.snapshotAt || 'Belum ada snapshot Status Pembayaran'}
          </span>
          <span className="gh-badge gh-badge-neutral">
            Periode pesanan: {formatDateRange(range.from, range.to)}
          </span>
          {calc.kpis.unmatchedCount > 0 && (
            <span className="gh-badge gh-badge-neutral">
              Unmatched: {formatNumber(calc.kpis.unmatchedCount)} Order ID
            </span>
          )}
        </div>
        <span className="gh-text-micro text-muted-gh">
          Posisi saldo snapshot pada satu waktu · tidak dicampur dengan omzet harian
        </span>
      </div>

      {/* 6 KPI Cards */}
      <div className="row g-3 mb-4">
        <div className="col-12 col-sm-6 col-xl-4">
          <StatCard
            label="Total Piutang TikTok"
            value={formatRupiah(calc.kpis.totalReceivables)}
            hint={`Snapshot kolom D: ${formatRupiah(calc.kpis.snapshotUnsettledTotal)}`}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-4">
          <StatCard
            label="Jumlah Order ID Piutang"
            value={formatNumber(calc.kpis.receivablesOrderCount)}
            hint={`${formatNumber(calc.kpis.unreconciledCount)} belum ada di Status Pembayaran`}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-4">
          <StatCard
            label="Perlu Dikirim"
            value={formatNumber(calc.kpis.toShipCount)}
            hint={`Estimasi: ${formatRupiah(calc.kpis.toShipAmount)}`}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-4">
          <StatCard
            label="Sedang Transit"
            value={formatNumber(calc.kpis.inTransitCount)}
            hint={`Estimasi: ${formatRupiah(calc.kpis.inTransitAmount)}`}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-4">
          <StatCard
            label="Terkirim, Menunggu Penyelesaian"
            value={formatNumber(calc.kpis.deliveredWaitingCount)}
            hint={`Estimasi: ${formatRupiah(calc.kpis.deliveredWaitingAmount)}`}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-4">
          <StatCard
            label="Piutang Melewati Estimasi"
            value={formatNumber(calc.kpis.overdueCount)}
            hint={`Nominal: ${formatRupiah(calc.kpis.overdueAmount)}`}
            tone={calc.kpis.overdueCount > 0 ? 'warn' : ''}
          />
        </div>
      </div>

      {/* Grafik */}
      <div className="row g-3 mb-4">
        <div className="col-lg-4">
          <SectionCard
            id="rec-status-chart"
            className="h-100"
            title="Komposisi Piutang berdasarkan Status"
            subtitle="Nominal estimasi penyelesaian per kategori"
          >
            <HBars
              data={calc.statusComposition}
              valueKey="amount"
              label="Nominal Piutang"
              money
            />
          </SectionCard>
        </div>
        <div className="col-lg-4">
          <SectionCard
            id="rec-aging-chart"
            className="h-100"
            title="Umur Piutang (Aging)"
            subtitle="Sejak Terkirim (jika ada), atau Dikirim / Dipesan"
          >
            <HBars
              data={calc.agingDistribution}
              valueKey="amount"
              label="Nominal Aging"
              money
              barColor={COLORS.brown}
            />
          </SectionCard>
        </div>
        <div className="col-lg-4">
          <SectionCard
            id="rec-snapshot-trend"
            className="h-100"
            title="Tren Nominal Snapshot"
            subtitle="Histori nominal antar-snapshot Status Pembayaran"
          >
            {calc.snapshotTrend.length > 0 ? (
              <HBars
                data={calc.snapshotTrend}
                valueKey="amount"
                label="Total Snapshot"
                money
                barColor={COLORS.gold}
              />
            ) : (
              <EmptyState
                compact
                icon="analytics"
                title="Belum ada histori snapshot"
                text="Unggah file Status Pembayaran untuk merekam posisi snapshot."
              />
            )}
          </SectionCard>
        </div>
      </div>

      {/* Tabel Detail Piutang */}
      <SectionCard
        id="receivables-table"
        className="mb-4"
        flush
        title="Daftar Detail Piutang TikTok"
        subtitle={`${formatNumber(filteredItems.length)} Order ID ditampilkan`}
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
          searchId="receivable-search"
          searchName="receivableSearch"
          searchLabel="Cari Order ID atau alasan"
          searchPlaceholder="Cari Order ID atau alasan..."
          searchValue={query}
          onSearchChange={(event) => setQuery(event.target.value)}
        >
          <MultiFilter fields={filterFields} value={filters} onApply={setFilters} />
        </TableToolbar>
        <DataTable
          caption="Tabel detail piutang TikTok per Order ID"
          columns={columns}
          rows={filteredItems}
          rowKey="id"
          pageSize={10}
          onRowClick={setSelectedOrder}
        />
      </SectionCard>

      {calc.returns.length > 0 && (
        <SectionCard
          id="receivables-returns"
          flush
          title="Pesanan Retur / Pengembalian Dana (Terpisah)"
          subtitle="Dikeluarkan dari piutang penjualan normal sesuai aturan Cancellation/Return Type"
        >
          <DataTable
            caption="Daftar pesanan retur"
            columns={[
              {
                key: 'orderId',
                header: 'Order ID',
                render: (r) => <span className="gh-mono">{r.orderId}</span>,
              },
              { key: 'status', header: 'Status' },
              { key: 'cancelType', header: 'Tipe Return' },
              { key: 'reason', header: 'Keterangan' },
              {
                key: 'estSettlement',
                header: 'Estimasi di Snapshot',
                align: 'end',
                render: (r) => formatRupiah(r.estSettlement || 0),
              },
            ]}
            rows={calc.returns}
            rowKey="orderId"
            pageSize={5}
          />
        </SectionCard>
      )}

      {selectedOrder && (
        <ModalDialog
          open={Boolean(selectedOrder)}
          onClose={() => setSelectedOrder(null)}
          title={`Detail Piutang · ${selectedOrder.orderId}`}
        >
          <dl className="row g-2 mb-3 small">
            <dt className="col-5 text-muted-gh">Kategori Piutang</dt>
            <dd className="col-7 mb-0 fw-semibold">{selectedOrder.category}</dd>
            <dt className="col-5 text-muted-gh">Status / Substatus</dt>
            <dd className="col-7 mb-0">
              {selectedOrder.status} · {selectedOrder.substatus}
            </dd>
            <dt className="col-5 text-muted-gh">Dasar Umur Piutang</dt>
            <dd className="col-7 mb-0">
              {selectedOrder.agingDays !== null
                ? `${selectedOrder.agingDays} hari (${selectedOrder.agingBasis})`
                : '-'}
            </dd>
            <dt className="col-5 text-muted-gh">Estimasi Penyelesaian</dt>
            <dd className="col-7 mb-0">{formatDate(selectedOrder.estSettlementDate)}</dd>
            <dt className="col-5 text-muted-gh">Nominal Piutang</dt>
            <dd className="col-7 mb-0 fw-semibold">
              {selectedOrder.hasUnsettledRecord
                ? formatRupiah(selectedOrder.nominal || 0)
                : 'Nominal belum direkonsiliasi'}
            </dd>
          </dl>
          {selectedOrder.skuLines?.length > 0 && (
            <>
              <h3 className="gh-label mb-2">
                Rincian Baris SKU ({selectedOrder.skuLines.length})
              </h3>
              <ul className="list-group list-group-flush small">
                {selectedOrder.skuLines.map((line, idx) => (
                  <li
                    key={`${line.key || line.skuId || idx}`}
                    className="list-group-item px-0"
                  >
                    <div className="fw-semibold">
                      {line.productName || line.sellerSku || line.skuName || 'SKU'}
                    </div>
                    <div className="text-muted-gh">
                      Qty: {formatNumber(line.qty || 0)} ·{' '}
                      {line.estSettlement !== undefined
                        ? `Est. penyelesaian: ${formatRupiah(line.estSettlement || 0)}`
                        : `Nilai bersih SKU: ${formatRupiah(line.net || 0)}`}
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </ModalDialog>
      )}
    </>
  );
}
