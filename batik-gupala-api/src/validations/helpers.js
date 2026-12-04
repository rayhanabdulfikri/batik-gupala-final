import { z } from "zod";

// Semua helper memakai z.unknown() karena nilai dari CSV selalu string/kosong.
// Jangan pakai z.coerce.number(): Number("") = 0 sehingga kolom kosong lolos diam-diam.

// Ekspor TikTok memakai "/" untuk nilai kosong.
const text = (v) => {
  const s = v == null ? "" : String(v).trim();
  return s === "/" ? "" : s;
};

const fail = (ctx, message) => {
  ctx.addIssue({ code: "custom", message });
  return z.NEVER;
};

export const requiredText = z
  .unknown()
  .transform((v, ctx) => text(v) || fail(ctx, "Wajib diisi"));

export const optionalText = z.unknown().transform((v) => text(v) || null);

// ID 18 digit rusak jika file dibuka & disimpan ulang di Excel (jadi 5.86E+17).
export const idString = z.unknown().transform((v, ctx) => {
  const s = text(v);
  if (!s) return fail(ctx, "Wajib diisi");
  if (!/^\d+$/.test(s)) {
    return fail(
      ctx,
      `ID harus berupa angka utuh, diterima "${s}" (cek apakah Excel mengubahnya ke notasi ilmiah)`,
    );
  }
  return s;
});

const NUMBER = /^-?\d+(\.\d+)?$/;

const numberField = ({ required, min }) =>
  z.unknown().transform((v, ctx) => {
    const s = text(v);
    if (!s) return required ? fail(ctx, "Wajib diisi") : 0;
    if (!NUMBER.test(s)) return fail(ctx, `Harus berupa angka, diterima "${s}"`);
    const n = Math.round(Number(s));
    if (min !== undefined && n < min) return fail(ctx, `Minimal ${min}`);
    return n;
  });

export const rupiah = numberField({ required: true });
export const rupiahOrZero = numberField({ required: false });
export const quantity = numberField({ required: true, min: 1 });
export const countOrZero = numberField({ required: false, min: 0 });

// "01/10/2026 07:05:49" (DD/MM/YYYY, WIB) -> Date
const WIB_DATETIME = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2}):(\d{2})$/;

function parseWib(s) {
  const m = WIB_DATETIME.exec(s);
  if (!m) return null;
  const [, dd, mm, yyyy, hh, mi, ss] = m;
  const date = new Date(`${yyyy}-${mm}-${dd}T${hh}:${mi}:${ss}+07:00`);
  if (Number.isNaN(date.getTime())) return null;
  // tolak tanggal yang "meluber" seperti 31/02
  const wib = new Date(date.getTime() + 7 * 3600 * 1000);
  return wib.getUTCDate() === Number(dd) && wib.getUTCMonth() + 1 === Number(mm)
    ? date
    : null;
}

export const wibDateTime = (required) =>
  z.unknown().transform((v, ctx) => {
    const s = text(v);
    if (!s) return required ? fail(ctx, "Wajib diisi") : null;
    return (
      parseWib(s) ??
      fail(ctx, `Format waktu harus DD/MM/YYYY HH:mm:ss, diterima "${s}"`)
    );
  });

// "2026/11/19" (ekspor Pendapatan) -> "2026-11-19"
export const slashDate = (required) =>
  z.unknown().transform((v, ctx) => {
    const s = text(v);
    if (!s) return required ? fail(ctx, "Wajib diisi") : null;
    const m = /^(\d{4})\/(\d{2})\/(\d{2})$/.exec(s);
    if (m) {
      const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
      if (
        d.getUTCFullYear() === Number(m[1]) &&
        d.getUTCMonth() + 1 === Number(m[2]) &&
        d.getUTCDate() === Number(m[3])
      ) {
        return `${m[1]}-${m[2]}-${m[3]}`;
      }
    }
    return fail(ctx, `Format tanggal harus YYYY/MM/DD, diterima "${s}"`);
  });

export const findMissingHeaders = (headers, required) =>
  required.filter((h) => !headers.includes(h));
