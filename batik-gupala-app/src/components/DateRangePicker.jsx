import { useMemo, useRef, useState } from 'react';
import Icon from './Icons.jsx';
import FilterSelect from './FilterSelect.jsx';
import { useData } from '../contexts/DataContext.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import { PRESETS, formatDaySelection, isContiguous } from '../utils/dateRange.js';
import { addDays, diffDays, formatDateRange } from '../utils/format.js';
import useClickOutside from '../hooks/useClickOutside.js';
import useRangeSelection from '../hooks/useRangeSelection.js';

const presetOptions = PRESETS.filter((preset) => preset.id !== 'custom').map(
  (preset) => ({
    value: preset.id,
    label: preset.label,
  }),
);

const MONTH_NAMES = {
  id: [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
  ],
  en: [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ],
};

const WEEKDAYS = {
  id: ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'],
  en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
};

const pad = (value) => String(value).padStart(2, '0');

const getAdjacentMonth = (monthKey, step) =>
  addDays(`${monthKey}-01`, step > 0 ? 32 : -1).slice(0, 7);

const firstDayOfMonth = (monthKey, minIso) => {
  const first = `${monthKey}-01`;
  return minIso && first < minIso ? minIso : first;
};

const lastDayOfMonth = (monthKey, maxIso) => {
  const [year, month] = monthKey.split('-').map(Number);
  const last = `${monthKey}-${pad(new Date(year, month, 0).getDate())}`;
  return maxIso && last > maxIso ? maxIso : last;
};

const MODES = [
  { id: 'days', label: 'Hari bebas' },
  { id: 'range', label: 'Rentang' },
];

