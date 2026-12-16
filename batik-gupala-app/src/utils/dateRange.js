// Preset rentang tanggal relatif terhadap data terbaru (bukan tanggal hari ini, karena data berasal dari file ekspor)
import { addDays, formatDate, formatDateRange, diffDays } from './format.js';

export const PRESETS = [
  { id: 'latestMonth', label: 'Bulan terbaru' },
  { id: 'prevMonth', label: 'Bulan sebelumnya' },
  { id: 'last7', label: '7 hari terakhir' },
  { id: 'last30', label: '30 hari terakhir' },
  { id: 'all', label: 'Semua data' },
  { id: 'custom', label: 'Pilih tanggal' },
];

export function resolveRange(preset, bounds, custom) {
  const { min, max } = bounds;
  if (!min || !max) {
    return { from: null, to: null, label: 'Belum ada data' };
  }
  let from = min,
    to = max;
  const monthStart = `${max.slice(0, 7)}-01`;
  if (preset === 'latestMonth') {
    from = monthStart;
    to = max;
  }
  if (preset === 'prevMonth') {
    to = addDays(monthStart, -1);
    from = `${to.slice(0, 7)}-01`;
  }
  if (preset === 'last7') {
    from = addDays(max, -6);
    to = max;
  }
  if (preset === 'last30') {
    from = addDays(max, -29);
    to = max;
  }
  const days = preset === 'custom' && custom?.days?.length ? custom.days : null;
  if (preset === 'custom' && custom?.from && custom?.to) {
    from = custom.from;
    to = custom.to;
  }
  if (from < min && preset !== 'custom') {
    from = min;
  }
  if (days) {
    return { from, to, days, label: formatDaySelection(days) };
  }
  return {
    from,
    to,
    days: null,
    label:
      preset === 'all'
        ? `Semua data (${formatDateRange(min, max)})`
        : formatDateRange(from, to),
  };
}

export function isContiguous(days) {
  const sorted = [...days].sort();
  return sorted.every(
    (day, index) => index === 0 || diffDays(sorted[index - 1], day) === 1,
  );
}

export function formatDaySelection(days) {
  const sorted = [...days].sort();
  const runs = [];
  sorted.forEach((day) => {
    const lastRun = runs[runs.length - 1];
    if (lastRun && diffDays(lastRun[1], day) === 1) {
      lastRun[1] = day;
    } else {
      runs.push([day, day]);
    }
  });
  const last = sorted[sorted.length - 1];
  const parts = runs.map(([start, end]) => {
    const startDay = Number(start.slice(8));
    return start === end ? `${startDay}` : `${startDay}–${Number(end.slice(8))}`;
  });
  return `${parts.join(', ')} ${formatDate(last).split(' ').slice(1).join(' ')}`;
}
