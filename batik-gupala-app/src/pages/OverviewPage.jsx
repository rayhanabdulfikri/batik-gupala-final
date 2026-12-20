import { Link } from 'react-router-dom';
import DataTable from '../components/DataTable.jsx';
import Icon from '../components/Icons.jsx';
import InfoTip from '../components/InfoTip.jsx';
import NoDataGuard from '../components/NoDataGuard.jsx';
import PageHeader from '../components/PageHeader.jsx';
import SectionCard from '../components/SectionCard.jsx';
import StatCard from '../components/StatCard.jsx';
import { TrendChart } from '../components/Charts.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useData } from '../contexts/DataContext.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import useApiQuery from '../hooks/useApiQuery.js';
import useDocumentTitle from '../hooks/useDocumentTitle.js';
import usePeriodData from '../hooks/usePeriodData.js';
import { activityApi, fundsApi } from '../services/api.js';
import { getActivityTone } from '../utils/activity.js';
import { DEFAULT_CATEGORIES } from '../utils/constants.js';
import { getFeatureHelp } from '../utils/featureHelp.js';
import {
  formatCompactRupiah,
  formatDate,
  formatDateRange,
  formatDateTime,
  formatNumber,
  formatPercent,
  formatRupiah,
} from '../utils/format.js';

function StatsRow({ cur, showMoney }) {
  const { t } = useLanguage();
  return (
    <div className="row g-3 mb-4">
      <div className="col-12 col-sm-6 col-xl-3">
        <StatCard
          label={t('Omzet')}
          value={showMoney ? formatRupiah(cur.omzet) : t('Terbatas')}
          hint={t('Omzet setelah pembatalan & retur')}
        />
      </div>
      <div className="col-12 col-sm-6 col-xl-3">
        <StatCard label={t('Jumlah order')} value={formatNumber(cur.orders)} />
      </div>
      <div className="col-12 col-sm-6 col-xl-3">
        <StatCard label={t('Unit terjual')} value={formatNumber(cur.units)} />
      </div>
      <div className="col-12 col-sm-6 col-xl-3">
        <StatCard
          label={t('Pembatalan')}
          value={formatNumber(cur.cancelled)}
          hint={t('{rate} dari seluruh pesanan', { rate: formatPercent(cur.cancelRate) })}
        />
      </div>
    </div>
  );
}

