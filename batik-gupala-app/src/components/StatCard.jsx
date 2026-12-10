import DeltaBadge from './DeltaBadge.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';

export default function StatCard({ label, value, delta, hint, tone = '' }) {
  const { t } = useLanguage();
  const hasDelta = delta !== undefined;
  const toneClass = tone ? `gh-stat-${tone}` : '';

  return (
    <article className={`gh-card gh-stat h-100 ${toneClass}`}>
      <p className="gh-stat-label mb-1">{label}</p>
      <p className="gh-stat-value mb-1">{value}</p>
      {hasDelta ? (
        <div className="d-flex flex-wrap align-items-center column-gap-2">
          <DeltaBadge value={delta} />
          <span className="gh-text-secondary text-muted-gh">
            {t('vs periode pembanding')}
          </span>
        </div>
      ) : (
        <span className="gh-text-secondary text-muted-gh">{hint}</span>
      )}
    </article>
  );
}
