import Icon from './Icons.jsx';

export default function EmptyState({
  title,
  text,
  action,
  compact = false,
  icon = 'database',
}) {
  const spacing = compact ? 'py-4' : 'py-5';
  return (
    <div className={`text-center px-3 ${spacing}`}>
      <span className="gh-empty-icon mb-3">
        <Icon name={icon} size={compact ? 22 : 28} />
      </span>
      <h3 className="gh-section-title">{title}</h3>
      {text && <p className="text-muted-gh mx-auto gh-readable mb-0">{text}</p>}
      {action}
    </div>
  );
}
