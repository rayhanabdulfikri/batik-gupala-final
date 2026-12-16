import usePagination from '../hooks/usePagination.js';
import Pagination from './Pagination.jsx';
import EmptyState from './EmptyState.jsx';
import InfoTip from './InfoTip.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import { getFeatureHelp } from '../utils/featureHelp.js';

/*
 * Tabel dengan scroll horizontal dan vertikal yang dapat difokus keyboard.
 * columns: [{ key, header, render, align, hideOnMobile }]
 */
export default function DataTable({
  caption,
  columns,
  rows,
  rowKey = 'id',
  pageSize = 8,
  maxHeight = '32rem',
  emptyTitle,
  emptyText,
  onRowClick,
}) {
  const { t } = useLanguage();
  const pagination = usePagination(rows, pageSize);

  const cellClass = (column) => {
    const align = column.align === 'end' ? 'text-end' : '';
    const visibility = column.hideOnMobile ? 'd-none d-md-table-cell' : '';
    return `${align} ${visibility}`;
  };

  return (
    <>
      <div
        className="table-responsive gh-scroll"
        style={{ maxHeight }}
        tabIndex={0}
        role="region"
        aria-label={`${caption}. ${t('Area tabel dapat digulir')}`}
      >
        <table className="table gh-table align-middle mb-0">
          <caption className="visually-hidden">{caption}</caption>
          <thead>
            <tr>
              {columns.map((column) => {
                const help =
                  column.info ||
                  (typeof column.header === 'string'
                    ? getFeatureHelp(column.header)
                    : '');
                return (
                  <th key={column.key} scope="col" className={cellClass(column)}>
                    {column.header}
                    <InfoTip
                      text={help}
                      align={column.align === 'end' ? 'end' : 'start'}
                    />
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {pagination.pageItems.map((row) => (
              <tr
                key={row[rowKey]}
                className={onRowClick ? 'gh-row-click' : ''}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
              >
                {columns.map((column) => (
                  <td key={column.key} className={cellClass(column)}>
                    {column.render ? column.render(row) : row[column.key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length === 0 && (
        <EmptyState compact title={emptyTitle || t('Belum ada data')} text={emptyText} />
      )}
      <Pagination caption={caption} {...pagination} onChange={pagination.setPage} />
    </>
  );
}
