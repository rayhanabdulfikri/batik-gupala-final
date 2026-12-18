import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useData } from '../contexts/DataContext.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import DummyDataButton from '../dummy/DummyDataButton.jsx';
import EmptyState from './EmptyState.jsx';

// Menampilkan ajakan impor data bila belum ada transaksi.
// `hasData` dapat diisi halaman yang datanya dari API; tanpa itu dipakai data di browser.
export default function NoDataGuard({ children, hasData: hasServerData }) {
  const { hasData: hasLocalData } = useData();
  const hasData = hasServerData ?? hasLocalData;
  const { can } = useAuth();
  const { t } = useLanguage();

  if (hasData) {
    return children;
  }

  return (
    <div className="gh-card">
      <EmptyState
        icon="upload"
        title={t('Belum ada data transaksi')}
        text={t(
          'Impor file ekspor TikTok Shop (.xlsx / .csv) untuk mulai melihat ringkasan, analitik, dan laporan.',
        )}
        action={
          <div className="d-flex flex-wrap gap-2 justify-content-center mt-3">
            {can('data.import') && (
              <Link to="/data/import" className="btn btn-gold">
                {t('Impor file TikTok Shop')}
              </Link>
            )}
            {/* DUMMY-DATA: hapus tombol ini sebelum deployment */}
            <DummyDataButton />
          </div>
        }
      />
    </div>
  );
}
