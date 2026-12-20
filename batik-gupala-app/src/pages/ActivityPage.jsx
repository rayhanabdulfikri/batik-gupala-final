import { useState } from 'react';
import DataTable from '../components/DataTable.jsx';
import FilterSelect from '../components/FilterSelect.jsx';
import Icon from '../components/Icons.jsx';
import PageHeader from '../components/PageHeader.jsx';
import SectionCard from '../components/SectionCard.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import TableToolbar from '../components/TableToolbar.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import useApiQuery from '../hooks/useApiQuery.js';
import useDebounce from '../hooks/useDebounce.js';
import useDocumentTitle from '../hooks/useDocumentTitle.js';
import { activityApi } from '../services/api.js';
import { formatDateTime, formatNumber } from '../utils/format.js';

// Server membatasi maksimal 200 baris per halaman; tabel membagi halamannya di browser.
const FETCH_LIMIT = 100;

const levelOptions = [
  { value: 'all', label: 'Semua tingkat' },
  { value: 'info', label: 'Info' },
  { value: 'sukses', label: 'Sukses' },
  { value: 'peringatan', label: 'Peringatan' },
  { value: 'galat', label: 'Galat' },
];

const levelLabel = {
  info: 'Info',
  sukses: 'Sukses',
  peringatan: 'Peringatan',
  galat: 'Galat',
};

const levelTone = {
  info: 'info',
  sukses: 'success',
  peringatan: 'warning',
  galat: 'danger',
};

const roleLabel = {
  superadmin: 'Superadmin',
  executive: 'Executive',
};

const toRow = (item) => ({
  id: item.id,
  time: item.waktu,
  title: item.judul,
  detail: item.detail,
  level: item.level,
  actor: item.pengguna,
});

export default function ActivityPage() {
  const { t } = useLanguage();
  const [query, setQuery] = useState('');
  const [level, setLevel] = useState('all');
  const [actor, setActor] = useState('all');
  const keyword = useDebounce(query, 250).trim();
  useDocumentTitle(t('Log Aktivitas'));

  // GET /api/activity/pengguna: daftar pelaku untuk filter.
  const actorsQuery = useApiQuery(() => activityApi.actors(), []);
  const actorOptions = [
    { value: 'all', label: 'Semua pengguna' },
    ...(actorsQuery.data || []).map((item) => ({
      value: item.id,
      label: `${item.nama || item.email || item.id} (${item.jumlah})`,
    })),
  ];

  // GET /api/activity: pencarian, filter, dan urutan dikerjakan server.
  const list = useApiQuery(
    () =>
      activityApi.list({
        q: keyword || undefined,
        level: level === 'all' ? undefined : level,
        idPengguna: actor === 'all' ? undefined : actor,
        limit: FETCH_LIMIT,
      }),
    [keyword, level, actor],
  );
  const rows = (list.data || []).map(toRow);
  const total = list.meta?.total ?? rows.length;

  const resetFilters = () => {
    setQuery('');
    setLevel('all');
    setActor('all');
  };

  const columns = [
    {
      key: 'time',
      header: t('Waktu'),
      render: (row) => formatDateTime(row.time),
    },
    {
      key: 'actor',
      header: t('Pengguna'),
      render: (row) =>
        row.actor ? (
          <div>
            <strong className="d-block">{row.actor.nama || '-'}</strong>
            <span className="gh-text-micro text-muted-gh">
              {row.actor.email || '-'}
              {row.actor.peran ? ` · ${t(roleLabel[row.actor.peran] || row.actor.peran)}` : ''}
            </span>
          </div>
        ) : (
          <span className="text-muted-gh">-</span>
        ),
    },
    {
      key: 'title',
      header: t('Aktivitas'),
      render: (row) => (
        <div>
          <strong className="d-block">{t(row.title)}</strong>
          {row.detail && (
            <span className="gh-text-micro text-muted-gh">{row.detail}</span>
          )}
        </div>
      ),
    },
    {
      key: 'level',
      header: t('Tingkat'),
      render: (row) => (
        <StatusBadge tone={levelTone[row.level] || 'neutral'}>
          {t(levelLabel[row.level] || row.level)}
        </StatusBadge>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title={t('Log Aktivitas')}
        description={t(
          'Riwayat semua aksi pengguna: impor, perubahan produk, kategori, dan pengosongan data.',
        )}
      />

      <SectionCard id="activity-log" title={t('Riwayat aktivitas pengguna')} flush>
        <TableToolbar
          searchId="activity-search"
          searchName="activitySearch"
          searchLabel={t('Cari aktivitas atau pengguna')}
          searchPlaceholder={t('Cari aktivitas atau pengguna')}
          searchValue={query}
          onSearchChange={(event) => setQuery(event.target.value)}
        >
          <FilterSelect
            legend={t('Filter pengguna')}
            name="activity-actor"
            value={actor}
            options={actorOptions}
            onChange={setActor}
          />
          <FilterSelect
            legend={t('Filter tingkat')}
            name="activity-level"
            value={level}
            options={levelOptions}
            onChange={setLevel}
          />
          <button
            type="button"
            className="btn btn-outline-secondary"
            onClick={resetFilters}
          >
            {t('Atur ulang')}
          </button>
        </TableToolbar>

        {list.error && (
          <div className="gh-result gh-result-fail m-3" role="alert">
            <Icon name="alert" size={20} />
            <div>
              <strong className="d-block">{t('Log aktivitas tidak dapat dimuat')}</strong>
              <span>{t(list.error.message)}</span>
            </div>
          </div>
        )}

        {total > rows.length && (
          <p className="gh-text-micro text-muted-gh px-3 mb-0">
            {t(
              'Menampilkan {shown} dari {total} aktivitas terbaru. Gunakan pencarian atau filter.',
              { shown: formatNumber(rows.length), total: formatNumber(total) },
            )}
          </p>
        )}

        <DataTable
          caption={t('Log aktivitas pengguna')}
          columns={columns}
          rows={rows}
          pageSize={15}
          emptyTitle={list.isLoading ? t('Memuat...') : t('Belum ada aktivitas')}
          emptyText={t(
            'Aktivitas pengguna seperti impor data dan perubahan produk akan tampil di sini.',
          )}
        />
      </SectionCard>
    </>
  );
}
