import { useEffect, useMemo, useState } from 'react';
import Icon from '../components/Icons.jsx';
import LoadingIndicator from '../components/LoadingIndicator.jsx';
import NoDataGuard from '../components/NoDataGuard.jsx';
import PageHeader from '../components/PageHeader.jsx';
import FinancialReport from '../components/reports/FinancialReport.jsx';
import { useData } from '../contexts/DataContext.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import useApiQuery from '../hooks/useApiQuery.js';
import useDocumentTitle from '../hooks/useDocumentTitle.js';
import { reportsApi } from '../services/api.js';
import { formatDateRange, formatDateTime } from '../utils/format.js';

const buildPrintFileName = () =>
  `Laporan Keuangan_Gupala Business Hub_${formatDateTime(new Date())}`;

export default function ReportsPage() {
  const { t } = useLanguage();
  const { range, bounds: localBounds } = useData();
  // Rentang tanggal pesanan dari API; sebelum respons pertama datang, pakai data di browser.
  const [serverBounds, setServerBounds] = useState(null);
  const bounds = serverBounds?.min ? serverBounds : localBounds;
  useDocumentTitle(t('Laporan Keuangan'));

  useEffect(() => {
    const baseTitle = `${t('Laporan Keuangan')} · Gupala Business Hub`;
    const applyPrintTitle = () => {
      document.title = buildPrintFileName();
    };
    const restoreTitle = () => {
      document.title = baseTitle;
    };
    window.addEventListener('beforeprint', applyPrintTitle);
    window.addEventListener('afterprint', restoreTitle);
    return () => {
      window.removeEventListener('beforeprint', applyPrintTitle);
      window.removeEventListener('afterprint', restoreTitle);
    };
  }, [t]);

  const handlePrint = () => {
    document.title = buildPrintFileName();
    window.print();
  };

  const topbarRange = useMemo(
    () => ({
      from: range.from || bounds.min || '',
      to: range.to || bounds.max || '',
      days: range.from ? range.days || null : null,
    }),
    [range, bounds],
  );

  const [custom, setCustom] = useState(() => ({
    from: topbarRange.from,
    to: topbarRange.to,
  }));

  // Isi tanggal laporan begitu rentang data diketahui (mis. browser belum menyimpan pesanan).
  useEffect(() => {
    if (!custom.from && !custom.to && topbarRange.from && topbarRange.to) {
      setCustom({ from: topbarRange.from, to: topbarRange.to });
    }
  }, [custom.from, custom.to, topbarRange.from, topbarRange.to]);

  const isValid = Boolean(custom.from && custom.to && custom.from <= custom.to);
  const showRangeError = Boolean(custom.from || custom.to) && !isValid;
  const reportRange = isValid
    ? { from: custom.from, to: custom.to, days: null }
    : topbarRange;

  const daysKey = (reportRange.days || []).join(',');
  const report = useApiQuery(
    () => reportsApi.getFinancial(reportRange),
    [reportRange.from, reportRange.to, daysKey],
  );
  const reportData = report.data;

  useEffect(() => {
    if (reportData?.rentangData) {
      setServerBounds(reportData.rentangData);
    }
  }, [reportData]);

  const loadError = report.error && (
    <div className="gh-result gh-result-fail mb-3 gh-print-hide" role="alert">
      <Icon name="alert" size={20} />
      <div>
        <strong className="d-block">{t('Laporan keuangan tidak dapat dimuat')}</strong>
        <span>{t(report.error.message)}</span>
      </div>
    </div>
  );

  return (
    <>
      <div className="gh-print-hide">
        <PageHeader
          title={t('Laporan Keuangan')}
          description={t(
            'Laporan penjualan, biaya potongan platform, marketing, dan profitabilitas untuk dicetak atau disimpan sebagai PDF.',
          )}
          actions={
            <button
              type="button"
              className="btn btn-gold gh-icon-text"
              onClick={handlePrint}
            >
              <Icon name="print" size={16} /> {t('Cetak / Simpan PDF')}
            </button>
          }
        />

        <div className="gh-card p-3 p-md-4 mb-3">
          <div className="row g-3 align-items-end">
            <div className="col-12 col-sm-6 col-lg-3">
              <label className="gh-label" htmlFor="report-from">
                {t('Periode laporan: dari')}
              </label>
              <input
                id="report-from"
                name="reportFrom"
                type="date"
                className="form-control gh-input"
                min={bounds.min || undefined}
                max={custom.to || bounds.max || undefined}
                value={custom.from}
                onChange={(event) =>
                  setCustom((prev) => ({ ...prev, from: event.target.value }))
                }
              />
            </div>
            <div className="col-12 col-sm-6 col-lg-3">
              <label className="gh-label" htmlFor="report-to">
                {t('Periode laporan: ke')}
              </label>
              <input
                id="report-to"
                name="reportTo"
                type="date"
                className="form-control gh-input"
                min={custom.from || bounds.min || undefined}
                max={bounds.max || undefined}
                value={custom.to}
                onChange={(event) =>
                  setCustom((prev) => ({ ...prev, to: event.target.value }))
                }
              />
            </div>
            <div className="col-12 col-lg-6 d-flex flex-wrap align-items-center gap-2">
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary gh-icon-text"
                onClick={() => setCustom({ from: topbarRange.from, to: topbarRange.to })}
              >
                <Icon name="calendar" size={15} /> {t('Ikuti periode topbar')}
              </button>
              <span className="gh-badge gh-badge-gold">
                {t('Dicetak untuk')}:{' '}
                {formatDateRange(
                  reportRange.from || reportData?.periode.dari,
                  reportRange.to || reportData?.periode.sampai,
                )}
              </span>
            </div>
          </div>
          {showRangeError && (
            <p className="gh-text-secondary text-danger mb-0 mt-2">
              {t('Tanggal awal harus lebih awal atau sama dengan tanggal akhir.')}
            </p>
          )}
        </div>
      </div>

      {loadError}
      {reportData ? (
        <NoDataGuard hasData={Boolean(reportData.rentangData.min)}>
          <FinancialReport data={reportData} reportRange={reportRange} />
        </NoDataGuard>
      ) : (
        !report.error && <LoadingIndicator />
      )}
    </>
  );
}
