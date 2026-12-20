import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import DataTable from '../components/DataTable.jsx';
import MultiFilter from '../components/MultiFilter.jsx';
import Icon from '../components/Icons.jsx';
import InfoTip from '../components/InfoTip.jsx';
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
import { getFeatureHelp } from '../utils/featureHelp.js';
import { buildFeeMaps, feeComponentsForOrder, growth, isReturn, isValid, lineRevenue, ORDER_STATUS_CATEGORIES } from '../utils/metrics.js';
import { resolveVariation } from '../utils/skuProductMap.js';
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
        substatus: line.substatus || '',
        cancelType: line.cancelType || '',
        orderType: line.orderType || '',
        cancelledAt: line.cancelledAt || '',
        cancelBy: line.cancelBy || '',
        cancelReason: line.cancelReason || '',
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
    if (!order.substatus && line.substatus) {
      order.substatus = line.substatus;
    }
    if (!order.cancelType && line.cancelType) {
      order.cancelType = line.cancelType;
    }
    if (!order.orderType && line.orderType) {
      order.orderType = line.orderType;
    }
    if (!order.cancelledAt && line.cancelledAt) {
      order.cancelledAt = line.cancelledAt;
    }
    if (!order.cancelBy && line.cancelBy) {
      order.cancelBy = line.cancelBy;
    }
    if (!order.cancelReason && line.cancelReason) {
      order.cancelReason = line.cancelReason;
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
    // Retur/Refund dibaca dari Cancelation/Return Type, bukan hanya Order Status,
    // karena retur yang selesai tetap berstatus "Selesai".
    const isReturnOrder = order.lines.some(isReturn);
    return {
      ...order,
      fee,
      summary,
      isReturnOrder,
      statusCategory: isReturnOrder ? 'Return/Refund' : order.status,
    };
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

// "2026-10-12 17:14:17" → "12 Okt 2026 · 17:14"
const formatCancelAt = (value) =>
  value ? `${formatDate(value.slice(0, 10))} · ${value.slice(11, 16)}` : '-';

function TransactionsContent() {
  const { t } = useLanguage();
  const { can } = useAuth();
  const { notify, confirm } = useUI();
  const { earnings, unsettled, deleteOrder } = useData();
  const { lines, cur, prev, prevLabel } = usePeriodData();
  const [params, setParams] = useSearchParams();
  const queryParam = params.get('q') || '';
  const [query, setQuery] = useState(queryParam);
  const [filters, setFilters] = useState({
    statuses: [],
    cancelBy: [],
    cancelReason: 'all',
    channels: [],
    province: 'all',
    amount: { min: '', max: '' },
  });
  const [sortBy, setSortBy] = useState('date-desc');
  const [selectedOrder, setSelectedOrder] = useState(null);
  const debouncedQuery = useDebounce(query).toLowerCase();
  const showMoney = can('finance.view');

  // Pencarian global di topbar hanya mengubah ?q= pada URL. Komponen tidak
  // dipasang ulang saat path tetap, jadi kata kunci perlu disinkronkan agar
  // hasil langsung tampil tanpa refresh.
  useEffect(() => {
    if (queryParam) {
      setQuery(queryParam);
    }
  }, [queryParam]);

  // Kolom Produk memakai Variation dari master SKU (tabel sku) bila tersedia;
  // kalau SKU belum ada di master, tetap pakai nama dari Seller SKU.
  const lineLabel = (line) => line.skuVariation || resolveVariation(line) || line.productName;
  const orderLabel = (order) => {
    const extra = order.lines.length - 1;
    const first = lineLabel(order.lines[0]);
    return extra > 0 ? `${first} +${extra}` : first;
  };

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
        filters.statuses.length === 0 ||
        filters.statuses.includes(order.statusCategory);
      const matchesCancelBy =
        filters.cancelBy.length === 0 || filters.cancelBy.includes(order.cancelBy);
      const matchesCancelReason =
        filters.cancelReason === 'all' || order.cancelReason === filters.cancelReason;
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
          `${lineLabel(line)} ${line.productName} ${line.sellerSku}`
            .toLowerCase()
            .includes(debouncedQuery),
        );
      return (
        matchesStatus &&
        matchesCancelBy &&
        matchesCancelReason &&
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
  // Pilihan status selalu lengkap: 4 Order Status + Return/Refund, walau belum ada datanya.
  const statusOptions = useMemo(() => {
    const present = new Set(allOrders.map((order) => order.statusCategory).filter(Boolean));
    const extras = [...present].filter(
      (status) => !ORDER_STATUS_CATEGORIES.includes(status),
    );
    return [...ORDER_STATUS_CATEGORIES, ...extras].map((value) => ({
      value,
      label: value,
    }));
  }, [allOrders]);
  const filterFields = [
    {
      key: 'statuses',
      label: 'Status pesanan',
      type: 'checkbox',
      options: statusOptions,
    },
    {
      key: 'cancelBy',
      label: 'Dibatalkan oleh',
      type: 'checkbox',
      options: toOptions(allOrders.map((order) => order.cancelBy)),
    },
    {
      key: 'cancelReason',
      label: 'Alasan pembatalan',
      type: 'select',
      options: [
        { value: 'all', label: 'Semua alasan' },
        ...toOptions(allOrders.map((order) => order.cancelReason)).sort((a, b) =>
          a.label.localeCompare(b.label),
        ),
      ],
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
  const completedCount = allOrders.filter(
    (order) => order.statusCategory === 'Selesai',
  ).length;

  // Tampilkan tanggal pembanding secara eksplisit, bukan hanya "periode pembanding".
  const compareLabel = prevLabel ? t('vs {range}', { range: prevLabel }) : undefined;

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
        Status: order.statusCategory,
        'Order Status': order.status,
        Substatus: order.substatus || '',
        'Tipe pembatalan/retur': order.cancelType || '',
        'Tipe pesanan': order.orderType || '',
        'Waktu pembatalan': order.cancelledAt || '',
        'Dibatalkan oleh': order.cancelBy || '',
        'Alasan pembatalan': order.cancelReason || '',
        'No. Resi': order.tracking || '',
        Produk: orderLabel(order),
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
      render: (order) => (
        <span className="gh-clamp" title={orderLabel(order)}>
          {orderLabel(order)}
        </span>
      ),
    },
    { key: 'qty', header: t('Unit'), align: 'end', hideOnMobile: true },
    {
      key: 'status',
      header: t('Status'),
      render: (order) => (
        <div className="d-flex flex-column align-items-start gap-1">
          <StatusBadge>{order.status}</StatusBadge>
          {order.substatus && order.substatus !== order.status && (
            <span className="gh-text-secondary text-muted-gh small">
              {order.substatus}
            </span>
          )}
          {order.isReturnOrder && <StatusBadge tone="warning">Return/Refund</StatusBadge>}
        </div>
      ),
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
            compareLabel={compareLabel}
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
            compareLabel={compareLabel}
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
              {selectedOrder.substatus && (
                <span className="gh-badge gh-badge-neutral">
                  {selectedOrder.substatus}
                </span>
              )}
              {selectedOrder.cancelType && (
                <span className="gh-badge gh-badge-neutral">
                  {t('Tipe pembatalan/retur')}: {selectedOrder.cancelType}
                </span>
              )}
              {/pre.?order/i.test(selectedOrder.orderType || '') && (
                <span className="gh-badge gh-badge-neutral">{t('Pre-order')}</span>
              )}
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
            {(selectedOrder.cancelBy ||
              selectedOrder.cancelReason ||
              selectedOrder.cancelledAt) && (
              <dl className="row g-2 mb-3 small">
                <div className="col-sm-4">
                  <dt className="fw-normal text-muted-gh">{t('Waktu pembatalan')}</dt>
                  <dd className="mb-0">{formatCancelAt(selectedOrder.cancelledAt)}</dd>
                </div>
                <div className="col-sm-4">
                  <dt className="fw-normal text-muted-gh">{t('Dibatalkan oleh')}</dt>
                  <dd className="mb-0">{selectedOrder.cancelBy || '-'}</dd>
                </div>
                <div className="col-sm-4">
                  <dt className="fw-normal text-muted-gh">{t('Alasan pembatalan')}</dt>
                  <dd className="mb-0">{selectedOrder.cancelReason || '-'}</dd>
                </div>
              </dl>
            )}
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
                    <th scope="col">
                      {t('Produk')}
                      <InfoTip text={getFeatureHelp(t('Produk'))} />
                    </th>
                    <th scope="col">
                      {t('Ukuran')}
                      <InfoTip text={getFeatureHelp(t('Ukuran'))} />
                    </th>
                    <th scope="col" className="text-end">
                      Qty
                      <InfoTip text={getFeatureHelp('Qty')} align="end" />
                    </th>
                    <th scope="col" className="text-end">
                      Revenue
                      <InfoTip text={getFeatureHelp('Revenue')} align="end" />
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {selectedOrder.lines.map((line) => (
                    <tr key={line.key}>
                      <td>
                        {lineLabel(line)}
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
                {!selectedFees && (
                  <p className="small text-muted-gh mb-0 mt-3">
                    {t(
                      'Rincian 41 biaya per komponen belum tersedia untuk pesanan ini. Impor file Pendapatan/Status Pembayaran yang memuat kolom biaya platform.',
                    )}
                  </p>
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
