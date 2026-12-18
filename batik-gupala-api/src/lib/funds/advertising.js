// Tab Biaya Iklan di halaman Dana TikTok. Aturannya sama dengan
// batik-gupala-app/src/pages/AdvertisingPage.jsx dan getAdvertisingCoverage di utils/marketing.js.

const DAY_MS = 86400000;
// Batas panjang seri harian, supaya rentang yang tidak wajar tidak membuat ribuan baris kosong.
const MAX_DAILY_POINTS = 3700;

const toUtcMs = (iso) => {
  const [y, m, d] = String(iso).split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};
const addDays = (iso, days) => new Date(toUtcMs(iso) + days * DAY_MS).toISOString().slice(0, 10);
const diffDays = (from, to) => Math.round((toUtcMs(to) - toUtcMs(from)) / DAY_MS);

// Nilai invoice untuk total cakupan: dengan pajak, atau tanpa pajak bila kosong.
const amountOf = (invoice) => Number(invoice.amountWithTax ?? invoice.amountNoTax ?? 0) || 0;
// Nilai invoice untuk kartu dan grafik: dengan pajak, atau tanpa pajak + pajak.
const amountWithTax = (invoice) =>
  Number(invoice.amountWithTax) || (Number(invoice.amountNoTax) || 0) + (Number(invoice.tax) || 0);

/**
 * invoices: [{ invoiceNo, date, accountName, amountNoTax, tax, amountWithTax, status, paymentStatus, unpaid }]
 * productReport: laporan Product List terbaru { from, to, days } atau null.
 * from/to: periode tanggal terbit yang diminta; kosong = rentang seluruh invoice.
 */
export function calculateAdvertising({ invoices = [], productReport = null, from = null, to = null }) {
  const dates = invoices
    .map((invoice) => invoice.date)
    .filter(Boolean)
    .sort();
  const invoiceFrom = dates[0] || null;
  const invoiceTo = dates[dates.length - 1] || null;
  const productFrom = productReport?.from || null;
  const productTo = productReport?.to || null;

  const alignedFrom = invoiceFrom && productFrom ? (invoiceFrom > productFrom ? invoiceFrom : productFrom) : null;
  const alignedTo = invoiceTo && productTo ? (invoiceTo < productTo ? invoiceTo : productTo) : null;
  const hasOverlap = Boolean(alignedFrom && alignedTo && alignedFrom <= alignedTo);
  const exact = Boolean(
    invoiceFrom && productFrom && invoiceFrom === productFrom && invoiceTo === productTo,
  );
  const status = !productFrom && !invoiceFrom
    ? "empty"
    : !productFrom
      ? "noProductList"
      : !invoiceFrom
        ? "noInvoice"
        : exact
          ? "exact"
          : hasOverlap
            ? "partial"
            : "none";

  const coverage = {
    invoiceFrom,
    invoiceTo,
    invoiceCount: invoices.length,
    invoiceDays: invoiceFrom ? diffDays(invoiceFrom, invoiceTo) + 1 : 0,
    invoiceTotal: invoices.reduce((sum, invoice) => sum + amountOf(invoice), 0),
    productFrom,
    productTo,
    productDays: productReport?.days || (productFrom && productTo ? diffDays(productFrom, productTo) + 1 : 0),
    alignedFrom: hasOverlap ? alignedFrom : null,
    alignedTo: hasOverlap ? alignedTo : null,
    exact,
    status,
  };

  const effectiveFrom = from || invoiceFrom;
  const effectiveTo = to || invoiceTo;
  const inRange = invoices.filter(
    (invoice) =>
      (!effectiveFrom || (invoice.date && invoice.date >= effectiveFrom)) &&
      (!effectiveTo || (invoice.date && invoice.date <= effectiveTo)),
  );

  const totals = inRange.reduce(
    (acc, invoice) => {
      acc.withTax += amountWithTax(invoice);
      acc.noTax += Number(invoice.amountNoTax) || 0;
      acc.tax += Number(invoice.tax) || 0;
      acc.unpaid += Number(invoice.unpaid) || 0;
      return acc;
    },
    { withTax: 0, noTax: 0, tax: 0, unpaid: 0 },
  );

  let daily = [];
  if (effectiveFrom && effectiveTo && effectiveFrom <= effectiveTo) {
    const span = diffDays(effectiveFrom, effectiveTo) + 1;
    if (span <= MAX_DAILY_POINTS) {
      const byDate = new Map();
      inRange.forEach((invoice) => {
        if (invoice.date) byDate.set(invoice.date, (byDate.get(invoice.date) || 0) + amountWithTax(invoice));
      });
      daily = Array.from({ length: span }, (_, i) => {
        const date = addDays(effectiveFrom, i);
        return { date, spend: Math.round(byDate.get(date) || 0) };
      });
    }
  }

  const uniqueSorted = (values) => [...new Set(values.filter(Boolean))].sort();

  return {
    coverage,
    period: { from: effectiveFrom, to: effectiveTo },
    totals,
    daily,
    items: inRange,
    statusOptions: uniqueSorted(invoices.map((invoice) => invoice.status)),
    paymentStatusOptions: uniqueSorted(invoices.map((invoice) => invoice.paymentStatus)),
  };
}
