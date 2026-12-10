export default function PageHeader({ title, description, actions }) {
  return (
    <div className="d-flex flex-wrap justify-content-between align-items-end gap-3 mb-4">
      <div>
        <h1 className="gh-page-title mb-1">{title}</h1>
        {description && (
          <p className="gh-text-secondary text-muted-gh mb-0">{description}</p>
        )}
      </div>
      {actions && <div className="d-flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
