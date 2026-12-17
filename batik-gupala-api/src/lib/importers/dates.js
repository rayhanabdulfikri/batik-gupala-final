// Tanggal dari ekspor TikTok disimpan apa adanya dalam WIB (lihat catatan di db/schema.sql).

const pad = (n) => String(n).padStart(2, "0");

function isRealDate(y, m, d) {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function parts(value) {
  if (value == null || value === "") return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return [
      value.getUTCFullYear(), value.getUTCMonth() + 1, value.getUTCDate(),
      value.getUTCHours(), value.getUTCMinutes(), value.getUTCSeconds(),
    ];
  }
  const s = String(value).trim();
  // DD/MM/YYYY [HH:mm[:ss]]
  let m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(s);
  if (m) return [+m[3], +m[2], +m[1], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0)];
  // YYYY/MM/DD atau YYYY-MM-DD [HH:mm[:ss]]
  m = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(s);
  if (m) return [+m[1], +m[2], +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0)];
  return null;
}

// -> "YYYY-MM-DD" atau null
export function parseDate(value) {
  const p = parts(value);
  if (!p || !isRealDate(p[0], p[1], p[2])) return null;
  return `${p[0]}-${pad(p[1])}-${pad(p[2])}`;
}

// -> "YYYY-MM-DD HH:mm:ss" atau null
export function parseDateTime(value) {
  const p = parts(value);
  if (!p || !isRealDate(p[0], p[1], p[2]) || p[3] > 23 || p[4] > 59 || p[5] > 59) return null;
  return `${p[0]}-${pad(p[1])}-${pad(p[2])} ${pad(p[3])}:${pad(p[4])}:${pad(p[5])}`;
}

// "2026/10/01-2026/11/20" -> { from, to }
export function parseReportPeriod(value) {
  const tokens = String(value ?? "").match(/\d{1,4}[/-]\d{1,2}[/-]\d{1,4}/g);
  if (!tokens || tokens.length < 2) return null;
  const from = parseDate(tokens[0]);
  const to = parseDate(tokens[1]);
  return from && to ? { from, to } : null;
}
