import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import DataTable from '../components/DataTable.jsx';
import MultiFilter from '../components/MultiFilter.jsx';
import Icon from '../components/Icons.jsx';
import ModalDialog from '../components/ModalDialog.jsx';
import NoDataGuard from '../components/NoDataGuard.jsx';
import PageHeader from '../components/PageHeader.jsx';
import SectionCard from '../components/SectionCard.jsx';
import StatCard from '../components/StatCard.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import TableToolbar from '../components/TableToolbar.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useData } from '../contexts/DataContext.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import { useUI } from '../contexts/UIContext.jsx';
import useDebounce from '../hooks/useDebounce.js';
import useDocumentTitle from '../hooks/useDocumentTitle.js';
import usePeriodData from '../hooks/usePeriodData.js';
import { buildFeeMaps, feeComponentsForOrder, growth, isValid, lineRevenue } from '../utils/metrics.js';
import {
  formatDate,
  formatNumber,
  formatPercent,
  formatRupiah,
} from '../utils/format.js';

function groupLinesIntoOrders(lines, feeMaps) {
  const orderMap = new Map();
  lines.forEach((line) => {
    if (!orderMap.has(line.orderId)) {
      orderMap.set(line.orderId, {
        id: line.orderId,
        orderId: line.orderId,
        date: line.date,
        status: line.status,
        province: line.province,
        channel: line.channel,
        courier: line.courier,
        payment: line.payment,
        tracking: line.tracking || '',
        lines: [],
        qty: 0,
        revenue: 0,
        amount: 0,
      });
    }
    const order = orderMap.get(line.orderId);
    order.lines.push(line);
    if (!order.tracking && line.tracking) {
      order.tracking = line.tracking;
    }
    order.qty += line.qty;
    order.revenue += lineRevenue(line);
    order.amount = line.orderAmount || order.amount;
  });

  return [...orderMap.values()].map((order) => {
    const fee = feeMaps.e[order.orderId] ?? feeMaps.u[order.orderId] ?? null;
    const extra = order.lines.length - 1;
    const summary =
      extra > 0 ? `${order.lines[0].productName} +${extra}` : order.lines[0].productName;
    return { ...order, fee, summary };
  });
}

const sortOptions = [
  { value: 'date-desc', label: 'Terbaru' },
  { value: 'date-asc', label: 'Terlama' },
  { value: 'revenue-desc', label: 'Revenue tertinggi' },
  { value: 'revenue-asc', label: 'Revenue terendah' },
];

// Halaman lacak resi (pola cekresi.com) dibuka di tab baru saat nomor resi diklik.
const trackingUrl = (tracking) =>
  `https://cekresi.com/?r=w&noresi=${encodeURIComponent(tracking)}`;

