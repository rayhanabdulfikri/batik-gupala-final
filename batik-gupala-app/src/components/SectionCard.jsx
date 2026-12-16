import InfoTip from './InfoTip.jsx';
import { getFeatureHelp } from '../utils/featureHelp.js';

export default function SectionCard({
  id,
  title,
  subtitle,
  action,
  titleBadge,
  children,
  className = '',
  flush = false,
  info,
}) {
  const titleId = `${id}-title`;
  const bodyClass = flush ? '' : 'p-3 p-md-4 pt-0 pt-md-0';
  const help = info || getFeatureHelp(title);
  return (
    <section className={`gh-card ${className}`} aria-labelledby={titleId}>
      <header className="d-flex flex-wrap justify-content-between align-items-start gap-2 p-3 p-md-4 pb-3">
        <div className="flex-grow-1">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
            <h2 id={titleId} className="gh-section-title mb-0">
              {title}
              <InfoTip text={help} />
            </h2>
            {titleBadge}
          </div>
          {subtitle && (
            <p className="gh-text-secondary text-muted-gh mb-0 mt-1">{subtitle}</p>
          )}
        </div>
        {action && <div className="d-flex flex-wrap gap-2">{action}</div>}
      </header>
      <div className={bodyClass}>{children}</div>
    </section>
  );
}
