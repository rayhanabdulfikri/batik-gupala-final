import { useMemo, useRef, useState } from 'react';
import Icon from './Icons.jsx';
import FilterSelect from './FilterSelect.jsx';
import { useData } from '../contexts/DataContext.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import { PRESETS, formatDaySelection, isContiguous } from '../utils/dateRange.js';
import { addDays, formatDateRange } from '../utils/format.js';
import useClickOutside from '../hooks/useClickOutside.js';

const presetOptions = PRESETS.filter((preset) => preset.id !== 'custom').map((preset) => ({
  value: preset.id,
  label: preset.label,
}));

const MONTH_NAMES = {
  id: ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};

const WEEKDAYS = {
  id: ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'],
  en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
};

const pad = (value) => String(value).padStart(2, '0');

export default function DateRangePicker() {
  const { range, preset, setPreset, setCustom, bounds, hasData } = useData();
  const { t, lang } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const [selectedDays, setSelectedDays] = useState([]);
  const [viewMonth, setViewMonth] = useState('');
  const [error, setError] = useState('');
  const containerRef = useRef(null);
  useClickOutside(containerRef, () => setIsOpen(false), isOpen);

  let rangeLabel = t(range.label);
  if (range.days) {
    rangeLabel = formatDaySelection(range.days);
  } else if (preset === 'custom' && range.from) {
    rangeLabel = formatDateRange(range.from, range.to);
  }

  const activeMonth = viewMonth || (bounds.max || '').slice(0, 7);
  const [year, month] = activeMonth ? activeMonth.split('-').map(Number) : [0, 0];

  const cells = useMemo(() => {
    if (!year) {
      return [];
    }
    const firstWeekday = (new Date(year, month - 1, 1).getDay() + 6) % 7;
    const daysInMonth = new Date(year, month, 0).getDate();
    const blanks = Array.from({ length: firstWeekday }, (_, index) => ({ blank: index }));
    const days = Array.from({ length: daysInMonth }, (_, index) => {
      const iso = `${year}-${pad(month)}-${pad(index + 1)}`;
      return { iso, day: index + 1 };
    });
    return [...blanks, ...days];
  }, [year, month]);

  const sortedDays = [...selectedDays].sort();
  const isBlock = sortedDays.length > 1 && isContiguous(sortedDays);

  const openPicker = () => {
    if (!isOpen) {
      setSelectedDays(range.days || []);
      setError('');
    }
    setIsOpen(!isOpen);
  };

  const choosePreset = (value) => {
    setPreset(value);
    setIsOpen(false);
  };

  const shiftMonth = (step) => {
    const next = addDays(`${activeMonth}-01`, step > 0 ? 32 : -1).slice(0, 7);
    setViewMonth(next);
  };

  const toggleDay = (iso) => {
    setError('');
    setSelectedDays(
      selectedDays.includes(iso)
        ? selectedDays.filter((day) => day !== iso)
        : [...selectedDays, iso],
    );
  };

  const applyDays = () => {
    if (sortedDays.length === 0) {
      setError(t('Pilih minimal satu tanggal.'));
      return;
    }
    setCustom({
      from: sortedDays[0],
      to: sortedDays[sortedDays.length - 1],
      days: isContiguous(sortedDays) ? null : sortedDays,
    });
    setPreset('custom');
    setIsOpen(false);
  };

  const dayClass = (iso) => {
    if (!selectedDays.includes(iso)) {
      return '';
    }
    const isEdge = isBlock && (iso === sortedDays[0] || iso === sortedDays[sortedDays.length - 1]);
    return isEdge ? 'is-edge' : 'is-selected';
  };

  return (
    <div className="position-relative gh-range-wrap" ref={containerRef}>
      <button
        type="button"
        className="btn gh-topbar-btn gh-icon-text"
        onClick={openPicker}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        disabled={!hasData}
      >
        <Icon name="calendar" size={18} />
        <span className="gh-range-label">{rangeLabel}</span>
        <Icon name="down" size={16} className="gh-range-chevron" />
      </button>
      {isOpen && (
        <div className="gh-popover gh-popover-wide" role="dialog" aria-label={t('Pilih periode')}>
          <p className="gh-label mb-1">{t('Periode laporan')}</p>
          <FilterSelect
            legend={t('Periode laporan')}
            name="period-preset"
            value={preset === 'custom' ? 'latestMonth' : preset}
            options={presetOptions}
            onChange={choosePreset}
          />
          <hr className="my-3" />
          <p className="gh-label mb-2">{t('Pilih tanggal sendiri')}</p>
          <div className="gh-cal-head">
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary"
              onClick={() => shiftMonth(-1)}
              disabled={activeMonth <= (bounds.min || '').slice(0, 7)}
              aria-label={t('Bulan sebelumnya')}
            >
              <Icon name="left" size={16} />
            </button>
            <strong aria-live="polite">
              {MONTH_NAMES[lang][month - 1]} {year}
            </strong>
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary"
              onClick={() => shiftMonth(1)}
              disabled={activeMonth >= (bounds.max || '').slice(0, 7)}
              aria-label={t('Bulan berikutnya')}
            >
              <Icon name="right" size={16} />
            </button>
          </div>
          <div className="gh-cal-grid">
            {WEEKDAYS[lang].map((weekday) => (
              <span key={weekday} className="gh-cal-dow">
                {weekday}
              </span>
            ))}
            {cells.map((cell) =>
              cell.iso ? (
                <button
                  key={cell.iso}
                  type="button"
                  className={`gh-cal-day ${dayClass(cell.iso)}`}
                  disabled={cell.iso < bounds.min || cell.iso > bounds.max}
                  aria-pressed={selectedDays.includes(cell.iso)}
                  onClick={() => toggleDay(cell.iso)}
                >
                  {cell.day}
                </button>
              ) : (
                <span key={`blank-${cell.blank}`} />
              ),
            )}
          </div>
          <p className="gh-text-micro text-muted-gh mt-2 mb-0">
            {t('{count} tanggal dipilih', { count: selectedDays.length })}
          </p>
          {error && (
            <p className="text-danger-gh gh-text-secondary mt-2 mb-0" role="alert">
              {error}
            </p>
          )}
          <div className="d-flex gap-2 mt-3">
            <button
              type="button"
              className="btn btn-outline-secondary gh-btn-clear flex-grow-1"
              onClick={() => setSelectedDays([])}
            >
              {t('Hapus pilihan')}
            </button>
            <button
              type="button"
              className="btn btn-gold gh-btn-apply flex-grow-1"
              onClick={applyDays}
            >
              {t('Terapkan')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
