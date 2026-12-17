import { Link } from 'react-router-dom';
import DataManagementHeading from '../components/DataManagementHeading.jsx';
import FileDropzone from '../components/FileDropzone.jsx';
import Icon from '../components/Icons.jsx';
import SectionCard from '../components/SectionCard.jsx';
import DummyDataButton from '../dummy/DummyDataButton.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useData } from '../contexts/DataContext.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import useDocumentTitle from '../hooks/useDocumentTitle.js';
import useFileImport from '../hooks/useFileImport.js';
import { formatDateTime, formatNumber } from '../utils/format.js';

const sourceCards = [
  {
    kind: 'Semua pesanan',
    description: 'Transaksi pesanan dan penjualan per produk.',
    countKey: 'orders',
  },
  {
    kind: 'Pendapatan',
    description: 'Transaksi keuangan, biaya platform, dan penyelesaian dana.',
    countKey: 'earnings',
  },
  {
    kind: 'Status pembayaran',
    description: 'Snapshot pembayaran yang masih tertunda.',
    countKey: 'unsettled',
  },
  {
    kind: 'Product List',
    description: 'Laporan agregat performa produk, kanal, dan funnel pemasaran.',
    countKey: 'productList',
  },
  {
    kind: 'Biaya Iklan',
    description: 'Invoice biaya iklan untuk menghitung cost dan net profit per produk.',
    countKey: 'marketingInvoices',
  },
];

export default function ImportDataPage() {
  const { t } = useLanguage();
  const {
    importHistory,
    orders,
    earnings,
    unsettled,
    productListReports,
    marketingInvoices,
  } = useData();
  const { results, isProcessing, importFiles } = useFileImport();
  const { can } = useAuth();
  const canImport = can('data.import');
  useDocumentTitle(t('Impor Data'));

  const productListRows = (productListReports || []).reduce(
    (sum, r) => sum + (r.rowCount || r.products?.length || 0),
    0,
  );
  const counts = {
    orders: orders.length,
    earnings: earnings.length,
    unsettled: unsettled.length,
    productList: productListRows,
    marketingInvoices: (marketingInvoices || []).length,
  };
  const failedCount = importHistory.filter((item) => item.status === 'Gagal').length;
  const rowsProcessed = importHistory.reduce((sum, item) => sum + item.accepted, 0);
  const lastImport = importHistory[0];
  const summaries = [
    { label: t('Total batch'), value: formatNumber(importHistory.length) },
    { label: t('Baris diproses'), value: formatNumber(rowsProcessed) },
    {
      label: t('Terakhir berhasil'),
      value: lastImport ? formatDateTime(lastImport.time) : '-',
    },
    { label: t('Impor gagal'), value: formatNumber(failedCount) },
  ];

  return (
    <>
      <DataManagementHeading
        current="/data/import"
        title={t('Impor Data')}
        description={t(
          'Pilih file XLSX atau CSV hasil ekspor Seller Center, lalu lihat hasilnya.',
        )}
        actions={
          <>
            {/* DUMMY-DATA: hapus tombol ini sebelum deployment */}
            <DummyDataButton />
          </>
        }
      />

      <div className="row g-3 mb-3">
        {sourceCards.map((source) => {
          const lastBatch = importHistory.find((item) => item.kind === source.kind);
          return (
            <div className="col-12 col-md-6 col-xl-3" key={source.kind}>
              <article className="gh-card gh-source-tile">
                <span className="gh-brand-chip">
                  <Icon name="excel" size={20} />
                </span>
                <h2 className="gh-section-title mb-0">{t(source.kind)}</h2>
                <p className="text-muted-gh mb-0">{t(source.description)}</p>
                <p className="gh-text-micro text-muted-gh mb-0">
                  XLSX / CSV ·{' '}
                  {lastBatch ? formatDateTime(lastBatch.time) : t('Belum ada impor')}
                </p>
                <strong>
                  {t('{count} baris tersimpan', {
                    count: formatNumber(counts[source.countKey]),
                  })}
                </strong>
              </article>
            </div>
          );
        })}
      </div>

      <SectionCard
        id="import-picker"
        title={t('Unggah file')}
        subtitle={t(
          'Seret file ke area ini atau pilih dari perangkat. Data pembeli tidak dibaca.',
        )}
      >
        {canImport ? (
          <FileDropzone onFiles={importFiles} disabled={isProcessing} />
        ) : (
          <p className="text-muted-gh mb-0">
            {t('Anda tidak memiliki izin impor data. Hubungi Superadmin.')}
          </p>
        )}
        {results.length > 0 && (
          <ul className="list-unstyled d-grid gap-2 mt-3 mb-0" aria-live="polite">
            {results.map((result) => (
              <li
                key={result.name}
                className={`gh-result ${result.ok ? 'gh-result-ok' : 'gh-result-fail'}`}
              >
                <Icon name={result.ok ? 'success' : 'alert'} size={20} />
                <div>
                  <strong className="d-block">{result.name}</strong>
                  {result.ok ? (
                    <span>
                      {t(
                        '{kind}: {accepted} baru, {duplicates} diperbarui, {rejected} ditolak',
                        {
                          kind: t(result.kind),
                          accepted: formatNumber(result.accepted),
                          duplicates: formatNumber(result.duplicates),
                          rejected: formatNumber(result.rejected.length),
                        },
                      )}
                    </span>
                  ) : (
                    <span>{t(result.error)}</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <div className="d-flex flex-wrap gap-2 my-3">
        <Link to="/data/history" className="btn btn-outline-secondary gh-icon-text">
          <Icon name="history" size={16} /> {t('Riwayat Impor')}
        </Link>
        <Link to="/data/quality" className="btn btn-outline-secondary gh-icon-text">
          <Icon name="quality" size={16} /> {t('Kualitas Data')}
        </Link>
      </div>

      <div className="row g-3">
        {summaries.map((summary) => (
          <div className="col-12 col-sm-6 col-lg-3" key={summary.label}>
            <div className="gh-card gh-summary-tile">
              <span className="gh-stat-label">{summary.label}</span>
              <strong>{summary.value}</strong>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
