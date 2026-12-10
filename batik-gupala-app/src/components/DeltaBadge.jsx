import Icon from './Icons.jsx';
import { formatPercent } from '../utils/format.js';
import { useLanguage } from '../contexts/LanguageContext.jsx';

export default function DeltaBadge({ value, showSuffix = false }) {
  const { t } = useLanguage();
  if (value === null || value === undefined) {
    return (
      <span className="gh-text-secondary text-muted-gh">{t('Belum ada pembanding')}</span>
    );
  }
  const isUp = value >= 0;
  const tone = isUp ? 'text-success-gh' : 'text-danger-gh';
  return (
    <span className={`d-inline-flex align-items-center gap-1 fw-semibold ${tone}`}>
      <Icon name={isUp ? 'trendUp' : 'trendDown'} size={16} />
      <span className="visually-hidden">{isUp ? t('Naik') : t('Turun')}</span>
      {formatPercent(Math.abs(value))}
      {showSuffix && (
        <span className="fw-normal text-muted-gh ms-1">{t('vs periode pembanding')}</span>
      )}
    </span>
  );
}
