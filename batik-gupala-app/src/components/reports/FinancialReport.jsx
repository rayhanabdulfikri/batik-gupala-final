import { useMemo } from 'react';
import { useData } from '../../contexts/DataContext.jsx';
import usePeriodData from '../../hooks/usePeriodData.js';
import { calculateReceivables } from '../../utils/receivablesCalculator.js';
import { buildFinancialReport } from '../../utils/metrics.js';
import {
  formatDateRange,
  formatDateTime,
  formatNumber,
  formatPercent,
  formatRupiah,
} from '../../utils/format.js';

const upper = (value) => String(value || '').toUpperCase();

function Section({ title, note, children, className = '' }) {
  return (
    <section className={`gh-report-section ${className}`.trim()}>
      <h2>{title}</h2>
      {children}
      {note && <p className="gh-report-note">{note}</p>}
    </section>
  );
}

function AmountRows({ rows }) {
  return (
    <table className="gh-report-table gh-report-table-numeric">
      <tbody>
        {rows.map((row, index) =>
          row.value === null ? (
            <tr key={`${row.label}-${index}`} className="is-heading">
              <th scope="row" colSpan={3}>
                {row.label}
              </th>
            </tr>
          ) : (
            <tr
              key={`${row.label}-${index}`}
              className={row.strong ? 'is-total' : ''}
            >
              <th scope="row">
                {row.indent ? (
                  <span className="gh-report-indent">{row.label}</span>
                ) : (
                  row.label
                )}
              </th>
              <td className={row.value < 0 ? 'is-negative' : ''}>
                {row.display ?? formatRupiah(row.value)}
              </td>
              <td className="gh-report-pct">
                {row.pct === null || row.pct === undefined
                  ? ''
                  : formatPercent(row.pct, 2)}
              </td>
            </tr>
          ),
        )}
      </tbody>
    </table>
  );
}