export default function DateRangePicker() {
  const { range, preset, setPreset, setCustom, bounds, hasData } = useData();
  const { t, lang } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const [selectedDays, setSelectedDays] = useState([]);
  const [mode, setMode] = useState('days');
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

  const isRangeMode = mode === 'range';

  const isOutsideBounds = (iso) => iso < bounds.min || iso > bounds.max;

  const shiftMonth = (step) => {
    setViewMonth(getAdjacentMonth(activeMonth, step));
  };

  const extendOnEdge = (direction) => {
    const minMonth = (bounds.min || '').slice(0, 7);
    const maxMonth = (bounds.max || '').slice(0, 7);
    if (
      (direction < 0 && activeMonth <= minMonth) ||
      (direction > 0 && activeMonth >= maxMonth)
    ) {
      return '';
    }
    const nextMonth = getAdjacentMonth(activeMonth, direction);
    setViewMonth(nextMonth);
    return direction > 0
      ? lastDayOfMonth(nextMonth, bounds.max)
      : firstDayOfMonth(nextMonth, bounds.min);
  };

  const selection = useRangeSelection({ onEdge: extendOnEdge });

  const openPicker = () => {
    if (!isOpen) {
      const isCustomRange = preset === 'custom' && !range.days && Boolean(range.from);
      setMode(isCustomRange ? 'range' : 'days');
      setSelectedDays(range.days || []);
      selection.reset(isCustomRange ? range.from : '', isCustomRange ? range.to : '');
      setError('');
    }
    setIsOpen(!isOpen);
  };

  const choosePreset = (value) => {
    setPreset(value);
    setIsOpen(false);
  };

  const toggleDay = (iso) => {
    setError('');
    setSelectedDays(
      selectedDays.includes(iso)
        ? selectedDays.filter((day) => day !== iso)
        : [...selectedDays, iso],
    );
  };

  const changeMode = (nextMode) => {
    setMode(nextMode);
    setError('');
  };

  const changeTypedDate = (field, value) => {
    setError('');
    if (value) {
      setViewMonth(value.slice(0, 7));
    }
    if (field === 'start') {
      selection.changeStart(value);
    } else {
      selection.changeEnd(value);
    }
  };

  const clearSelection = () => {
    setError('');
    setSelectedDays([]);
    selection.reset();
  };

  const applyRange = () => {
    const { start, end } = selection;
    if (!start || !end) {
      setError(t('Pilih tanggal awal dan akhir.'));
      return;
    }
    if (start < bounds.min || end > bounds.max) {
      setError(t('Tanggal di luar rentang data.'));
      return;
    }
    setCustom({ from: start, to: end, days: null });
    setPreset('custom');
    setIsOpen(false);
  };

  const applyDays = () => {
    if (isRangeMode) {
      applyRange();
      return;
    }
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
    if (isRangeMode) {
      return selection.getDayClass(iso);
    }
    if (!selectedDays.includes(iso)) {
      return '';
    }
    const isEdge =
      isBlock && (iso === sortedDays[0] || iso === sortedDays[sortedDays.length - 1]);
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
        <div
          className="gh-popover gh-popover-wide"
          role="dialog"
          aria-label={t('Pilih periode')}
        >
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
          <div className="gh-cal-modes" role="group" aria-label={t('Mode pilih tanggal')}>
            {MODES.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`btn btn-sm btn-outline-secondary ${mode === item.id ? 'is-active' : ''}`}
                aria-pressed={mode === item.id}
                onClick={() => changeMode(item.id)}
              >
                {t(item.label)}
              </button>
            ))}
          </div>
          {isRangeMode && (
            <div className="row g-2 mb-2">
              <div className="col-6">
                <label
                  htmlFor="range-start"
                  className="gh-text-micro text-muted-gh d-block mb-1"
                >
                  {t('Tanggal awal')}
                </label>
                <input
                  id="range-start"
                  name="rangeStart"
                  type="date"
                  className="form-control gh-input"
                  min={bounds.min}
                  max={bounds.max}
                  value={selection.start}
                  onChange={(event) => changeTypedDate('start', event.target.value)}
                />
              </div>
              <div className="col-6">
                <label
                  htmlFor="range-end"
                  className="gh-text-micro text-muted-gh d-block mb-1"
                >
                  {t('Tanggal akhir')}
                </label>
                <input
                  id="range-end"
                  name="rangeEnd"
                  type="date"
                  className="form-control gh-input"
                  min={selection.start || bounds.min}
                  max={bounds.max}
                  value={selection.end}
                  onChange={(event) => changeTypedDate('end', event.target.value)}
                />
              </div>
            </div>
          )}
          <div className="gh-cal-head">
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary"
              data-edge="prev"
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
              data-edge="next"
              onClick={() => shiftMonth(1)}
              disabled={activeMonth >= (bounds.max || '').slice(0, 7)}
              aria-label={t('Bulan berikutnya')}
            >
              <Icon name="right" size={16} />
            </button>
          </div>
          <div
            ref={selection.gridRef}
            className={`gh-cal-grid ${isRangeMode ? 'is-range' : ''} is-month-${month % 2}`}
            {...(isRangeMode ? selection.gridHandlers : {})}
          >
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
                  disabled={isOutsideBounds(cell.iso)}
                  data-iso={isOutsideBounds(cell.iso) ? undefined : cell.iso}
                  aria-pressed={
                    isRangeMode
                      ? Boolean(selection.getDayClass(cell.iso))
                      : selectedDays.includes(cell.iso)
                  }
                  onClick={() =>
                    isRangeMode ? selection.handleDayClick(cell.iso) : toggleDay(cell.iso)
                  }
                >
                  {cell.day}
                </button>
              ) : (
                <span key={`blank-${cell.blank}`} />
              ),
            )}
          </div>
          <p className="gh-text-micro text-muted-gh mt-2 mb-0">
            {isRangeMode && selection.start && selection.end
              ? `${formatDateRange(selection.start, selection.end)} · ${t(
                  '{count} hari',
                  {
                    count: diffDays(selection.start, selection.end) + 1,
                  },
                )}`
              : t('{count} tanggal dipilih', {
                  count: isRangeMode ? 0 : selectedDays.length,
                })}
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
              onClick={clearSelection}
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
