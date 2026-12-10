import EmptyState from '../components/EmptyState.jsx';
import Icon from '../components/Icons.jsx';
import NoDataGuard from '../components/NoDataGuard.jsx';
import PageHeader from '../components/PageHeader.jsx';
import SectionCard from '../components/SectionCard.jsx';
import StatCard from '../components/StatCard.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { useData } from '../contexts/DataContext.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import { useUI } from '../contexts/UIContext.jsx';
import useDocumentTitle from '../hooks/useDocumentTitle.js';
import usePeriodData from '../hooks/usePeriodData.js';
import { growth } from '../utils/metrics.js';
import {
  formatDateRange,
  formatDateTime,
  formatPercent,
  formatRupiah,
} from '../utils/format.js';

function getFeeRows(feeSummary) {
  const start = feeSummary.findIndex((row) => row.label === 'Total Biaya');
  const end = feeSummary.findIndex((row) => row.label === 'Penyesuaian');
  if (start < 0) {
    return [];
  }
  return feeSummary
    .slice(start + 1, end < 0 ? undefined : end)
    .filter((row) => row.level === 2 && row.value !== 0)
    .sort((a, b) => a.value - b.value);
}

function ReportsContent() {
  const { t } = useLanguage();
  const { notify } = useUI();
  const { feeSummary, expenses, orders, withdrawals, range, importHistory } = useData();
  const period = usePeriodData();
  const { pnl, cur, prev } = period;
  const periodLabel = formatDateRange(range.from, range.to);
  const updatedAt = importHistory[0] ? formatDateTime(importHistory[0].time) : '-';
  const feeRows = getFeeRows(feeSummary);

  const pnlRows = [
    {
      label: 'Pendapatan penjualan (setelah diskon & retur)',
      value: pnl.summary.revenue,
      kind: 'plus',
    },
    { label: 'Harga pokok penjualan (HPP)', value: -pnl.hpp.total, kind: 'minus' },
    {
      label: 'Laba kotor',
      value: pnl.grossProfit,
      kind: 'subtotal',
      margin: pnl.grossMargin,
    },
    { label: 'Biaya platform TikTok Shop', value: -pnl.fees.total, kind: 'minus' },
    { label: 'Biaya marketing & iklan', value: -pnl.ads.spend, kind: 'minus' },
    { label: 'Biaya operasional lainnya', value: -pnl.expenses.total, kind: 'minus' },
    { label: 'Laba bersih', value: pnl.netProfit, kind: 'total', margin: pnl.netMargin },
  ];

  const handleExportPnl = async (type) => {
    try {
      const { exportCsv, exportXlsx } = await import('../utils/export.js');
      const data = pnlRows.map((row) => ({
        [t('Komponen')]: t(row.label),
        [t('Nilai')]: Math.round(row.value),
        Margin: row.margin === undefined ? '' : formatPercent(row.margin),
      }));
      if (type === 'csv') {
        exportCsv(data, 'laba-rugi-gupala.csv');
      } else {
        exportXlsx(
          {
            'Laba rugi': data,
            'Biaya platform': feeRows.map((row) => ({
              Biaya: row.label,
              Nilai: row.value,
            })),
            Pengeluaran: expenses.map((item) => ({
              Tanggal: item.date,
              Kategori: item.category,
              Keterangan: item.description,
              Jumlah: item.amount,
            })),
            Pesanan: orders.map((item) => ({
              'ID pesanan': item.orderId,
              Tanggal: item.date,
              Status: item.status,
              Produk: item.productName,
              Ukuran: item.size,
              Qty: item.qty,
              Revenue: item.net,
            })),
            'Riwayat penarikan': withdrawals.map((item) => ({
              'ID referensi': item.id,
              Tanggal: item.date || '-',
              Jumlah: item.amount,
              Status: item.status || '-',
            })),
          },
          'laporan-keuangan-gupala.xlsx',
        );
      }
      notify('success', t('Laporan diunduh'), `${t('Periode')} ${periodLabel}`);
    } catch (error) {
      notify('danger', t('Gagal membuat laporan'), t(error.message));
    }
  };

  const handleExportExpenses = async () => {
    try {
      const { exportCsv } = await import('../utils/export.js');
      const rows = pnl.expenses.rows.map((item) => ({
        Tanggal: item.date,
        Kategori: item.category,
        Keterangan: item.description,
        Jumlah: item.amount,
      }));
      exportCsv(rows, 'pengeluaran-gupala.csv');
      notify('success', t('Laporan diunduh'));
    } catch (error) {
      notify('danger', t('Gagal mengunduh'), t(error.message));
    }
  };

  const missingHppCount = pnl.hpp.missing.length;

  return (
    <>
      <div className="row g-3 mb-4">
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label={t('Pendapatan bersih')}
            value={formatRupiah(cur.revenue)}
            delta={growth(cur.revenue, prev.revenue)}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label={t('Laba kotor')}
            value={formatRupiah(pnl.grossProfit)}
            hint={t('Margin kotor {value}', { value: formatPercent(pnl.grossMargin) })}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label={t('Laba bersih')}
            value={formatRupiah(pnl.netProfit)}
            hint={t('Margin bersih {value}', { value: formatPercent(pnl.netMargin) })}
            tone={pnl.netProfit < 0 ? 'warn' : ''}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label={t('Biaya platform')}
            value={formatRupiah(pnl.fees.total)}
            hint={
              pnl.fees.estimated > 0
                ? t('{count} pesanan memakai estimasi', { count: pnl.fees.estimated })
                : t('Sesuai data pendapatan')
            }
          />
        </div>
      </div>

      <div className="row g-3 mb-4">
        <div className="col-lg-7">
          <SectionCard
            id="pnl"
            className="h-100"
            title={t('Laporan laba rugi')}
            subtitle={`${periodLabel} · ${t('diperbarui')} ${updatedAt}`}
            action={
              <StatusBadge tone={missingHppCount > 0 ? 'warning' : 'success'}>
                {missingHppCount > 0
                  ? t('{count} HPP belum diisi', { count: missingHppCount })
                  : t('HPP lengkap')}
              </StatusBadge>
            }
          >
            <table className="table gh-pnl mb-0">
              <caption className="visually-hidden">
                {t('Laporan laba rugi')} {periodLabel}
              </caption>
              <tbody>
                {pnlRows.map((row) => (
                  <tr key={row.label} className={`gh-pnl-${row.kind}`}>
                    <th scope="row">
                      {t(row.label)}
                      {row.margin !== undefined && (
                        <span className="fw-normal text-muted-gh">
                          {' '}
                          · margin {formatPercent(row.margin)}
                        </span>
                      )}
                    </th>
                    <td className="text-end">
                      {row.value < 0 ? '−' : ''}
                      {formatRupiah(Math.abs(row.value))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="gh-text-secondary text-muted-gh mt-3 mb-0">
              <Icon name="info" size={16} />{' '}
              {t(
                'HPP, iklan, dan pengeluaran bertanda “simulasi” hanya untuk uji tampilan sampai data asli diisi.',
              )}
            </p>
          </SectionCard>
        </div>
        <div className="col-lg-5">
          <SectionCard
            id="fees"
            className="h-100"
            title={t('Rincian biaya TikTok Shop')}
            subtitle={t('Dari file pendapatan (seluruh periode ekspor)')}
          >
            {feeRows.length === 0 ? (
              <EmptyState
                compact
                icon="reports"
                title={t('Belum ada rincian biaya')}
                text={t('Impor file Pendapatan untuk melihat rincian biaya.')}
              />
            ) : (
              <ul className="list-unstyled d-grid gap-2 mb-0">
                {feeRows.slice(0, 8).map((row) => (
                  <li
                    key={row.label}
                    className="d-flex justify-content-between gap-3 border-bottom pb-2"
                  >
                    <span>{row.label}</span>
                    <strong>{formatRupiah(Math.abs(row.value))}</strong>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </div>
      </div>

      <SectionCard
        id="downloads"
        title={t('Laporan tersedia')}
        subtitle={`${t('Periode')} ${periodLabel}`}
      >
        <ul className="list-unstyled d-grid gap-3 mb-0">
          <li className="gh-download-row">
            <div>
              <strong className="d-block">{t('Laba rugi')}</strong>
              <span className="gh-text-secondary text-muted-gh">PDF · Excel · CSV</span>
            </div>
            <div className="d-flex flex-wrap gap-2">
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary gh-icon-text"
                onClick={() => window.print()}
              >
                <Icon name="print" size={16} /> {t('Cetak / Simpan PDF')}
              </button>
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary gh-icon-text"
                onClick={() => handleExportPnl('xlsx')}
              >
                <Icon name="excel" size={16} /> Excel
              </button>
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary gh-icon-text"
                onClick={() => handleExportPnl('csv')}
              >
                <Icon name="download" size={16} /> CSV
              </button>
            </div>
          </li>
          <li className="gh-download-row">
            <div>
              <strong className="d-block">{t('Pengeluaran toko')}</strong>
              <span className="gh-text-secondary text-muted-gh">CSV</span>
            </div>
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary gh-icon-text"
              onClick={handleExportExpenses}
            >
              <Icon name="download" size={16} /> {t('Unduh')}
            </button>
          </li>
        </ul>
      </SectionCard>
    </>
  );
}

export default function ReportsPage() {
  const { t } = useLanguage();
  useDocumentTitle(t('Laporan Keuangan'));
  return (
    <>
      <PageHeader
        title={t('Laporan Keuangan')}
        description={t('Laporan yang jelas untuk keputusan yang lebih baik.')}
      />
      <NoDataGuard>
        <ReportsContent />
      </NoDataGuard>
    </>
  );
}
