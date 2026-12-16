import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import DataManagementHeading from '../components/DataManagementHeading.jsx';
import DataTable from '../components/DataTable.jsx';
import FilterSelect from '../components/FilterSelect.jsx';
import Icon from '../components/Icons.jsx';
import SectionCard from '../components/SectionCard.jsx';
import StatCard from '../components/StatCard.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { useData } from '../contexts/DataContext.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import useDocumentTitle from '../hooks/useDocumentTitle.js';
import { formatDateTime, formatNumber } from '../utils/format.js';

const KNOWN_SOURCES = [
  'Semua pesanan',
  'Pendapatan',
  'Status pembayaran',
  'Product List',
];

const sourceOptions = [
  { value: 'all', label: 'Semua sumber' },
  { value: 'Semua pesanan', label: 'Semua pesanan' },
  { value: 'Pendapatan', label: 'Pendapatan' },
  { value: 'Status pembayaran', label: 'Status pembayaran' },
  { value: 'Product List', label: 'Product List' },
];

const toPercent = (part, total) =>
  total === 0 ? '-' : `${((part / total) * 100).toFixed(1)}%`;

export default function DataQualityPage() {
  const { t } = useLanguage();
  const { orders, products, importHistory } = useData();
  const [source, setSource] = useState('all');
  useDocumentTitle(t('Kualitas Data'));

  const batches = useMemo(
    () => importHistory.filter((item) => source === 'all' || item.kind === source),
    [importHistory, source],
  );

  const quality = useMemo(() => {
    const accepted = batches.reduce((sum, item) => sum + item.accepted, 0);
    const duplicates = batches.reduce((sum, item) => sum + item.duplicates, 0);
    const rejected = batches.reduce((sum, item) => sum + item.rejected, 0);
    const received = accepted + duplicates + rejected;
    const unknownProvince = orders.filter((item) => item.province === 'Tidak diketahui');
    const noHpp = products.filter((item) => item.hppDummy || !item.hpp);
    const coverage = new Set(
      importHistory
        .map((item) => item.kind)
        .filter((kind) => KNOWN_SOURCES.includes(kind)),
    ).size;
    return { accepted, duplicates, rejected, received, unknownProvince, noHpp, coverage };
  }, [batches, orders, products, importHistory]);

  const metrics = [
    {
      label: t('Kelengkapan data'),
      value: toPercent(quality.accepted + quality.duplicates, quality.received),
      hint: t('Baris diterima dari total baris'),
    },
    {
      label: t('Validitas data'),
      value: toPercent(quality.received - quality.rejected, quality.received),
      hint: t('Baris lolos validasi'),
    },
    {
      label: t('Deteksi duplikat'),
      value: formatNumber(quality.duplicates),
      hint: t('Baris diperbarui, tidak digandakan'),
    },
    {
      label: t('Konsistensi skema'),
      value: toPercent(
        batches.filter((item) => item.status !== 'Gagal').length,
        batches.length,
      ),
      hint: t('Batch dengan kolom sesuai'),
    },
    {
      label: t('Pembaruan terakhir'),
      value: batches[0] ? formatDateTime(batches[0].time) : '-',
      hint: t('Batch impor terbaru'),
    },
    {
      label: t('Cakupan sumber'),
      value: `${quality.coverage} / ${KNOWN_SOURCES.length}`,
      hint: t('Pesanan, Pendapatan, Status pembayaran, Product List'),
    },
  ];

  const issues = [
    {
      id: 'rejected',
      severity: 'Critical Error',
      type: t('Baris ditolak saat validasi'),
      count: quality.rejected,
      advice: t('Periksa Order ID, tanggal, SKU, dan Quantity pada file sumber.'),
    },
    {
      id: 'province',
      severity: 'Warning',
      type: t('Provinsi tidak diketahui'),
      count: quality.unknownProvince.length,
      advice: t('Lengkapi kolom Province pada ekspor pesanan.'),
    },
    {
      id: 'hpp',
      severity: 'Warning',
      type: t('Produk tanpa HPP aktual'),
      count: quality.noHpp.length,
      advice: t('Isi HPP di halaman Produk agar laba akurat.'),
    },
    {
      id: 'duplicate',
      severity: 'Info',
      type: t('Baris duplikat digabung'),
      count: quality.duplicates,
      advice: t('Tidak perlu tindakan; data tidak dihitung dua kali.'),
    },
  ];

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

  const hasProblem = quality.rejected > 0;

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
        className={`gh-result mb-3 ${hasProblem ? 'gh-result-fail' : 'gh-result-ok'}`}
        role="status"
      >
        <Icon name={hasProblem ? 'alert' : 'success'} size={20} />
        <div>
          <strong className="d-block">
            {hasProblem
              ? t('Ada data yang perlu ditinjau')
              : t('Tidak ada masalah kritis')}
          </strong>
          <span>
            {batches.length === 0
              ? t('Belum ada impor. Metrik terisi setelah file diimpor.')
              : t('Dihitung dari {count} batch impor pada browser ini.', {
                  count: batches.length,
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
        <Link to="/data/import" className="btn btn-gold">
          {t('Impor data baru')}
        </Link>
      </div>
    </>
  );
}
