import { useLanguage } from '../contexts/LanguageContext.jsx';

export default function Pagination({
  caption,
  page,
  totalPages,
  onChange,
  from,
  to,
  total,
}) {
  const { t } = useLanguage();
  if (total === 0) {
    return null;
  }
  return (
    <nav
      className="d-flex flex-wrap justify-content-between align-items-center gap-2 px-3 px-md-4 py-3 border-top"
      aria-label={`${t('Navigasi halaman tabel')}: ${caption}`}
    >
      <span className="gh-text-secondary text-muted-gh">
        {t('{from}–{to} dari {total} data', { from, to, total })}
      </span>
      <div className="d-flex align-items-center gap-2">
        <button
          type="button"
          className="btn btn-sm btn-outline-secondary"
          onClick={() => onChange(page - 1)}
          disabled={page <= 1}
        >
          {t('Sebelumnya')}
        </button>
        <span aria-current="page">
          {page} / {totalPages}
        </span>
        <button
          type="button"
          className="btn btn-sm btn-outline-secondary"
          onClick={() => onChange(page + 1)}
          disabled={page >= totalPages}
        >
          {t('Berikutnya')}
        </button>
      </div>
    </nav>
  );
}
