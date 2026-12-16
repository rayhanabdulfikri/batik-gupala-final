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
import useDocumentTitle from '../hooks/useDocumentTitle.js';
import usePeriodData from '../hooks/usePeriodData.js';
import AiInsightCard from '../ai/AiInsightCard.jsx';
import { getActivityTone } from '../utils/activity.js';
import { DEFAULT_CATEGORIES } from '../utils/constants.js';
import { getFeatureHelp } from '../utils/featureHelp.js';
import { buildInsights } from '../utils/metrics.js';
import { calculateReceivables } from '../utils/receivablesCalculator.js';
import { calculateWithdrawals } from '../utils/withdrawalCalculator.js';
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
  const {
    activity,
    orders,
    earnings,
    unsettled,
    unsettledAt,
    unsettledSnapshots,
    withdrawals,
    feeSummary,
    products,
    productCategories,
  } = useData();
  const period = usePeriodData();
  const {
    cur,
    ranking,
    pnl,
    trend,
    typeTotals,
    marketing,
    range,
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
    units: typeMap[category.label]?.units || 0,
    omzet: typeMap[category.label]?.omzet || 0,
  }));

  const receivablesCalc = calculateReceivables({
    orders,
    unsettled,
    earnings,
    unsettledAt,
    unsettledSnapshots,
    from: range.from || null,
    to: range.to || null,
    days: range.days || null,
  });
  const withdrawalsCalc = calculateWithdrawals({
    withdrawals,
    feeSummary,
    from: range.from || null,
    to: range.to || null,
    days: range.days || null,
  });
  const missingHpp = products.filter((product) => !product.hpp).length;
  const insights = buildInsights({ cur, ranking, pnl, hppMissing: missingHpp });

  const rankingColumns = [
    {
      key: 'rank',
      header: '#',
      render: (item) => <span className="gh-rank-number">{item.rank}</span>,
    },
    {
      key: 'name',
      header: t('Produk'),
      render: (item) => <strong>{item.name}</strong>,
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

      {/* Ringkasan Piutang TikTok & Ringkasan Penarikan */}
      <div className="row g-3 mb-4">
        <div className="col-lg-6">
          <SectionCard
            id="overview-receivables"
            className="h-100"
            title={t('Ringkasan Piutang TikTok')}
            subtitle={
              receivablesCalc.kpis.snapshotAt
                ? `Snapshot: ${receivablesCalc.kpis.snapshotAt}`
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
                  {showMoney
                    ? formatRupiah(receivablesCalc.kpis.totalReceivables)
                    : t('Terbatas')}
                </dd>
              </div>
              <div className="col-6">
                <dt className="fw-normal text-muted-gh">Jumlah Order ID</dt>
                <dd className="mb-0 fw-semibold">
                  {formatNumber(receivablesCalc.kpis.receivablesOrderCount)}
                </dd>
              </div>
              <div className="col-6">
                <dt className="fw-normal text-muted-gh">Status Dominan</dt>
                <dd className="mb-0 fw-semibold">
                  {receivablesCalc.kpis.dominantStatusName}
                </dd>
              </div>
              <div className="col-6">
                <dt className="fw-normal text-muted-gh">Tanggal Snapshot</dt>
                <dd className="mb-0 fw-semibold">
                  {receivablesCalc.kpis.snapshotAt || '-'}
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
                  {showMoney
                    ? formatRupiah(withdrawalsCalc.kpis.totalEarnings)
                    : t('Terbatas')}
                </dd>
              </div>
              <div className="col-6">
                <dt className="fw-normal text-muted-gh">Dana Ditarik ke Rekening</dt>
                <dd className="mb-0 fw-semibold">
                  {showMoney
                    ? formatRupiah(withdrawalsCalc.kpis.totalWithdrawal)
                    : t('Terbatas')}
                </dd>
              </div>
              <div className="col-6">
                <dt className="fw-normal text-muted-gh">Earnings Terakhir</dt>
                <dd className="mb-0 fw-semibold">
                  {withdrawalsCalc.kpis.latestEarnings
                    ? `${formatRupiah(withdrawalsCalc.kpis.latestEarnings.absAmount)} (${formatDate(withdrawalsCalc.kpis.latestEarnings.effectiveDate)})`
                    : '-'}
                </dd>
              </div>
              <div className="col-6">
                <dt className="fw-normal text-muted-gh">Withdrawal Terakhir</dt>
                <dd className="mb-0 fw-semibold">
                  {withdrawalsCalc.kpis.latestWithdrawal
                    ? `${formatRupiah(withdrawalsCalc.kpis.latestWithdrawal.absAmount)} (${formatDate(withdrawalsCalc.kpis.latestWithdrawal.effectiveDate)})`
                    : '-'}
                </dd>
              </div>
            </dl>
          </SectionCard>
        </div>
      </div>

      <div className="row g-3">
        <div className="col-lg-5">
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
                    <strong className="d-block">{item.name}</strong>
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

        <div className="col-lg-4">
          <AiInsightCard insights={insights} />
        </div>

        <div className="col-lg-3">
          <SectionCard id="activity" className="h-100" title={t('Aktivitas terbaru')}>
            <ul className="list-unstyled d-grid gap-3 mb-0">
              {activity.slice(0, 5).map((item) => (
                <li key={item.id} className="d-flex align-items-start gap-2">
                  <span
                    className={`gh-dot gh-dot-${getActivityTone(item)}`}
                    aria-hidden="true"
                  />
                  <div>
                    <strong className="d-block">{t(item.title)}</strong>
                    <span className="gh-text-secondary text-muted-gh">
                      {formatDateTime(item.time)}
                    </span>
                  </div>
                </li>
              ))}
              {activity.length === 0 && (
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
