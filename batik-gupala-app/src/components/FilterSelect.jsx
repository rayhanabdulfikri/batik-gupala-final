import { useId } from 'react';
import { useLanguage } from '../contexts/LanguageContext.jsx';

/*
 * Filter berbentuk dropdown dengan ikon filter.
 * options: [{ value, label }]
 */
export default function FilterSelect({ legend, name, value, options, onChange }) {
  const { t } = useLanguage();
  const generatedId = useId().replace(/:/g, '');
  const selectId = name ? `${name}-select` : `filter-${generatedId}`;

  return (
    <div className="gh-filter-select position-relative">
      <label htmlFor={selectId} className="visually-hidden">
        {legend}
      </label>
      <select
        id={selectId}
        name={name || selectId}
        className="form-select gh-input"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {t(option.label)}
          </option>
        ))}
      </select>
    </div>
  );
}
