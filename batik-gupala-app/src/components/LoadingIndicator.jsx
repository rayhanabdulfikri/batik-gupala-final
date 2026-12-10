import { useLanguage } from '../contexts/LanguageContext.jsx';

export default function LoadingIndicator({ label, inline = false }) {
  const { t } = useLanguage();
  const className = inline
    ? 'd-inline-flex align-items-center gap-2'
    : 'd-flex align-items-center justify-content-center gap-2 p-5 text-muted-gh';
  return (
    <div className={className} role="status" aria-live="polite">
      <span
        className="spinner-border spinner-border-sm text-warning"
        aria-hidden="true"
      />
      <span>{label || t('Memuat...')}</span>
    </div>
  );
}
