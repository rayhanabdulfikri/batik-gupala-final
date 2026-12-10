import { Link } from 'react-router-dom';
import DeltaBadge from '../components/DeltaBadge.jsx';
import Icon from '../components/Icons.jsx';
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
import { buildInsights, growth } from '../utils/metrics.js';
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

function StatsRow({ cur, prev, showMoney }) {
  const { t } = useLanguage();
  return (
    <div className="row g-3 mb-4">
      <div className="col-12 col-sm-6 col-xl-3">
        <StatCard
          label={t('Revenue')}
          value={showMoney ? formatRupiah(cur.revenue) : t('Terbatas')}
          delta={showMoney ? growth(cur.revenue, prev.revenue) : undefined}
          hint={t('Tidak tersedia untuk peran ini')}
        />
      </div>
      <div className="col-12 col-sm-6 col-xl-3">
        <StatCard
          label={t('Jumlah order')}
          value={formatNumber(cur.orders)}
          delta={growth(cur.orders, prev.orders)}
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
  } = useData();
  const period = usePeriodData();
  const { cur, prev, ranking, pnl, trend, range, prevRange } = period;
  const showMoney = can('finance.view');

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
  const insights = buildInsights({ cur, prev, ranking, pnl, hppMissing: missingHpp });
  const difference = cur.revenue - prev.revenue;
  const isGrowing = difference >= 0;

  return (
    <>
      <StatsRow cur={cur} prev={prev} showMoney={showMoney} />

      <div className="row g-3 mb-4">
        <div className="col-lg-8">
          <SectionCard
            id="trend"
            title={t('Tren pendapatan')}
            subtitle={t('Pendapatan harian · {current} dibanding {previous}', {
              current: formatDateRange(range.from, range.to),
              previous: formatDateRange(prevRange.from, prevRange.to),
            })}
          >
            <TrendChart
              data={trend}
              currentLabel={t('Periode berjalan')}
              prevLabel={t('Periode pembanding')}
            />
          </SectionCard>
        </div>
        <div className="col-lg-4">
          <SectionCard
            id="compare"
            className="h-100"
            title={t('Perbandingan periode')}
            subtitle={
              isGrowing
                ? t('Pertumbuhan yang terukur')
                : t('Penurunan yang perlu diperhatikan')
            }
          >
            <dl className="d-grid gap-2 mb-3">
              <div className="d-flex justify-content-between gap-2">
                <dt className="fw-normal text-muted-gh">{t('Periode pembanding')}</dt>
                <dd className="mb-0">{formatDateRange(prevRange.from, prevRange.to)}</dd>
              </div>
              <div className="d-flex justify-content-between gap-2">
                <dt className="fw-normal text-muted-gh">{t('Revenue pembanding')}</dt>
                <dd className="mb-0 fw-semibold">{formatRupiah(prev.revenue)}</dd>
              </div>
              <div className="d-flex justify-content-between gap-2">
                <dt className="fw-normal text-muted-gh">{t('Revenue berjalan')}</dt>
                <dd className="mb-0 fw-semibold">{formatRupiah(cur.revenue)}</dd>
              </div>
            </dl>
            <div
              className={`gh-callout ${isGrowing ? 'gh-callout-up' : 'gh-callout-down'}`}
            >
              <span className="gh-text-secondary">{t('Selisih pendapatan')}</span>
              <strong className="gh-callout-value">
                {isGrowing ? '+' : '-'}
                {formatRupiah(Math.abs(difference))}
              </strong>
              <DeltaBadge value={growth(cur.revenue, prev.revenue)} />
            </div>
            <div className="gh-callout gh-callout-gold mt-2">
              <span className="gh-text-secondary">{t('Piutang TikTok (Snapshot)')}</span>
              <strong className="gh-callout-value">
                {showMoney ? formatRupiah(receivablesCalc.kpis.totalReceivables) : t('Terbatas')}
              </strong>
              <span className="gh-text-micro text-muted-gh">
                {t('{orders} order · Dominan: {status}', {
                  orders: receivablesCalc.kpis.receivablesOrderCount,
                  status: receivablesCalc.kpis.dominantStatusName,
                })}
                {receivablesCalc.kpis.snapshotAt && ` · ${receivablesCalc.kpis.snapshotAt}`}
              </span>
            </div>
          </SectionCard>
        </div>
      </div>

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
              <Link to="/receivables" className="btn btn-sm btn-outline-secondary gh-icon-text">
                {t('Lihat Piutang')} <Icon name="arrowRight" size={14} />
              </Link>
            }
          >
            <dl className="row g-2 mb-0 small">
              <div className="col-6">
                <dt className="fw-normal text-muted-gh">Total Piutang</dt>
                <dd className="mb-0 fw-semibold">
                  {showMoney ? formatRupiah(receivablesCalc.kpis.totalReceivables) : t('Terbatas')}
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
                <dd className="mb-0 fw-semibold">{receivablesCalc.kpis.dominantStatusName}</dd>
              </div>
              <div className="col-6">
                <dt className="fw-normal text-muted-gh">Tanggal Snapshot</dt>
                <dd className="mb-0 fw-semibold">{receivablesCalc.kpis.snapshotAt || '-'}</dd>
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
              <Link to="/withdrawals" className="btn btn-sm btn-outline-secondary gh-icon-text">
                {t('Lihat Penarikan')} <Icon name="arrowRight" size={14} />
              </Link>
            }
          >
            <dl className="row g-2 mb-0 small">
              <div className="col-6">
                <dt className="fw-normal text-muted-gh">Dana Masuk Saldo (Earnings)</dt>
                <dd className="mb-0 fw-semibold">
                  {showMoney ? formatRupiah(withdrawalsCalc.kpis.totalEarnings) : t('Terbatas')}
                </dd>
              </div>
              <div className="col-6">
                <dt className="fw-normal text-muted-gh">Dana Ditarik ke Rekening</dt>
                <dd className="mb-0 fw-semibold">
                  {showMoney ? formatRupiah(withdrawalsCalc.kpis.totalWithdrawal) : t('Terbatas')}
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
          <SectionCard
            id="activity"
            className="h-100"
            title={t('Aktivitas terbaru')}
          >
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