function OverviewContent() {
  const { t } = useLanguage();
  const { can } = useAuth();
  const { activity, productCategories } = useData();
  const period = usePeriodData();
  const {
    cur,
    ranking,
    pnl,
    trend,
    typeTotals,
    marketing,
    range,
    cancelled,
    cancelledProducts,
    cancelledTypes,
  } = period;
  const showMoney = can('finance.view');
  const totalUnits = ranking.reduce((sum, item) => sum + item.units, 0);
  const costPerUnit = totalUnits ? marketing.total / totalUnits : 0;
  const revenuePerUnit = cur.units ? cur.revenue / cur.units : 0;
  const netProfitPerUnit =
    cur.units && pnl ? (pnl.grossProfit - marketing.total) / cur.units : 0;
  const productRows = ranking.map((item) => ({
    ...item,
    adCost: costPerUnit * item.units,
    netProfit: item.revenue - item.hppTotal - costPerUnit * item.units,
  }));
  const typeMap = Object.fromEntries(typeTotals.map((item) => [item.name, item]));
  const categories =
    Array.isArray(productCategories) && productCategories.length
      ? productCategories
      : DEFAULT_CATEGORIES;
  const typeRows = categories.map((category) => ({
    name: category.label,
    units: typeMap[String(category.code).toUpperCase()]?.units || 0,
    omzet: typeMap[String(category.code).toUpperCase()]?.omzet || 0,
  }));
  // Kode kategori dari pesanan yang belum terdaftar tetap ditampilkan agar total omzet lengkap.
  const knownCodes = new Set(
    categories.map((category) => String(category.code).toUpperCase()),
  );
  typeTotals.forEach((item) => {
    if (!knownCodes.has(item.name)) {
      typeRows.push({ name: item.name, units: item.units, omzet: item.omzet });
    }
  });
  const cancelledTypeMap = Object.fromEntries(
    cancelledTypes.byType.map((item) => [String(item.code).toUpperCase(), item]),
  );
  const cancelledTypeRows = categories.map((category) => {
    const bucket = cancelledTypeMap[String(category.code).toUpperCase()];
    return {
      name: category.label,
      units: bucket?.units || 0,
      nominal: bucket?.nominal || 0,
    };
  });
  cancelledTypes.byType.forEach((item) => {
    if (!knownCodes.has(String(item.code).toUpperCase())) {
      cancelledTypeRows.push({
        name: item.label,
        units: item.units,
        nominal: item.nominal,
      });
    }
  });

  // Ringkasan piutang & penarikan dihitung server dari database (sama dengan halaman Dana TikTok),
  // bukan dari salinan browser yang bisa tidak lengkap.
  const daysKey = (range.days || []).join(',');
  const receivablesQuery = useApiQuery(
    () => fundsApi.getReceivables({ from: range.from, to: range.to, days: range.days }),
    [range.from, range.to, daysKey],
  );
  const withdrawalsQuery = useApiQuery(
    () => fundsApi.getWithdrawals({ from: range.from, to: range.to, days: range.days }),
    [range.from, range.to, daysKey],
  );
  const recData = receivablesQuery.data;
  const receivablesKpi = {
    totalReceivables: recData?.ringkasan?.totalPiutang ?? 0,
    receivablesOrderCount: recData?.ringkasan?.jumlahPesanan ?? 0,
    dominantStatusName: recData?.ringkasan?.statusDominan ?? '-',
    snapshotAt: recData?.snapshot?.waktuPengunduhan ?? null,
  };
  const wdData = withdrawalsQuery.data;
  const latestTransaction = (jenis) => {
    const list = (wdData?.transaksi || []).filter((item) => item.jenis === jenis);
    const latest = list.find((item) => item.berhasil) || list[0];
    return latest
      ? { absAmount: Math.abs(latest.nominal), effectiveDate: latest.tanggalEfektif }
      : null;
  };
  const withdrawalsKpi = {
    totalEarnings: wdData?.ringkasan?.totalEarnings ?? 0,
    totalWithdrawal: wdData?.ringkasan?.totalWithdrawal ?? 0,
    latestEarnings: latestTransaction('Earnings'),
    latestWithdrawal: latestTransaction('Withdrawal'),
  };
  const recLoading = receivablesQuery.isLoading;
  const wdLoading = withdrawalsQuery.isLoading;
  // Aktivitas terbaru: Superadmin membaca log server (semua pengguna, termasuk Executive),
  // peran lain memakai log lokal browser masing-masing.
  const canViewActivity = can('page.activity');
  const activityQuery = useApiQuery(
    () =>
      canViewActivity
        ? activityApi.list({ limit: 5 })
        : Promise.resolve({ data: [] }),
    [canViewActivity],
  );
  const serverActivity = Array.isArray(activityQuery.data)
    ? activityQuery.data
    : [];
  const recentActivity = (
    serverActivity.length > 0
      ? serverActivity.map((item) => ({
          id: `api-${item.id}`,
          title: item.judul,
          detail: item.detail,
          time: item.waktu,
          level: { sukses: 'success', peringatan: 'warning', galat: 'danger' }[item.level] || item.level,
          actor: item.pengguna?.nama || item.pengguna?.email || null,
        }))
      : activity
  ).slice(0, 5);
  const rankingColumns = [
    {
      key: 'rank',
      header: '#',
      render: (item) => <span className="gh-rank-number">{item.rank}</span>,
    },
    {
      key: 'name',
      header: t('Produk'),
      render: (item) => (
        <strong title={item.fullName || item.name}>{item.name}</strong>
      ),
    },
    {
      key: 'omzet',
      header: t('Omzet'),
      align: 'end',
      render: (item) => formatRupiah(item.omzet),
    },
    {
      key: 'units',
      header: t('Qty'),
      align: 'end',
      render: (item) => formatNumber(item.units),
    },
    {
      key: 'share',
      header: t('% Omzet'),
      align: 'end',
      render: (item) => formatPercent(item.share),
    },
    {
      key: 'hppTotal',
      header: t('HPP'),
      align: 'end',
      hideOnMobile: true,
      render: (item) => formatRupiah(item.hppTotal),
    },
    {
      key: 'revenue',
      header: t('Revenue'),
      align: 'end',
      hideOnMobile: true,
      render: (item) => formatRupiah(item.revenue),
    },
    {
      key: 'netProfit',
      header: t('Net Profit'),
      align: 'end',
      render: (item) => (
        <strong className={item.netProfit < 0 ? 'text-danger-gh' : 'text-success-gh'}>
          {formatRupiah(item.netProfit)}
        </strong>
      ),
    },
  ];

  const cancelledColumns = [
    {
      key: 'rank',
      header: '#',
      render: (item) => <span className="gh-rank-number">{item.rank}</span>,
    },
    {
      key: 'name',
      header: t('Produk'),
      render: (item) => (
        <strong title={item.fullName || item.name}>{item.name}</strong>
      ),
    },
    {
      key: 'nominal',
      header: t('Nominal'),
      align: 'end',
      render: (item) => formatRupiah(item.nominal),
    },
    {
      key: 'units',
      header: t('Qty'),
      align: 'end',
      render: (item) => formatNumber(item.units),
    },
    {
      key: 'share',
      header: t('% Nominal'),
      align: 'end',
      render: (item) => formatPercent(item.share),
    },
  ];

  return (
    <>
      <StatsRow cur={cur} showMoney={showMoney} />

      <div className="row g-3 mb-3">
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label="Revenue"
            value={showMoney ? formatRupiah(cur.revenue) : t('Terbatas')}
            hint={t('Omzet dikurangi total biaya platform')}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label={t('HPP')}
            value={showMoney ? formatRupiah(pnl?.hpp.total || 0) : t('Terbatas')}
            hint={
              pnl?.hpp.missing.length
                ? t('{count} SKU belum memiliki HPP', { count: pnl.hpp.missing.length })
                : t('Seluruh SKU memiliki HPP')
            }
            tone={pnl?.hpp.missing.length ? 'warn' : ''}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label={t('GPM (laba kotor)')}
            value={showMoney ? formatRupiah(pnl?.grossProfit || 0) : t('Terbatas')}
            hint={t('Margin kotor {value}', {
              value: formatPercent(pnl?.grossMargin),
            })}
            tone={pnl?.grossProfit < 0 ? 'warn' : ''}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label={t('Total fee platform')}
            value={showMoney ? formatRupiah(pnl?.fees.total || 0) : t('Terbatas')}
            hint={
              pnl?.fees.estimated > 0
                ? t('{count} pesanan memakai estimasi', { count: pnl.fees.estimated })
                : t('Sesuai data biaya platform')
            }
            tone={pnl?.fees.estimated > 0 ? 'warn' : ''}
          />
        </div>
      </div>

      <div className="row g-3 mb-4">
        <div className="col-12 col-sm-6 col-xl-4">
          <StatCard
            label="Cost/Product"
            value={showMoney ? formatRupiah(costPerUnit) : t('Terbatas')}
            hint={t('Biaya iklan {value} ÷ {units} unit', {
              value: formatRupiah(marketing.total),
              units: formatNumber(totalUnits),
            })}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-4">
          <StatCard
            label="Revenue/Product"
            value={showMoney ? formatRupiah(revenuePerUnit) : t('Terbatas')}
            hint={t('Dari {units} produk berhasil terjual', {
              units: formatNumber(cur.units),
            })}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-4">
          <StatCard
            label="Net Profit/Product"
            value={showMoney ? formatRupiah(netProfitPerUnit) : t('Terbatas')}
            hint={t('Laba kotor dikurangi biaya iklan')}
            tone={netProfitPerUnit < 0 ? 'warn' : ''}
          />
        </div>
      </div>

      <div className="row g-3 mb-4">
        <div className="col-12">
          <SectionCard
            id="trend"
            title={t('Tren pendapatan')}
            subtitle={t('Pendapatan harian · {range}', {
              range: formatDateRange(range.from, range.to),
            })}
          >
            <TrendChart
              data={trend}
              currentLabel={t('Periode berjalan')}
              showPrev={false}
            />
          </SectionCard>
        </div>
      </div>

      <SectionCard
        id="product-ranking"
        className="mb-4"
        flush
        title={t('Ranking produk')}
        subtitle={t('Nominal omzet, kuantitas, dan persentase dari total omzet')}
      >
        <DataTable
          caption={t('Ranking produk berdasarkan omzet')}
          columns={rankingColumns}
          rows={productRows}
          rowKey="key"
          pageSize={8}
          emptyTitle={t('Belum ada produk terjual')}
        />
      </SectionCard>

      <SectionCard
        id="product-types"
        className="mb-4"
        title={t('Produk terjual per jenis')}
        subtitle={t('KMJ masuk Kemeja, HEM masuk Hem, KAIN masuk Kain')}
      >
        <div className="table-responsive gh-scroll" tabIndex={0} role="region">
          <table className="table gh-table mb-0">
            <caption className="visually-hidden">
              {t('Kuantitas dan nominal omzet per jenis produk')}
            </caption>
            <thead>
              <tr>
                <th scope="col">
                  {t('Jenis produk')}
                  <InfoTip text={getFeatureHelp(t('Jenis produk'))} />
                </th>
                <th scope="col" className="text-end">
                  Qty
                  <InfoTip text={getFeatureHelp('Qty')} align="end" />
                </th>
                <th scope="col" className="text-end">
                  {t('Nominal Omzet')}
                  <InfoTip text={getFeatureHelp(t('Nominal Omzet'))} align="end" />
                </th>
                <th scope="col" className="text-end">
                  {t('% Omzet')}
                  <InfoTip text={getFeatureHelp(t('% Omzet'))} align="end" />
                </th>
              </tr>
            </thead>
            <tbody>
              {typeRows.map((row) => (
                <tr key={row.name}>
                  <th scope="row">{row.name}</th>
                  <td className="text-end">{formatNumber(row.units)}</td>
                  <td className="text-end">{formatRupiah(row.omzet)}</td>
                  <td className="text-end">
                    {formatPercent(cur.omzet ? row.omzet / cur.omzet : null)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <SectionCard
        id="cancelled-orders"
        className="mb-4"
        title={t('Pesanan dibatalkan')}
        subtitle={t(
          'Nominal, kuantitas, dan persentase dihitung dengan variabel yang sama seperti pesanan berhasil',
        )}
      >
        <div className="row g-3 mb-3">
          <div className="col-12 col-sm-6 col-xl-3">
            <StatCard
              label={t('Nominal dibatalkan')}
              value={showMoney ? formatRupiah(cancelled.nominal) : t('Terbatas')}
              hint={t('Subtotal setelah diskon penjual')}
            />
          </div>
          <div className="col-12 col-sm-6 col-xl-3">
            <StatCard
              label={t('Jumlah order dibatalkan')}
              value={formatNumber(cancelled.orders)}
              hint={t('{rate} dari seluruh pesanan', {
                rate: formatPercent(cur.cancelRate),
              })}
            />
          </div>
          <div className="col-12 col-sm-6 col-xl-3">
            <StatCard
              label={t('Qty dibatalkan')}
              value={formatNumber(cancelled.units)}
              hint={t('Quantity dikurangi quantity retur')}
            />
          </div>
          <div className="col-12 col-sm-6 col-xl-3">
            <StatCard
              label={t('% Nominal dari omzet kotor')}
              value={formatPercent(
                cur.omzet + cancelled.nominal
                  ? cancelled.nominal / (cur.omzet + cancelled.nominal)
                  : null,
              )}
              hint={t('Dibanding seluruh omzet sebelum pembatalan')}
            />
          </div>
        </div>

        <div className="row g-3">
          <div className="col-lg-7">
            <h3 className="h6 mb-2">{t('Ranking produk dibatalkan')}</h3>
            <DataTable
              caption={t('Ranking produk berdasarkan nominal pembatalan')}
              columns={cancelledColumns}
              rows={cancelledProducts}
              rowKey="key"
              pageSize={6}
              emptyTitle={t('Tidak ada pesanan dibatalkan')}
            />
          </div>
          <div className="col-lg-5">
            <h3 className="h6 mb-2">{t('Produk dibatalkan per jenis')}</h3>
            <div className="table-responsive gh-scroll" tabIndex={0} role="region">
              <table className="table gh-table mb-0">
                <caption className="visually-hidden">
                  {t('Kuantitas dan nominal pembatalan per jenis produk')}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">{t('Jenis produk')}</th>
                    <th scope="col" className="text-end">
                      Qty
                    </th>
                    <th scope="col" className="text-end">
                      {t('Nominal')}
                    </th>
                    <th scope="col" className="text-end">
                      %
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {cancelledTypeRows.map((row) => (
                    <tr key={row.name}>
                      <th scope="row">{row.name}</th>
                      <td className="text-end">{formatNumber(row.units)}</td>
                      <td className="text-end">{formatRupiah(row.nominal)}</td>
                      <td className="text-end">
                        {formatPercent(
                          cancelled.nominal ? row.nominal / cancelled.nominal : null,
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </SectionCard>

      {/* Ringkasan Piutang TikTok & Ringkasan Penarikan */}
      <div className="row g-3 mb-4">
        <div className="col-lg-6">
          <SectionCard
            id="overview-receivables"
            className="h-100"
            title={t('Ringkasan Piutang TikTok')}
            subtitle={
              receivablesKpi.snapshotAt
                ? `Snapshot: ${receivablesKpi.snapshotAt}`
                : 'Posisi saldo piutang saat ini'
            }
            action={
              <Link
                to="/funds?tab=receivables"
                className="btn btn-sm btn-outline-secondary gh-icon-text"
              >
                {t('Lihat Piutang')} <Icon name="arrowRight" size={14} />
              </Link>
            }
          >
            <dl className="row g-2 mb-0 small">
              <div className="col-6">
                <dt className="fw-normal text-muted-gh">Total Piutang</dt>
                <dd className="mb-0 fw-semibold">
                  {recLoading
                    ? '…'
                    : showMoney
                      ? formatRupiah(receivablesKpi.totalReceivables)
                      : t('Terbatas')}
                </dd>
              </div>
              <div className="col-6">
                <dt className="fw-normal text-muted-gh">Jumlah Order ID</dt>
                <dd className="mb-0 fw-semibold">
                  {recLoading ? '…' : formatNumber(receivablesKpi.receivablesOrderCount)}
                </dd>
              </div>
              <div className="col-6">
                <dt className="fw-normal text-muted-gh">Status Dominan</dt>
                <dd className="mb-0 fw-semibold">
                  {recLoading ? '…' : receivablesKpi.dominantStatusName}
                </dd>
              </div>
              <div className="col-6">
                <dt className="fw-normal text-muted-gh">Tanggal Snapshot</dt>
                <dd className="mb-0 fw-semibold">
                  {recLoading ? '…' : receivablesKpi.snapshotAt || '-'}
                </dd>
              </div>
            </dl>
          </SectionCard>
        </div>
        <div className="col-lg-6">
          <SectionCard
            id="overview-withdrawals"
            className="h-100"
            title={t('Ringkasan Penarikan & Settlement')}
            subtitle={`Periode: ${formatDateRange(range.from, range.to)}`}
            action={
              <Link
                to="/funds?tab=withdrawals"
                className="btn btn-sm btn-outline-secondary gh-icon-text"
              >
                {t('Lihat Penarikan')} <Icon name="arrowRight" size={14} />
              </Link>
            }
          >
            <dl className="row g-2 mb-0 small">
              <div className="col-6">
                <dt className="fw-normal text-muted-gh">Dana Masuk Saldo (Earnings)</dt>
                <dd className="mb-0 fw-semibold">
                  {wdLoading
                    ? '…'
                    : showMoney
                      ? formatRupiah(withdrawalsKpi.totalEarnings)
                      : t('Terbatas')}
                </dd>
              </div>
              <div className="col-6">
                <dt className="fw-normal text-muted-gh">Dana Ditarik ke Rekening</dt>
                <dd className="mb-0 fw-semibold">
                  {wdLoading
                    ? '…'
                    : showMoney
                      ? formatRupiah(withdrawalsKpi.totalWithdrawal)
                      : t('Terbatas')}
                </dd>
              </div>
              <div className="col-6">
                <dt className="fw-normal text-muted-gh">Earnings Terakhir</dt>
                <dd className="mb-0 fw-semibold">
                  {wdLoading
                    ? '…'
                    : withdrawalsKpi.latestEarnings
                      ? `${formatRupiah(withdrawalsKpi.latestEarnings.absAmount)} (${formatDate(withdrawalsKpi.latestEarnings.effectiveDate)})`
                      : '-'}
                </dd>
              </div>
              <div className="col-6">
                <dt className="fw-normal text-muted-gh">Withdrawal Terakhir</dt>
                <dd className="mb-0 fw-semibold">
                  {wdLoading
                    ? '…'
                    : withdrawalsKpi.latestWithdrawal
                      ? `${formatRupiah(withdrawalsKpi.latestWithdrawal.absAmount)} (${formatDate(withdrawalsKpi.latestWithdrawal.effectiveDate)})`
                      : '-'}
                </dd>
              </div>
            </dl>
          </SectionCard>
        </div>
      </div>

      <div className="row g-3">
        <div className="col-lg-7">
          <SectionCard
            id="top-products"
            className="h-100"
            title={t('Produk terlaris')}
            action={
              can('finance.view') && (
                <Link to="/analytics" className="gh-link">
                  {t('Lihat semua')}
                </Link>
              )
            }
          >
            <ol className="list-unstyled d-grid gap-3 mb-0">
              {ranking.slice(0, 5).map((item) => (
                <li key={item.key} className="d-flex align-items-center gap-3">
                  <span className="gh-rank-number">{item.rank}</span>
                  <div className="flex-grow-1">
                    <strong className="d-block" title={item.fullName || item.name}>
                      {item.name}
                    </strong>
                    <span className="gh-text-secondary text-muted-gh">
                      {t('{units} pcs · {share} kontribusi', {
                        units: formatNumber(item.units),
                        share: formatPercent(item.share),
                      })}
                    </span>
                  </div>
                  {showMoney && <strong>{formatCompactRupiah(item.revenue)}</strong>}
                </li>
              ))}
            </ol>
          </SectionCard>
        </div>

        <div className="col-lg-5">
          <SectionCard id="activity" className="h-100" title={t('Aktivitas terbaru')}>
            <ul className="list-unstyled d-grid gap-3 mb-0">
              {recentActivity.map((item) => (
                <li key={item.id} className="d-flex align-items-start gap-2">
                  <span
                    className={`gh-dot gh-dot-${getActivityTone(item)}`}
                    aria-hidden="true"
                  />
                  <div>
                    <strong className="d-block">{t(item.title)}</strong>
                    <span className="gh-text-secondary text-muted-gh">
                      {item.actor ? `${item.actor} · ` : ''}
                      {formatDateTime(item.time)}
                    </span>
                  </div>
                </li>
              ))}
              {recentActivity.length === 0 && (
                <li className="text-muted-gh">{t('Belum ada aktivitas.')}</li>
              )}
            </ul>
          </SectionCard>
        </div>
      </div>
    </>
  );
}

export default function OverviewPage() {
  const { t } = useLanguage();
  const { user, can } = useAuth();
  useDocumentTitle(t('Ringkasan'));

  return (
    <>
      <PageHeader
        title={t('Performa bisnis Anda, dalam satu pandangan.')}
        description={t('Halo, {name}. Ringkasan penjualan TikTok Shop Batik Gupala.', {
          name: user.name.split(' ')[0],
        })}
        actions={
          <>
            {can('finance.view') && (
              <Link to="/reports" className="btn btn-outline-secondary gh-icon-text">
                <Icon name="download" size={18} /> {t('Ekspor laporan')}
              </Link>
            )}
          </>
        }
      />
      <NoDataGuard>
        <OverviewContent />
      </NoDataGuard>
    </>
  );
}
