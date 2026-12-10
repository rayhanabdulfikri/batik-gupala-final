import Icon from './Icons.jsx';

export default function TableToolbar({
  searchId,
  searchName,
  searchLabel,
  searchPlaceholder,
  searchValue,
  onSearchChange,
  className = 'px-3 px-md-4 pb-3',
  children,
}) {
  return (
    <div className={`gh-filter-bar ${className}`}>
      {onSearchChange && (
        <div className="gh-filter-search">
          <Icon name="search" size={16} />
          <label htmlFor={searchId} className="visually-hidden">
            {searchLabel}
          </label>
          <input
            id={searchId}
            name={searchName || searchId}
            type="search"
            autoComplete="off"
            className="form-control gh-input"
            placeholder={searchPlaceholder}
            value={searchValue}
            onChange={onSearchChange}
          />
        </div>
      )}
      {children}
    </div>
  );
}
