import { Link } from 'react-router-dom';
import DataManagementHeading from '../components/DataManagementHeading.jsx';
import FileDropzone from '../components/FileDropzone.jsx';
import Icon from '../components/Icons.jsx';
import SectionCard from '../components/SectionCard.jsx';
import DummyDataButton from '../dummy/DummyDataButton.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import useApiQuery from '../hooks/useApiQuery.js';
import useDocumentTitle from '../hooks/useDocumentTitle.js';
import useFileImport from '../hooks/useFileImport.js';
import { dataManagementApi } from '../services/api.js';
import { formatDateTime, formatNumber } from '../utils/format.js';

const sourceCards = [
  {
    kind: 'Semua pesanan',
    description: 'Transaksi pesanan dan penjualan per produk.',
    jenis: 'orders',
  },
  {
    kind: 'Pendapatan',
    description: 'Transaksi keuangan, biaya platform, dan penyelesaian dana.',
    jenis: 'earnings',
  },
  {
    kind: 'Status pembayaran',
    description: 'Snapshot pembayaran yang masih tertunda.',
    jenis: 'unsettled',
  },
  {
    kind: 'Product List',
    description: 'Laporan agregat performa produk, kanal, dan funnel pemasaran.',
    jenis: 'productList',
  },
  {
    kind: 'Biaya Iklan',
    description: 'Invoice biaya iklan untuk menghitung cost dan net profit per produk.',
    jenis: 'invoice',
  },
];

export default function ImportDataPage() {
  const { t } = useLanguage();
  const { results, isProcessing, importFiles } = useFileImport();
  const { can } = useAuth();
  const canImport = can('data.import');
  // GET /api/imports/ringkasan: kartu sumber dan ringkasan batch.
  const summary = useApiQuery(() => dataManagementApi.getImportSummary());
  useDocumentTitle(t('Impor Data'));

  const ringkasan = summary.data;
  const sourceByJenis = Object.fromEntries(
    (ringkasan?.sumber || []).map((item) => [item.jenis, item]),
  );
  const summaries = [
    { label: t('Total batch'), value: formatNumber(ringkasan?.totalBatch ?? 0) },
    { label: t('Baris diproses'), value: formatNumber(ringkasan?.barisDiproses ?? 0) },
    {
      label: t('Terakhir berhasil'),
      value: ringkasan?.terakhirBerhasil
        ? formatDateTime(ringkasan.terakhirBerhasil)
        : '-',
    },
    { label: t('Impor gagal'), value: formatNumber(ringkasan?.imporGagal ?? 0) },
  ];

  const handleFiles = async (files) => {
    await importFiles(files);
    summary.reload();
  };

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

      {summary.error && (
        <div className="gh-result gh-result-fail mb-3" role="alert">
          <Icon name="alert" size={20} />
          <div>
            <strong className="d-block">{t('Ringkasan impor tidak dapat dimuat')}</strong>
            <span>{t(summary.error.message)}</span>
          </div>
        </div>
      )}

      <div className="row g-3 mb-3">
        {sourceCards.map((source) => {
          const stored = sourceByJenis[source.jenis];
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
                  {stored?.imporTerakhir
                    ? formatDateTime(stored.imporTerakhir)
                    : t('Belum ada impor')}
                </p>
                <strong>
                  {t('{count} baris tersimpan', {
                    count: formatNumber(stored?.barisTersimpan ?? 0),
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
          <FileDropzone onFiles={handleFiles} disabled={isProcessing} />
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
                          rejected: formatNumber(result.rejected),
                        },
                      )}
                      {result.rejectedRows.length > 0 && (
                        <span className="d-block gh-text-micro text-muted-gh">
                          {result.rejectedRows
                            .slice(0, 3)
                            .map((row) =>
                              t('Baris {row}{sheet}: {reason}', {
                                row: row.baris,
                                sheet: row.sheet ? ` (${row.sheet})` : '',
                                reason: row.alasan,
                              }),
                            )
                            .join(' · ')}
                          {result.rejected > 3 &&
                            ` · ${t('lihat semua di Riwayat Impor')}`}
                        </span>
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
