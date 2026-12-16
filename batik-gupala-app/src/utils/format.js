// Fungsi format angka, tanggal, dan teks (reusable antar komponen)
/*
 * Pengaturan format global. Diisi oleh LanguageProvider (bahasa, mata uang,
 * zona waktu, kurs) sehingga seluruh pemanggil formatRupiah/formatDate mengikuti preferensi.
 */
const formatSettings = {
  lang: 'id',
  currency: 'IDR',
  timeZone: 'auto',
  usdRate: 0.000062,
};

export function configureFormat(next) {
  Object.assign(formatSettings, next);
}

const idr = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const usdCompact = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 1,
});

const getNumberFormat = () =>
  new Intl.NumberFormat(formatSettings.lang === 'en' ? 'en-US' : 'id-ID', {
    maximumFractionDigits: 1,
  });

export const formatRupiah = (v) => {
  if (formatSettings.currency === 'USD') {
    return usd.format((Number(v) || 0) * formatSettings.usdRate);
  }
  return idr.format(Math.round(Number(v) || 0)).replace(/\u00a0/g, '');
};
export const formatNumber = (v) => getNumberFormat().format(Number(v) || 0);

export function formatCompactRupiah(v) {
  const n = Number(v) || 0;
  if (formatSettings.currency === 'USD') {
    return usdCompact.format(n * formatSettings.usdRate);
  }
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 1e9) {
    return `${sign}Rp${(abs / 1e9).toFixed(1).replace('.', ',')} M`;
  }
  if (abs >= 1e6) {
    return `${sign}Rp${(abs / 1e6).toFixed(1).replace('.', ',')} jt`;
  }
  if (abs >= 1e3) {
    return `${sign}Rp${Math.round(abs / 1e3)} rb`;
  }
  return `${sign}Rp${Math.round(abs)}`;
}

export function formatPercent(v, digits = 1) {
  if (v === null || v === undefined || Number.isNaN(v) || !Number.isFinite(v)) {
    return '-';
  }
  return `${(v * 100).toFixed(digits).replace('.', ',')}%`;
}

export const MONTHS_BY_LANG = {
  id: [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'Mei',
    'Jun',
    'Jul',
    'Agu',
    'Sep',
    'Okt',
    'Nov',
    'Des',
  ],
  en: [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ],
};

export const getMonthName = (monthIndex) =>
  MONTHS_BY_LANG[formatSettings.lang][monthIndex];

const ZONE_LABELS = {
  'Asia/Jakarta': 'WIB',
  'Asia/Makassar': 'WITA',
  'Asia/Jayapura': 'WIT',
  UTC: 'UTC',
};

// Tanggal disimpan sebagai string ISO "YYYY-MM-DD" agar bebas masalah zona waktu
export function formatDate(iso, withYear = true) {
  if (!iso) {
    return '-';
  }
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${getMonthName(m - 1)}${withYear ? ` ${y}` : ''}`;
}

export function formatDateRange(from, to) {
  if (!from || !to) {
    return 'Semua data';
  }
  if (from === to) {
    return formatDate(from);
  }
  const [fy, fm] = from.split('-').map(Number);
  const [ty, tm] = to.split('-').map(Number);
  if (fy === ty && fm === tm) {
    return `${Number(from.slice(8))}–${formatDate(to)}`;
  }
  return `${formatDate(from, fy !== ty)} – ${formatDate(to)}`;
}

export function formatDateTime(date = new Date()) {
  const zone = formatSettings.timeZone === 'auto' ? undefined : formatSettings.timeZone;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: zone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZoneName: 'short',
  }).formatToParts(new Date(date));
  const pick = (type) => parts.find((part) => part.type === type)?.value || '';
  const label = ZONE_LABELS[formatSettings.timeZone] || pick('timeZoneName');
  const month = getMonthName(Number(pick('month')) - 1);
  return `${pick('day')} ${month} ${pick('year')}, ${pick('hour')}.${pick('minute')} ${label}`;
}

export function toIso(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDays(iso, days) {
  const [y, m, d] = iso.split('-').map(Number);
  return toIso(new Date(y, m - 1, d + days));
}

export function diffDays(a, b) {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  return Math.round((new Date(by, bm - 1, bd) - new Date(ay, am - 1, ad)) / 86400000);
}

export function eachDay(from, to) {
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    out.push(d);
  }
  return out;
}

export const initials = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0].toUpperCase())
    .join('');
export const uid = (prefix = 'id') =>
  `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
