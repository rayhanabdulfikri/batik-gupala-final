import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import DataManagementHeading from '../components/DataManagementHeading.jsx';
import DataTable from '../components/DataTable.jsx';
import FilterSelect from '../components/FilterSelect.jsx';
import ModalDialog from '../components/ModalDialog.jsx';
import SectionCard from '../components/SectionCard.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import TableToolbar from '../components/TableToolbar.jsx';
import { useData } from '../contexts/DataContext.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import useDebounce from '../hooks/useDebounce.js';
import useDocumentTitle from '../hooks/useDocumentTitle.js';
import { formatDateTime, formatNumber } from '../utils/format.js';

const sourceOptions = [
  { value: 'all', label: 'Semua sumber' },
  { value: 'Semua pesanan', label: 'Semua pesanan' },
  { value: 'Pendapatan', label: 'Pendapatan' },
  { value: 'Status pembayaran', label: 'Status pembayaran' },
];

const statusOptions = [
  { value: 'all', label: 'Semua status' },
  { value: 'Selesai', label: 'Selesai' },
  { value: 'Sebagian', label: 'Sebagian' },
  { value: 'Gagal', label: 'Gagal' },
];

export default function ImportHistoryPage() {
  const { t } = useLanguage();
  const { importHistory, deleteImportRecord } = useData();
  const [query, setQuery] = useState('');
  const [source, setSource] = useState('all');
  const [status, setStatus] = useState('all');
  const [selected, setSelected] = useState(null);
  const keyword = useDebounce(query, 250).trim().toLowerCase();
  useDocumentTitle(t('Riwayat Impor'));

  const rows = useMemo(
    () =>
      importHistory.filter(
        (item) =>
          (!keyword || `${item.id} ${item.fileName}`.toLowerCase().includes(keyword)) &&
          (source === 'all' || item.kind === source) &&
          (status === 'all' || item.status === status),
      ),
    [importHistory, keyword, source, status],
  );

  const resetFilters = () => {
    setQuery('');
    setSource('all');
    setStatus('all');
  };

  const columns = [
    {
      key: 'id',
      header: t('ID Batch'),
      render: (row) => <span className="gh-mono">{row.id}</span>,
    },
    { key: 'kind', header: t('Sumber data'), render: (row) => t(row.kind) },
    { key: 'fileName', header: t('Nama file') },
    {
      key: 'time',
      header: t('Diunggah pada'),
      render: (row) => formatDateTime(row.time),
    },
    {
      key: 'accepted',
      header: t('Baru'),
      align: 'end',
      render: (row) => formatNumber(row.accepted),
    },
    {
      key: 'duplicates',
      header: t('Diperbarui'),
      align: 'end',
      render: (row) => formatNumber(row.duplicates),
    },
    {
      key: 'rejected',
      header: t('Ditolak'),
      align: 'end',
      render: (row) => formatNumber(row.rejected),
    },
    {
      key: 'status',
      header: t('Status'),
      render: (row) => <StatusBadge>{row.status}</StatusBadge>,
    },
    {
      key: 'actions',
      header: <span className="visually-hidden">{t('Aksi')}</span>,
      align: 'end',
      render: (row) => (
        <button
          type="button"
          className="btn btn-sm btn-outline-secondary"
          onClick={() => setSelected(row)}
        >
          {t('Lihat detail')}
        </button>
      ),
    },
  ];

  const detailRows = selected
    ? [
        [t('ID Batch'), selected.id],
        [t('Sumber data'), t(selected.kind)],
        [t('Nama file'), selected.fileName],
        [t('Diunggah pada'), formatDateTime(selected.time)],
        [t('Baru'), formatNumber(selected.accepted)],
        [t('Diperbarui'), formatNumber(selected.duplicates)],
        [t('Ditolak'), formatNumber(selected.rejected)],
        [t('Status'), t(selected.status)],
      ]
    : [];

  return (
    <>
      <DataManagementHeading
        current="/data/history"
        title={t('Riwayat Impor')}
        description={t(
          'Telusuri file, hasil validasi, dan setiap batch yang pernah diimpor.',
        )}
        actions={
          <Link to="/data/import" className="btn btn-gold">
            {t('Impor data baru')}
          </Link>
        }
      />

      <SectionCard id="history" title={t('Daftar batch')} flush>
        <TableToolbar
          searchId="history-search"
          searchName="historySearch"
          searchLabel={t('Cari ID batch atau nama file')}
          searchPlaceholder={t('Cari ID batch atau nama file')}
          searchValue={query}
          onSearchChange={(event) => setQuery(event.target.value)}
        >
          <FilterSelect
            legend={t('Filter sumber data')}
            name="history-source"
            value={source}
            options={sourceOptions}
            onChange={setSource}
          />
          <FilterSelect
            legend={t('Filter status impor')}
            name="history-status"
            value={status}
            options={statusOptions}
            onChange={setStatus}
          />
          <button
            type="button"
            className="btn btn-outline-secondary"
            onClick={resetFilters}
          >
            {t('Atur ulang')}
          </button>
        </TableToolbar>
        <DataTable
          caption={t('Riwayat impor data')}
          columns={columns}
          rows={rows}
          pageSize={5}
          emptyTitle={t('Belum ada riwayat impor')}
          emptyText={t('Impor file TikTok Shop agar riwayat tampil di sini.')}
        />
      </SectionCard>

      <ModalDialog
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={t('Detail batch impor')}
        subtitle={selected?.fileName}
        footer={
          <>
            <button
              type="button"
              className="btn btn-outline-danger"
              onClick={() => {
                deleteImportRecord(selected.id);
                setSelected(null);
              }}
            >
              {t('Hapus riwayat')}
            </button>
            <button
              type="button"
              className="btn btn-gold"
              onClick={() => setSelected(null)}
            >
              {t('Tutup')}
            </button>
          </>
        }
      >
        <dl className="row mb-0">
          {detailRows.map(([label, value]) => (
            <div className="col-12 col-sm-6 mb-2" key={label}>
              <dt className="gh-text-micro text-muted-gh fw-semibold">{label}</dt>
              <dd className="mb-0">{value}</dd>
            </div>
          ))}
        </dl>
      </ModalDialog>
    </>
  );
}