function TransactionsContent() {
  const { t } = useLanguage();
  const { can } = useAuth();
  const { notify, confirm } = useUI();
  const { earnings, unsettled, deleteOrder } = useData();
  const { lines, cur, prev } = usePeriodData();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState(params.get('q') || '');
  const [filters, setFilters] = useState({
    statuses: [],
    channels: [],
    province: 'all',
    amount: { min: '', max: '' },
  });
  const [sortBy, setSortBy] = useState('date-desc');
  const [selectedOrder, setSelectedOrder] = useState(null);
  const debouncedQuery = useDebounce(query).toLowerCase();
  const showMoney = can('finance.view');

  const feeMaps = useMemo(() => buildFeeMaps(earnings, unsettled), [earnings, unsettled]);
  const allOrders = useMemo(() => groupLinesIntoOrders(lines, feeMaps), [lines, feeMaps]);
  const selectedFees = useMemo(
    () =>
      feeComponentsForOrder({
        orderId: selectedOrder?.orderId,
        earnings,
        unsettled,
      }),
    [selectedOrder, earnings, unsettled],
  );

  const visibleOrders = useMemo(() => {
    const filtered = allOrders.filter((order) => {
      const matchesStatus =
        filters.statuses.length === 0 || filters.statuses.includes(order.status);
      const matchesChannel =
        filters.channels.length === 0 || filters.channels.includes(order.channel);
      const matchesProvince =
        filters.province === 'all' || order.province === filters.province;
      const matchesAmount =
        (filters.amount.min === '' || order.revenue >= Number(filters.amount.min)) &&
        (filters.amount.max === '' || order.revenue <= Number(filters.amount.max));
      const matchesQuery =
        !debouncedQuery ||
        order.orderId.includes(debouncedQuery) ||
        (order.tracking || '').toLowerCase().includes(debouncedQuery) ||
        order.lines.some((line) =>
          `${line.productName} ${line.sellerSku}`.toLowerCase().includes(debouncedQuery),
        );
      return (
        matchesStatus &&
        matchesChannel &&
        matchesProvince &&
        matchesAmount &&
        matchesQuery
      );
    });
    const [field, direction] = sortBy.split('-');
    const factor = direction === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      const result =
        field === 'date' ? a.date.localeCompare(b.date) : a.revenue - b.revenue;
      return result * factor;
    });
  }, [allOrders, filters, debouncedQuery, sortBy]);

  const toOptions = (values) =>
    [...new Set(values)].filter(Boolean).map((value) => ({ value, label: value }));
  const filterFields = [
    {
      key: 'statuses',
      label: 'Status pesanan',
      type: 'checkbox',
      options: toOptions(allOrders.map((order) => order.status)),
    },
    {
      key: 'channels',
      label: 'Kanal pesanan',
      type: 'checkbox',
      options: toOptions(allOrders.map((order) => order.channel)),
    },
    {
      key: 'province',
      label: 'Provinsi',
      type: 'select',
      options: [
        { value: 'all', label: 'Semua provinsi' },
        ...toOptions(allOrders.map((order) => order.province)),
      ],
    },
    ...(showMoney
      ? [{ key: 'amount', label: 'Nilai pesanan', type: 'range', unit: 'Rp' }]
      : []),
  ];
  const completedCount = allOrders.filter((order) => order.status === 'Selesai').length;

  const handleSearchChange = (event) => {
    setQuery(event.target.value);
    if (params.get('q')) {
      setParams({});
    }
  };

  const handleExport = async () => {
    try {
      const { exportCsv } = await import('../utils/export.js');
      const rows = visibleOrders.map((order) => ({
        'ID pesanan': order.orderId,
        Tanggal: order.date,
        Status: order.status,
        'No. Resi': order.tracking || '',
        Produk: order.summary,
        Unit: order.qty,
        Revenue: Math.round(order.revenue),
        'Biaya platform': order.fee ?? '',
        Provinsi: order.province,
        Kanal: order.channel,
      }));
      exportCsv(rows, 'transaksi-gupala.csv');
      notify(
        'success',
        t('Ekspor berhasil'),
        t('{count} transaksi diunduh sebagai CSV.', { count: rows.length }),
      );
    } catch (error) {
      notify('danger', t('Ekspor gagal'), t(error.message));
    }
  };

  const handleDelete = async (order) => {
    const isConfirmed = await confirm({
      title: t('Hapus transaksi?'),
      message: t(
        'Pesanan {id} akan dihapus dari data di browser ini. Impor ulang file dapat memulihkannya.',
        { id: order.orderId },
      ),
      confirmLabel: t('Hapus'),
      danger: true,
    });
    if (isConfirmed) {
      deleteOrder(order.orderId);
      setSelectedOrder(null);
      notify('success', t('Transaksi dihapus'));
    }
  };

  const columns = [
    {
      key: 'orderId',
      header: t('ID pesanan'),
      render: (order) => <span className="gh-mono">{order.orderId.slice(-10)}</span>,
    },
    {
      key: 'tracking',
      header: t('No. Resi'),
      hideOnMobile: true,
      render: (order) =>
        order.tracking ? (
          <a
            href={trackingUrl(order.tracking)}
            target="_blank"
            rel="noopener noreferrer"
            className="gh-mono"
            onClick={(event) => event.stopPropagation()}
          >
            {order.tracking}
          </a>
        ) : (
          <span className="text-muted-gh">-</span>
        ),
    },
    { key: 'date', header: t('Tanggal'), render: (order) => formatDate(order.date) },
    {
      key: 'summary',
      header: t('Produk'),
      hideOnMobile: true,
      render: (order) => <span className="gh-clamp">{order.summary}</span>,
    },
    { key: 'qty', header: t('Unit'), align: 'end', hideOnMobile: true },
    {
      key: 'status',
      header: t('Status'),
      render: (order) => <StatusBadge>{order.status}</StatusBadge>,
    },
    {
      key: 'revenue',
      header: 'Revenue',
      align: 'end',
      render: (order) => <strong>{showMoney ? formatRupiah(order.revenue) : '-'}</strong>,
    },
    {
      key: 'actions',
      header: <span className="visually-hidden">{t('Aksi')}</span>,
      align: 'end',
      render: (order) => (
        <button
          type="button"
          className="btn btn-sm btn-outline-secondary"
          aria-label={t('Lihat rincian pesanan {id}', { id: order.orderId })}
          onClick={(event) => {
            event.stopPropagation();
            setSelectedOrder(order);
          }}
        >
          <Icon name="eye" size={16} />
        </button>
      ),
    },
  ];

  return (
    <>
      <div className="row g-3 mb-4">
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label={t('Total pendapatan')}
            value={showMoney ? formatRupiah(cur.revenue) : t('Terbatas')}
            delta={showMoney ? growth(cur.revenue, prev.revenue) : undefined}
            hint={t('Tidak tersedia untuk peran ini')}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label={t('Pesanan selesai')}
            value={formatNumber(completedCount)}
            hint={t('dari {total} pesanan', { total: formatNumber(allOrders.length) })}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label={t('Unit terjual')}
            value={formatNumber(cur.units)}
            delta={growth(cur.units, prev.units)}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label={t('Dibatalkan')}
            value={formatNumber(cur.cancelled)}
            hint={t('{rate} dari pesanan', { rate: formatPercent(cur.cancelRate) })}
            tone={cur.cancelRate > 0.15 ? 'warn' : ''}
          />
        </div>
      </div>

      <SectionCard
        id="orders"
        flush
        title={t('Daftar transaksi')}
        subtitle={t('{count} pesanan ditampilkan', {
          count: formatNumber(visibleOrders.length),
        })}
        action={
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary gh-icon-text"
            onClick={handleExport}
          >
            <Icon name="download" size={16} /> {t('Ekspor CSV')}
          </button>
        }
      >
        <TableToolbar
          searchId="transaction-search"
          searchName="transactionSearch"
          searchLabel={t('Cari transaksi')}
          searchPlaceholder={t('Cari ID pesanan, no. resi, atau produk')}
          searchValue={query}
          onSearchChange={handleSearchChange}
        >
          <MultiFilter fields={filterFields} value={filters} onApply={setFilters} />
          <div className="gh-filter-select">
            <label htmlFor="transaction-sort" className="visually-hidden">
              {t('Urutkan transaksi')}
            </label>
            <select
              id="transaction-sort"
              name="transactionSort"
              className="form-select gh-input"
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value)}
            >
              {sortOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {t(option.label)}
                </option>
              ))}
            </select>
          </div>
        </TableToolbar>
        <DataTable
          caption={t('Daftar transaksi TikTok Shop')}
          columns={columns}
          rows={visibleOrders}
          pageSize={10}
          onRowClick={setSelectedOrder}
          emptyTitle={t('Tidak ada transaksi')}
          emptyText={t('Ubah kata kunci, status, atau periode.')}
        />
      </SectionCard>

      <ModalDialog
        open={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        size="lg"
        title={`${t('Pesanan')} ${selectedOrder?.orderId || ''}`}
        subtitle={
          selectedOrder
            ? `${formatDate(selectedOrder.date)} · ${selectedOrder.channel} · ${selectedOrder.province}`
            : ''
        }
        footer={
          selectedOrder && (
            <>
              {can('order.delete') && (
                <button
                  type="button"
                  className="btn btn-outline-danger me-auto gh-icon-text"
                  onClick={() => handleDelete(selectedOrder)}
                >
                  <Icon name="delete" size={18} /> {t('Hapus')}
                </button>
              )}
              <button
                type="button"
                className="btn btn-gold"
                onClick={() => setSelectedOrder(null)}
              >
                {t('Tutup')}
              </button>
            </>
          )
        }
      >
        {selectedOrder && (
          <>
            <div className="d-flex flex-wrap gap-2 mb-3">
              <StatusBadge>{selectedOrder.status}</StatusBadge>
              {selectedOrder.courier && (
                <span className="gh-badge gh-badge-neutral">{selectedOrder.courier}</span>
              )}
              {selectedOrder.payment && (
                <span className="gh-badge gh-badge-neutral">{selectedOrder.payment}</span>
              )}
              {selectedOrder.tracking && (
                <span className="gh-badge gh-badge-neutral">
                  {t('No. Resi')}:{' '}
                  <a
                    href={trackingUrl(selectedOrder.tracking)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="gh-mono"
                  >
                    {selectedOrder.tracking}
                  </a>
                </span>
              )}
            </div>
            <div
              className="table-responsive gh-scroll mb-3"
              tabIndex={0}
              role="region"
              aria-label={t('Barang dalam pesanan')}
            >
              <table className="table gh-table mb-0">
                <caption className="visually-hidden">{t('Barang dalam pesanan')}</caption>
                <thead>
                  <tr>
                    <th scope="col">{t('Produk')}</th>
                    <th scope="col">{t('Ukuran')}</th>
                    <th scope="col" className="text-end">
                      Qty
                    </th>
                    <th scope="col" className="text-end">
                      Revenue
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {selectedOrder.lines.map((line) => (
                    <tr key={line.key}>
                      <td>
                        {line.productName}
                        <span className="d-block gh-text-secondary text-muted-gh">
                          {line.sellerSku}
                        </span>
                      </td>
                      <td>{line.size}</td>
                      <td className="text-end">{line.qty}</td>
                      <td className="text-end">
                        {isValid(line) && showMoney
                          ? formatRupiah(lineRevenue(line))
                          : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {showMoney && (
              <>
                <dl className="row g-2 mb-0">
                  <div className="col-sm-4">
                    <dt className="fw-normal text-muted-gh">
                      {t('Total dibayar pembeli')}
                    </dt>
                    <dd className="fw-bold">{formatRupiah(selectedOrder.amount)}</dd>
                  </div>
                  <div className="col-sm-4">
                    <dt className="fw-normal text-muted-gh">{t('Biaya platform')}</dt>
                    <dd className="fw-bold">
                      {selectedFees
                        ? formatRupiah(Math.abs(selectedFees.total))
                        : selectedOrder.fee === null
                          ? t('Belum tersedia')
                          : formatRupiah(Math.abs(selectedOrder.fee))}
                    </dd>
                  </div>
                  <div className="col-sm-4">
                    <dt className="fw-normal text-muted-gh">{t('Revenue bersih')}</dt>
                    <dd className="fw-bold">{formatRupiah(selectedOrder.revenue)}</dd>
                  </div>
                </dl>
                {selectedFees && (
                  <div className="mt-3">
                    <div className="d-flex justify-content-between align-items-center mb-2">
                      <strong>{t('Rincian 41 biaya potongan platform')}</strong>
                      <span className="fw-bold">
                        {formatRupiah(Math.abs(selectedFees.total))}
                      </span>
                    </div>
                    <div
                      className="table-responsive gh-scroll"
                      style={{ maxHeight: 240 }}
                      tabIndex={0}
                      role="region"
                      aria-label={t('Rincian 41 biaya potongan platform')}
                    >
                      <table className="table table-sm gh-table mb-0">
                        <tbody>
                          {selectedFees.components.map((row, index) => (
                            <tr key={row.label}>
                              <td className="small">
                                <span className="text-muted-gh me-1">{index + 1}.</span>
                                {row.label}
                              </td>
                              <td
                                className={
                                  row.value < 0
                                    ? 'text-end small text-danger'
                                    : 'text-end small'
                                }
                              >
                                {formatRupiah(row.value)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr>
                            <th scope="row">{t('Total 41 komponen')}</th>
                            <th className="text-end">
                              {formatRupiah(Math.abs(selectedFees.total))}
                            </th>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                    <p className="small text-muted-gh mb-0 mt-2">
                      {t(
                        'Hanya 41 komponen ini yang mengurangi Omzet menjadi Revenue. Baris biaya lain tidak masuk laporan.',
                      )}
                    </p>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </ModalDialog>
    </>
  );
}

export default function TransactionsPage() {
  const { t } = useLanguage();
  useDocumentTitle(t('Transaksi'));
  return (
    <>
      <PageHeader
        title={t('Transaksi')}
        description={t('Telusuri seluruh transaksi TikTok Shop secara terpusat.')}
      />
      <NoDataGuard>
        <TransactionsContent />
      </NoDataGuard>
    </>
  );
}
