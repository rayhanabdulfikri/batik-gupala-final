import { useState } from 'react';
import { Link } from 'react-router-dom';
import DataManagementHeading from '../components/DataManagementHeading.jsx';
import DataTable from '../components/DataTable.jsx';
import FilterSelect from '../components/FilterSelect.jsx';
import ModalDialog from '../components/ModalDialog.jsx';
import SectionCard from '../components/SectionCard.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import TableToolbar from '../components/TableToolbar.jsx';
import Icon from '../components/Icons.jsx';
import LoadingIndicator from '../components/LoadingIndicator.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import { useUI } from '../contexts/UIContext.jsx';
import useApiQuery from '../hooks/useApiQuery.js';
import useDebounce from '../hooks/useDebounce.js';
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

// Server mengembalikan maksimal 100 batch per halaman; tabel membagi halamannya di browser.
const FETCH_LIMIT = 100;

const toRow = (item) => ({
  id: item.id,
  kind: item.labelJenis || 'Tidak dikenali',
  fileName: item.namaFile,
  time: item.waktu,
  accepted: item.diterima,
  duplicates: item.duplikat,
  rejected: item.ditolak,
  status: item.status,
});

const statusOptions = [
  { value: 'all', label: 'Semua status' },
  { value: 'Selesai', label: 'Selesai' },
  { value: 'Sebagian', label: 'Sebagian' },
  { value: 'Gagal', label: 'Gagal' },
];

export default function ImportHistoryPage() {
  const { t } = useLanguage();
  const { notify } = useUI();
  const [query, setQuery] = useState('');
  const [source, setSource] = useState('all');
  const [status, setStatus] = useState('all');
  const [selected, setSelected] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const keyword = useDebounce(query, 250).trim();
  const { canAccess, isSuperadmin } = useAuth();
  useDocumentTitle(t('Riwayat Impor'));

  // GET /api/imports: pencarian dan filter dikerjakan server.
  const history = useApiQuery(
    () =>
      dataManagementApi.listImports({
        q: keyword || undefined,
        jenis: source === 'all' ? undefined : source,
        status: status === 'all' ? undefined : status,
        limit: FETCH_LIMIT,
      }),
    [keyword, source, status],
  );
  const rows = (history.data || []).map(toRow);
  const total = history.meta?.total ?? rows.length;

  // GET /api/imports/:id: baris ditolak dan profil kualitas file.
  const detail = useApiQuery(
    () => (selected ? dataManagementApi.getImport(selected.id) : Promise.resolve(null)),
    [selected?.id],
  );

  const deleteSelected = async () => {
    setIsDeleting(true);
    try {
      await dataManagementApi.deleteImport(selected.id);
      notify('success', t('Riwayat dihapus'), t('Data yang sudah tersimpan tetap ada.'));
      setSelected(null);
      history.reload();
    } catch (error) {
      notify('danger', t('Riwayat gagal dihapus'), t(error.message));
    } finally {
      setIsDeleting(false);
    }
  };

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
        ...(detail.data
          ? [
              [t('Diunggah oleh'), detail.data.pengguna?.nama || '-'],
              [
                t('Ukuran file'),
                detail.data.ukuranByte
                  ? `${formatNumber(Math.round(detail.data.ukuranByte / 1024))} KB`
                  : '-',
              ],
            ]
          : []),
      ]
    : [];
  const rejectedRows = detail.data?.barisDitolak || [];
  const profile = detail.data?.kualitas;

  return (
    <>
      <DataManagementHeading
        current="/data/history"
        title={t('Riwayat Impor')}
        description={t(
          'Telusuri file, hasil validasi, dan setiap batch yang pernah diimpor.',
        )}
        actions={
          canAccess('/data/import') && (
            <Link to="/data/import" className="btn btn-gold">
              {t('Impor data baru')}
            </Link>
          )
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
        {history.error && (
          <div className="gh-result gh-result-fail m-3" role="alert">
            <Icon name="alert" size={20} />
            <div>
              <strong className="d-block">{t('Riwayat impor tidak dapat dimuat')}</strong>
              <span>{t(history.error.message)}</span>
            </div>
          </div>
        )}
        {total > rows.length && (
          <p className="gh-text-micro text-muted-gh px-3 mb-0">
            {t(
              'Menampilkan {shown} dari {total} batch terbaru. Gunakan pencarian atau filter.',
              {
                shown: formatNumber(rows.length),
                total: formatNumber(total),
              },
            )}
          </p>
        )}
        <DataTable
          caption={t('Riwayat impor data')}
          columns={columns}
          rows={rows}
          pageSize={5}
          emptyTitle={history.isLoading ? t('Memuat...') : t('Belum ada riwayat impor')}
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
            {/* Server hanya mengizinkan superadmin menghapus riwayat. */}
            {isSuperadmin && (
              <button
                type="button"
                className="btn btn-outline-danger"
                onClick={deleteSelected}
                disabled={isDeleting}
              >
                {isDeleting ? t('Menghapus...') : t('Hapus riwayat')}
              </button>
            )}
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
        {selected && detail.isLoading && <LoadingIndicator inline />}
        {detail.error && <p className="text-danger mb-0">{t(detail.error.message)}</p>}
        {detail.data?.pesanGalat && (
          <p className="text-danger mt-2 mb-0">{t(detail.data.pesanGalat)}</p>
        )}
        {profile && (
          <p className="gh-text-micro text-muted-gh mt-2 mb-0">
            {t(
              'Profil file: {rows} baris, {matched} dari {expected} kolom wajib ditemukan.',
              {
                rows: formatNumber(profile.totalBaris ?? 0),
                matched: profile.kolomCocok ?? 0,
                expected: profile.kolomDiharapkan ?? 0,
              },
            )}
            {profile.kolomHilang?.length > 0 &&
              ` ${t('Kolom hilang: {columns}.', { columns: profile.kolomHilang.join(', ') })}`}
          </p>
        )}
        {rejectedRows.length > 0 && (
          <div className="mt-3">
            <h3 className="gh-label mb-2">
              {t('Baris ditolak ({count})', { count: formatNumber(rejectedRows.length) })}
            </h3>
            <ul
              className="list-unstyled gh-text-micro mb-0"
              style={{ maxHeight: 220, overflowY: 'auto' }}
            >
              {rejectedRows.map((row) => (
                <li key={`${row.sheet || ''}-${row.baris}`}>
                  <span className="gh-mono">
                    {t('Baris {row}', { row: row.baris })}
                    {row.sheet ? ` · ${row.sheet}` : ''}
                  </span>
                  : {t(row.alasan)}
                </li>
              ))}
            </ul>
          </div>
        )}
      </ModalDialog>
    </>
  );
}