function CountRows({ rows }) {
  return (
    <table className="gh-report-table gh-report-table-numeric">
      <tbody>
        {rows.map((row) => (
          <tr key={row.label} className={row.strong ? 'is-total' : ''}>
            <th scope="row">
              {row.indent ? (
                <span className="gh-report-indent">{row.label}</span>
              ) : (
                row.label
              )}
            </th>
            <td>{formatNumber(row.value)}</td>
            <td className="gh-report-pct">
              {row.pct === null || row.pct === undefined ? '' : formatPercent(row.pct, 2)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// Rincian 41 komponen biaya disusun dua kolom agar laporan cukup satu lembar.
function FeeColumns({ rows }) {
  const half = Math.ceil(rows.length / 2);
  const columns = [rows.slice(0, half), rows.slice(half)];
  return (
    <div className="gh-report-fees-grid">
      {columns.map((column, columnIndex) => (
        <div className="gh-report-fees-col" key={columnIndex}>
          {column.map((row) => (
            <div className="gh-report-fee-item" key={row.label}>
              <span className="gh-report-fee-no">{row.no}.</span>
              <span className="gh-report-fee-label">{row.label}</span>
              <span className={row.value < 0 ? 'gh-report-fee-value is-negative' : 'gh-report-fee-value'}>
                {formatRupiah(row.value)}
              </span>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function HighlightRow({ label, value, note, strong = false }) {
  return (
    <div className={`gh-report-highlight${strong ? ' is-strong' : ''}`}>
      <span className="gh-report-highlight-label">
        {label}
        {note && <small>{note}</small>}
      </span>
      <span className="gh-report-highlight-value">{formatRupiah(value)}</span>
    </div>
  );
}

export default function FinancialReport({ reportRange }) {
  const {
    feeSummary,
    productMap,
    profile,
    orders,
    earnings,
    unsettled,
    unsettledAt,
    unsettledSnapshots,
    importHistory,
    productCategories,
  } = useData();
  const { lines, marketing, pnl } = usePeriodData(reportRange);
  const range = reportRange;

  const receivables = useMemo(
    () =>
      calculateReceivables({
        orders,
        unsettled,
        earnings,
        unsettledAt,
        unsettledSnapshots,
        from: range.from || null,
        to: range.to || null,
        days: range.days || null,
      }),
    [orders, unsettled, earnings, unsettledAt, unsettledSnapshots, range],
  );

  const report = useMemo(
    () =>
      buildFinancialReport({
        lines,
        feeSummary,
        productMap,
        marketing,
        campaignsSpend: pnl?.ads.spend || 0,
        receivables: receivables.kpis.totalReceivables,
        earnings,
        unsettled,
        productCategories,
      }),
    [
      lines,
      feeSummary,
      productMap,
      marketing,
      pnl,
      receivables,
      earnings,
      unsettled,
      productCategories,
    ],
  );

  const periodLabel = formatDateRange(range.from, range.to);
  const generatedAt = formatDateTime(new Date());
  const updatedAt = importHistory[0] ? formatDateTime(importHistory[0].time) : '-';
  const businessName = upper(profile?.businessName || 'Batik Gupala');

  const feeRows = report.fees.components.map((row, index) => ({
    no: index + 1,
    label: row.label,
    value: row.value,
  }));

  const feeBase = report.omzet;
  const salesBase = report.sales.afterSellerDiscount;
  const share = (value) => (salesBase ? value / salesBase : null);
  const feeSourceNote =
    report.fees.source === 'records'
      ? 'Sumber: kolom 41 biaya pada file status pembayaran (onhold) dan Detail pesanan Pendapatan, khusus pesanan periode ini.'
      : report.fees.source === 'scaled'
        ? 'Rincian 41 komponen dialokasikan proporsional dari total file Pendapatan agar sesuai periode. Impor ulang file status pembayaran/Pendapatan untuk rincian per pesanan.'
        : 'Nilai diambil dari kolom biaya pada Detail pesanan file Pendapatan, hanya 41 komponen resmi yang mengurangi Omzet.';
  const feeNote = !report.fees.hasDetail
    ? 'Rincian 41 komponen belum tersedia karena file Pendapatan belum diimpor. Total biaya platform pada laporan ini memakai alokasi fee per pesanan.'
    : [
        feeSourceNote,
        report.fees.excluded.length
          ? `${report.fees.excluded.length} baris biaya lain (${formatRupiah(
              report.fees.excludedTotal,
            )}) tidak dihitung sebagai potongan platform.`
          : '',
        Math.abs(report.feeDifference) > 1
          ? `Total fee per pesanan ${formatRupiah(
              report.periodFees,
            )} berbeda dengan rincian 41 komponen ${formatRupiah(
              Math.abs(report.fees.total),
            )}. Selisih berasal dari pesanan yang belum ada di file biaya.`
          : '',
      ]
        .filter(Boolean)
        .join(' ');

  return (
    <article className="gh-report" aria-label="Laporan keuangan untuk dicetak">
      <header className="gh-report-header">
        <div className="gh-report-brand">
          <img
            src="/logo-gupala.png"
            width={52}
            height={52}
            alt="Logo Batik Gupala"
            className="gh-report-logo"
          />
          <div className="gh-report-brand-text">
            <p className="gh-report-eyebrow">LAPORAN KEUANGAN · TIKTOK SHOP</p>
            <h1>{businessName}</h1>
            <p className="gh-report-subtitle">
              Rekapitulasi penjualan, biaya potongan platform, dan profitabilitas
            </p>
          </div>
        </div>
        <table className="gh-report-meta">
          <tbody>
            <tr>
              <th scope="row">Periode</th>
              <td>{periodLabel}</td>
            </tr>
            <tr>
              <th scope="row">Platform</th>
              <td>TikTok Shop</td>
            </tr>
            <tr>
              <th scope="row">Mata uang</th>
              <td>IDR / Rupiah</td>
            </tr>
            <tr>
              <th scope="row">Dicetak</th>
              <td>{generatedAt}</td>
            </tr>
            <tr>
              <th scope="row">Pembaruan data</th>
              <td>{updatedAt}</td>
            </tr>
          </tbody>
        </table>
      </header>

      <div className="gh-report-grid-2">
        <Section title="TOTAL ORDER ID">
          <CountRows
            rows={[
              { label: 'Total Order ID', value: report.orders.total, strong: true },
              { label: 'Selesai', value: report.orders.completed, indent: true },
              { label: 'Dikirim', value: report.orders.shipped, indent: true },
              { label: 'Dibatalkan', value: report.orders.cancelled, indent: true },
            ]}
          />
        </Section>

        <Section title="ORDER SUBSTATUS">
          {report.orders.statuses.length === 0 ? (
            <p className="gh-report-empty">Belum ada pesanan pada periode ini.</p>
          ) : (
            <table className="gh-report-table gh-report-table-numeric">
              <tbody>
                {report.orders.statuses.map((status) => (
                  <tr key={status.name}>
                    <th scope="row">{status.name}</th>
                    <td>{formatNumber(status.count)}</td>
                    <td className="gh-report-pct">
                      {formatPercent(
                        report.orders.total ? status.count / report.orders.total : null,
                        2,
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Section>
      </div>

      <Section
        title="PENJUALAN"
        note="Omzet = Subtotal setelah diskon penjual − (Dibatalkan + Return/Refund). Persentase dihitung terhadap Subtotal setelah diskon penjual bagian Penjualan."
      >
        <AmountRows
          rows={[
            {
              label: 'SKU Subtotal Before Discount',
              value: report.sales.gross,
              pct: share(report.sales.gross),
            },
            {
              label: 'SKU Seller Discount',
              value: -report.sales.sellerDiscount,
              pct: share(-report.sales.sellerDiscount),
            },
            {
              label: 'Subtotal setelah diskon penjual',
              value: report.sales.afterSellerDiscount,
              strong: true,
              pct: share(report.sales.afterSellerDiscount),
            },
            { label: 'Dibatalkan', value: null, heading: true },
            {
              label: 'SKU Subtotal Before Discount',
              value: report.sales.cancelledGross,
              indent: true,
              pct: share(report.sales.cancelledGross),
            },
            {
              label: 'SKU Seller Discount',
              value: -report.sales.cancelledDiscount,
              indent: true,
              pct: share(-report.sales.cancelledDiscount),
            },
            {
              label: 'Subtotal setelah diskon penjual',
              value: report.sales.cancelledNet,
              indent: true,
              strong: true,
              pct: share(report.sales.cancelledNet),
            },
            { label: 'Return/Refund', value: null, heading: true },
            {
              label: 'SKU Subtotal Before Discount',
              value: report.sales.returnGross,
              indent: true,
              pct: share(report.sales.returnGross),
            },
            {
              label: 'SKU Seller Discount',
              value: -report.sales.returnDiscount,
              indent: true,
              pct: share(-report.sales.returnDiscount),
            },
            {
              label: 'Subtotal setelah diskon penjual',
              value: report.sales.returnNet,
              indent: true,
              strong: true,
              pct: share(report.sales.returnNet),
            },
            {
              label: 'Omzet',
              value: report.omzet,
              strong: true,
              pct: share(report.omzet),
            },
          ]}
        />
      </Section>

      <Section
        title={`BIAYA POTONGAN PLATFORM (41 KOMPONEN)`}
        note={feeNote}
      >
        {report.fees.hasDetail ? (
          <>
            <FeeColumns rows={feeRows} />
            <div className="gh-report-fee-total">
              <span>Total biaya potongan platform</span>
              <span>{formatRupiah(report.fees.total)}</span>
              <span className="gh-report-pct">
                {formatPercent(feeBase ? report.fees.total / feeBase : null, 2)}
              </span>
            </div>
          </>
        ) : (
          <div className="gh-report-fee-total">
            <span>Total biaya platform (alokasi per pesanan)</span>
            <span>{formatRupiah(-report.periodFees)}</span>
            <span className="gh-report-pct">
              {formatPercent(feeBase ? -report.periodFees / feeBase : null, 2)}
            </span>
          </div>
        )}
      </Section>

      <Section
        title="REVENUE"
        note="Revenue = Omzet − Total biaya potongan platform. Bukan settlement kas atau dana yang sudah dicairkan."
      >
        <div className="gh-report-revenue">
          <HighlightRow label="Omzet" value={report.omzet} />
          <HighlightRow
            label="Biaya potongan platform"
            note="(41 komponen)"
            value={report.fees.hasDetail ? report.fees.total : -report.periodFees}
          />
          <HighlightRow label="Revenue" value={report.revenue} strong />
          <p className="gh-report-note">
            Margin revenue terhadap Omzet: {formatPercent(report.revenuePct, 2)}
          </p>
        </div>
      </Section>

      <div className="gh-report-grid-2">
        <Section
          title="HARGA POKOK PENJUALAN (HPP)"
          note={
            report.hpp.hasHpp
              ? 'HPP diinput manual per produk dan dijumlahkan per kategori (KMJ/HEM/KAIN) sebagai pengurang Revenue menjadi laba kotor.'
              : 'HPP produk belum diisi, sehingga rincian KMJ/HEM/KAIN tampil Rp0. Lengkapi HPP per produk di menu Produk agar laba kotor akurat.'
          }
        >
          <AmountRows
            rows={[
              ...report.hpp.byType.map((row) => ({
                label: `HPP ${row.code} (${row.label}) · ${formatNumber(row.units)} pcs`,
                value: row.total,
              })),
              {
                label: 'Total HPP',
                value: report.hpp.total,
                strong: true,
                pct: report.hppPct,
              },
            ]}
          />
        </Section>

        <Section title="LABA KOTOR">
          <AmountRows
            rows={[
              {
                label: 'Laba kotor',
                value: report.grossProfit,
                strong: true,
                pct: report.grossMargin,
              },
            ]}
          />
        </Section>
      </div>

      <div className="gh-report-grid-2">
        <Section
          title="BIAYA OPERASIONAL MARKETING"
          note={
            report.marketing.total > 0
              ? 'Persentase total memakai Omzet. Rincian per jenis iklan (GMV Max/Video/LIVE) belum tersedia dari file invoice.'
              : 'Belum ada biaya marketing pada periode ini.'
          }
        >
          <table className="gh-report-table gh-report-table-numeric">
            <tbody>
              {report.marketing.rows.map((row) => (
                <tr key={row.label}>
                  <th scope="row">{row.label}</th>
                  <td>{formatRupiah(row.value)}</td>
                  <td className="gh-report-pct">100,00%</td>
                </tr>
              ))}
              <tr className="is-total">
                <th scope="row">Total biaya operasional marketing</th>
                <td>{formatRupiah(report.marketing.total)}</td>
                <td className="gh-report-pct">
                  {formatPercent(report.marketingPct, 2)}
                </td>
              </tr>
            </tbody>
          </table>
        </Section>

        <Section
          title="LABA BERSIH"
          note="Laba bersih operasional = laba kotor − biaya operasional marketing. Belum termasuk gaji, overhead, pajak usaha lain, dan biaya di luar marketing."
        >
          <AmountRows
            rows={[
              {
                label: 'Laba bersih operasional',
                value: report.netProfit,
                strong: true,
                pct: report.netMargin,
              },
            ]}
          />
        </Section>
      </div>

      <Section
        title="REKONSILIASI ARUS DANA"
        note={
          report.settlements.hasData
            ? `Pencairan dana TikTok = jumlah kolom "Jumlah Penyelesaian Pembayaran" pada file income_* untuk setiap Order ID periode ini (${formatNumber(
                report.settlements.coveredOrders,
              )} dari ${formatNumber(
                report.settlements.totalOrders,
              )}). Informasi rekonsiliasi; tidak memengaruhi laba.`
            : 'Informasi rekonsiliasi. File income_* belum diimpor sehingga pencairan dana TikTok belum tersedia; nilai tidak dianggap nol.'
        }
      >
        <AmountRows
          rows={[
            {
              label: 'Piutang Usaha TikTok',
              value: report.receivables,
              pct: report.receivablesPct,
            },
            {
              label: 'Pencairan Dana TikTok',
              value: report.settlements.total,
              display: report.settlements.hasData ? undefined : '-',
              pct: report.settlements.hasData ? report.settlementsPct : null,
            },
          ]}
        />
      </Section>

      <footer className="gh-report-footer">
        <span>{businessName} · Laporan Keuangan</span>
        <span>{periodLabel}</span>
        <span>Dibuat {generatedAt}</span>
      </footer>
    </article>
  );
}
