import { useLayoutEffect, useRef, useState } from 'react';
import Icon from './Icons.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import useClickOutside from '../hooks/useClickOutside.js';

/*
 * Multi Custom Filter: satu tombol filter berisi beberapa kriteria sekaligus.
 * fields: [{ key, label, type: 'select' | 'checkbox' | 'range', options, unit }]
 * value: objek nilai per key. select -> string, checkbox -> array, range -> { min, max }.
 * Filter diterapkan setelah menekan tombol Terapkan.
 */
const isActive = (field, fieldValue) => {
  if (field.type === 'checkbox') {
    return Array.isArray(fieldValue) && fieldValue.length > 0;
  }
  if (field.type === 'range') {
    return Boolean(fieldValue && (fieldValue.min !== '' || fieldValue.max !== ''));
  }
  return Boolean(fieldValue) && fieldValue !== 'all';
};

export const emptyFilterValue = (fields) =>
  Object.fromEntries(
    fields.map((field) => {
      if (field.type === 'checkbox') {
        return [field.key, []];
      }
      if (field.type === 'range') {
        return [field.key, { min: '', max: '' }];
      }
      return [field.key, 'all'];
    }),
  );

export function countActiveFilters(fields, value) {
  return fields.filter((field) => isActive(field, value[field.key])).length;
}

function SelectField({ field, value, onChange, t }) {
  const id = `mf-${field.key}`;
  return (
    <div className="mb-3">
      <label htmlFor={id} className="gh-label mb-1">
        {t(field.label)}
      </label>
      <select
        id={id}
        name={id}
        className="form-select gh-input"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {field.options.map((option) => (
          <option key={option.value} value={option.value}>
            {t(option.label)}
          </option>
        ))}
      </select>
    </div>
  );
}

function CheckboxField({ field, value, onChange, t }) {
  const toggle = (optionValue) => {
    const next = value.includes(optionValue)
      ? value.filter((item) => item !== optionValue)
      : [...value, optionValue];
    onChange(next);
  };
  return (
    <fieldset className="gh-filter-group">
      <legend>{t(field.label)}</legend>
      <div className="d-flex flex-wrap gap-3">
        {field.options.map((option) => {
          const id = `mf-${field.key}-${option.value}`;
          return (
            <div className="form-check mb-0" key={option.value}>
              <input
                id={id}
                name={id}
                type="checkbox"
                className="form-check-input"
                checked={value.includes(option.value)}
                onChange={() => toggle(option.value)}
              />
              <label htmlFor={id} className="form-check-label">
                {t(option.label)}
              </label>
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}

function RangeField({ field, value, onChange, t }) {
  const minId = `mf-${field.key}-min`;
  const maxId = `mf-${field.key}-max`;
  return (
    <fieldset className="gh-filter-group">
      <legend>
        {t(field.label)}
        {field.unit ? ` (${field.unit})` : ''}
      </legend>
      <div className="row g-2">
        <div className="col-6">
          <label htmlFor={minId} className="visually-hidden">
            {t('Minimum')}
          </label>
          <input
            id={minId}
            name={minId}
            type="number"
            min="0"
            inputMode="numeric"
            className="form-control gh-input"
            placeholder={t('Minimum')}
            value={value.min}
            onChange={(event) => onChange({ ...value, min: event.target.value })}
          />
        </div>
        <div className="col-6">
          <label htmlFor={maxId} className="visually-hidden">
            {t('Maksimum')}
          </label>
          <input
            id={maxId}
            name={maxId}
            type="number"
            min="0"
            inputMode="numeric"
            className="form-control gh-input"
            placeholder={t('Maksimum')}
            value={value.max}
            onChange={(event) => onChange({ ...value, max: event.target.value })}
          />
        </div>
      </div>
    </fieldset>
  );
}

const fieldComponents = {
  select: SelectField,
  checkbox: CheckboxField,
  range: RangeField,
};

export default function MultiFilter({ fields, value, onApply }) {
  const { t } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const [alignEnd, setAlignEnd] = useState(false);
  const containerRef = useRef(null);
  const panelRef = useRef(null);
  useClickOutside(containerRef, () => setIsOpen(false), isOpen);

  useLayoutEffect(() => {
    if (!isOpen || !containerRef.current || !panelRef.current) {
      return;
    }
    const triggerLeft = containerRef.current.getBoundingClientRect().left;
    const panelWidth = panelRef.current.offsetWidth;
    setAlignEnd(triggerLeft + panelWidth > window.innerWidth - 12);
  }, [isOpen]);

  const activeCount = countActiveFilters(fields, value);

  const openPanel = () => {
    setDraft(value);
    setIsOpen(!isOpen);
  };

  const applyDraft = () => {
    onApply(draft);
    setIsOpen(false);
  };

  const resetAll = () => {
    const cleared = emptyFilterValue(fields);
    setDraft(cleared);
    onApply(cleared);
    setIsOpen(false);
  };

  return (
    <div className="position-relative gh-filter-trigger" ref={containerRef}>
      <button
        type="button"
        className="btn btn-outline-secondary gh-icon-text"
        onClick={openPanel}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
      >
        <Icon name="filter" size={16} />
        {t('Filter')}
        {activeCount > 0 && <span className="gh-filter-count">{activeCount}</span>}
      </button>
      {isOpen && (
        <div
          ref={panelRef}
          className={`gh-filter-panel ${alignEnd ? 'is-end' : ''}`}
          role="dialog"
          aria-label={t('Filter lanjutan')}
        >
          <div className="gh-filter-panel-body">
            {fields.map((field) => {
              const FieldComponent = fieldComponents[field.type];
              return (
                <FieldComponent
                  key={field.key}
                  field={field}
                  value={draft[field.key]}
                  t={t}
                  onChange={(next) => setDraft({ ...draft, [field.key]: next })}
                />
              );
            })}
          </div>
          <div className="gh-filter-panel-foot">
            <button type="button" className="btn btn-outline-secondary" onClick={resetAll}>
              {t('Atur ulang')}
            </button>
            <button type="button" className="btn btn-gold" onClick={applyDraft}>
              {t('Terapkan')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
