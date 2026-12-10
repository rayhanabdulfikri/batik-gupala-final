import { Link } from 'react-router-dom';
import EmptyState from '../components/EmptyState.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import useDocumentTitle from '../hooks/useDocumentTitle.js';

export default function PageNotFound() {
  const { t } = useLanguage();
  useDocumentTitle(t('Halaman tidak ditemukan'));
  return (
    <div className="gh-card">
      <EmptyState
        icon="alert"
        title={t('Halaman tidak ditemukan')}
        text={t('Alamat yang Anda buka tidak tersedia atau sudah dipindahkan.')}
        action={
          <Link to="/" className="btn btn-gold mt-3">
            {t('Kembali ke Ringkasan')}
          </Link>
        }
      />
    </div>
  );
}
