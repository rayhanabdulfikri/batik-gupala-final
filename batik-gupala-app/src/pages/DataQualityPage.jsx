import { useState } from 'react';
import { Link } from 'react-router-dom';
import DataManagementHeading from '../components/DataManagementHeading.jsx';
import DataTable from '../components/DataTable.jsx';
import FilterSelect from '../components/FilterSelect.jsx';
import Icon from '../components/Icons.jsx';
import SectionCard from '../components/SectionCard.jsx';
import StatCard from '../components/StatCard.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import useApiQuery from '../hooks/useApiQuery.js';
import useDocumentTitle from '../hooks/useDocumentTitle.js';
import { dataManagementApi } from '../services/api.js';
import { formatDateTime, formatNumber } from '../utils/format.js';

// Nilai = jenis impor di API.
const sourceOptions = [
  { value: 'all', label: 'Semua sumber' },
  { value: 'orders', label: 'Semua pesanan' },
  { value: 'earnings', label: 'Pendapatan' },
  { value: 'unsettled', label: 'Status pembayaran' },
  { value: 'productList', label: 'Product List' },
  { value: 'invoice', label: 'Biaya Iklan' },
];

// Server mengirim persen sebagai angka (null bila belum ada batch).
const formatPercent = (value) =>
  value === null || value === undefined ? '-' : `${value.toFixed(1)}%`;

export default function DataQualityPage() {
  const { t } = useLanguage();
  const [source, setSource] = useState('all');
  const { canAccess } = useAuth();
  useDocumentTitle(t('Kualitas Data'));

  // GET /api/data-quality: metrik dihitung server dari riwayat impor dan data tersimpan.
  const quality = useApiQuery(
    () => dataManagementApi.getDataQuality(source === 'all' ? undefined : source),
    [source],
  );
  const metrik = quality.data?.metrik;
  const totalBatch = metrik?.totalBatch ?? 0;

  const metrics = [
    {
      label: t('Kelengkapan data'),
      value: formatPercent(metrik?.kelengkapan),
      hint: t('Baris diterima dari total baris'),
    },
    {
      label: t('Validitas data'),
      value: formatPercent(metrik?.validitas),
      hint: t('Baris lolos validasi'),
    },
    {
      label: t('Deteksi duplikat'),
      value: formatNumber(metrik?.duplikat ?? 0),
      hint: t('Baris diperbarui, tidak digandakan'),
    },
    {
      label: t('Konsistensi skema'),
      value: formatPercent(metrik?.konsistensiSkema),
      hint: t('Batch dengan kolom sesuai'),
    },
    {
      label: t('Pembaruan terakhir'),
      value: metrik?.pembaruanTerakhir ? formatDateTime(metrik.pembaruanTerakhir) : '-',
      hint: t('Batch impor terbaru'),
    },
    {
      label: t('Cakupan sumber'),
      value: metrik ? `${metrik.cakupanSumber.ada} / ${metrik.cakupanSumber.total}` : '-',
      hint: t('Pesanan, Pendapatan, Status pembayaran, Product List, Biaya Iklan'),
    },
  ];

  const issues = (quality.data?.masalah || []).map((item) => ({
    id: item.id,
    severity: item.tingkat,
    type: t(item.jenis),
    count: item.jumlah,
    advice: t(item.rekomendasi),
  }));

  const severityTone = { 'Critical Error': 'danger', Warning: 'warning', Info: 'info' };

  const columns = [
    {
      key: 'severity',
      header: t('Tingkat'),
      render: (row) => (
        <StatusBadge tone={severityTone[row.severity]}>{row.severity}</StatusBadge>
      ),
    },
    { key: 'type', header: t('Jenis masalah') },
    {
      key: 'count',
      header: t('Baris terdampak'),
      align: 'end',
      render: (row) => formatNumber(row.count),
    },
    { key: 'advice', header: t('Rekomendasi') },
  ];

  const hasProblem = issues.some(
    (item) => item.severity === 'Critical Error' && item.count > 0,
  );

  return (
    <>
      <DataManagementHeading
        current="/data/quality"
        title={t('Kualitas Data')}
        description={t(
          'Pantau kelengkapan, konsistensi, dan keandalan data yang diimpor.',
        )}
        actions={
          <FilterSelect
            legend={t('Filter sumber data')}
            name="quality-source"
            value={source}
            options={sourceOptions}
            onChange={setSource}
          />
        }
      />

      <div className="row g-3 mb-3">
        {metrics.map((metric) => (
          <div className="col-12 col-sm-6 col-xl-4" key={metric.label}>
            <StatCard label={metric.label} value={metric.value} hint={metric.hint} />
          </div>
        ))}
      </div>

      <div
        className={`gh-result mb-3 ${hasProblem || quality.error ? 'gh-result-fail' : 'gh-result-ok'}`}
        role="status"
      >
        <Icon name={hasProblem || quality.error ? 'alert' : 'success'} size={20} />
        <div>
          <strong className="d-block">
            {quality.error
              ? t('Kualitas data tidak dapat dimuat')
              : hasProblem
                ? t('Ada data yang perlu ditinjau')
                : t('Tidak ada masalah kritis')}
          </strong>
          <span>
            {quality.error
              ? t(quality.error.message)
              : totalBatch === 0
                ? t('Belum ada impor. Metrik terisi setelah file diimpor.')
                : t('Dihitung server dari {count} batch impor.', {
                    count: formatNumber(totalBatch),
                  })}
          </span>
        </div>
      </div>

      <SectionCard id="issues" title={t('Contoh masalah dan rekomendasi')} flush>
        <DataTable
          caption={t('Masalah kualitas data')}
          columns={columns}
          rows={issues}
          pageSize={8}
        />
      </SectionCard>

      <div className="d-flex flex-wrap gap-2 mt-3">
        <Link to="/data/history" className="btn btn-outline-secondary">
          {t('Riwayat Impor')}
        </Link>
        {canAccess('/data/import') && (
          <Link to="/data/import" className="btn btn-gold">
            {t('Impor data baru')}
          </Link>
        )}
      </div>
    </>
  );
}
