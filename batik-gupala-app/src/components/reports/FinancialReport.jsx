import { useMemo } from 'react';
import InfoTip from '../InfoTip.jsx';
import { useData } from '../../contexts/DataContext.jsx';
import { getFeatureHelp } from '../../utils/featureHelp.js';
import {
  formatDateRange,
  formatDateTime,
  formatNumber,
  formatPercent,
  formatRupiah,
} from '../../utils/format.js';

const upper = (value) => String(value || '').toUpperCase();

function Section({ title, children, className = '' }) {
  return (
    <section className={`gh-report-section ${className}`.trim()}>
      <h2>
        {title}
        <InfoTip text={getFeatureHelp(title)} />
      </h2>
      {children}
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
function FeeColumns({ rows, base }) {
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
              <span className="gh-report-fee-pct">
                {formatPercent(
                  base ? (Number(row.value) || 0) / base : null,
                  2,
                )}
              </span>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

// Respons GET /api/reports/financial -> bentuk `report` yang dipakai tampilan laporan
// (sama dengan hasil buildFinancialReport di utils/metrics.js).
function toReport(data) {
  const sales = data.penjualan;
  const fees = data.biayaPlatform;
  return {
    orders: {
      total: data.pesanan.total,
      completed: data.pesanan.selesai,
      shipped: data.pesanan.dikirim,
      cancelled: data.pesanan.dibatalkan,
      returned: data.pesanan.returRefund,
      statuses: data.pesanan.perStatus.map((s) => ({ name: s.nama, count: s.jumlah })),
    },
    sales: {
      gross: sales.subtotalSebelumDiskon,
      sellerDiscount: sales.diskonPenjual,
      afterSellerDiscount: sales.setelahDiskonPenjual,
      cancelledGross: sales.dibatalkan.subtotalSebelumDiskon,
      cancelledDiscount: sales.dibatalkan.diskonPenjual,
      cancelledNet: sales.dibatalkan.setelahDiskonPenjual,
      returnGross: sales.returRefund.subtotalSebelumDiskon,
      returnDiscount: sales.returRefund.diskonPenjual,
      returnNet: sales.returRefund.setelahDiskonPenjual,
    },
    omzet: sales.omzet,
    fees: {
      hasDetail: fees.rinci,
      components: fees.komponen.map((c) => ({ label: c.label, value: c.nilai })),
      total: fees.total,
    },
    periodFees: fees.alokasiPesanan,
    revenue: data.revenue.nilai,
    hpp: {
      byType: data.hpp.perKategori.map((h) => ({
        code: h.kode,
        label: h.label,
        units: h.unit,
        total: h.total,
      })),
      total: data.hpp.total,
    },
    hppPct: data.hpp.persen,
    grossProfit: data.labaKotor.nilai,
    grossMargin: data.labaKotor.margin,
    marketing: {
      rows: data.marketing.rincian.map((m) => ({ label: m.label, value: m.nilai, pct: m.persen })),
      total: data.marketing.total,
    },
    marketingPct: data.marketing.persen,
    netProfit: data.labaBersih.nilai,
    netMargin: data.labaBersih.margin,
    receivables: data.rekonsiliasi.piutang.nilai,
    receivablesPct: data.rekonsiliasi.piutang.persen,
    settlements: {
      total: data.rekonsiliasi.pencairan.nilai,
      hasData: data.rekonsiliasi.pencairan.adaData,
    },
    settlementsPct: data.rekonsiliasi.pencairan.persen,
  };
}

// `data` = respons API laporan keuangan; `reportRange` = periode yang diminta halaman.
export default function FinancialReport({ data, reportRange }) {
  const { profile } = useData();
  const report = useMemo(() => toReport(data), [data]);

  const periodLabel = formatDateRange(
    reportRange?.from || data.periode.dari,
    reportRange?.to || data.periode.sampai,
  );
  const generatedAt = formatDateTime(new Date());
  const updatedAt = data.pembaruanData ? formatDateTime(data.pembaruanData) : '-';
  const businessName = upper(profile?.businessName || data.namaBisnis || 'Batik Gupala');

  const feeRows = report.fees.components.map((row, index) => ({
    no: index + 1,
    label: row.label,
    value: row.value,
  }));

  const feeBase = report.omzet;
  const salesBase = report.sales.afterSellerDiscount;
  const share = (value) => (salesBase ? value / salesBase : null);
  const periodFeeTotal = report.fees.hasDetail
    ? report.fees.total
    : -report.periodFees;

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
            <address className="gh-report-business">
              <p className="gh-report-business-name">
                Gupala Batik (Pekalongan)
              </p>
              <p>
                Alamat: Gg. Pembatikan No.9, Warulor, Kec. Wiradesa, Kabupaten
                Pekalongan, Jawa Tengah 51152
              </p>
            </address>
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
              { label: 'Return/Refund', value: report.orders.returned, indent: true },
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

      <Section title="PENJUALAN">
        <AmountRows
          rows={[
            {
              label: 'SKU Subtotal Before Discount',
              value: report.sales.gross,
            },
            {
              label: 'SKU Seller Discount',
              value: -report.sales.sellerDiscount,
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
            },
            {
              label: 'SKU Seller Discount',
              value: -report.sales.cancelledDiscount,
              indent: true,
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
            },
            {
              label: 'SKU Seller Discount',
              value: -report.sales.returnDiscount,
              indent: true,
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
            },
          ]}
        />
      </Section>

      <Section title="BIAYA POTONGAN PLATFORM (41 KOMPONEN)">
        {report.fees.hasDetail ? (
          <>
            <FeeColumns rows={feeRows} base={feeBase} />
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

      <Section title="REVENUE">
        <AmountRows
          rows={[
            {
              label: 'Omzet',
              value: report.omzet,
              pct: share(report.omzet),
            },
            {
              label: 'Biaya potongan platform (41 komponen)',
              value: periodFeeTotal,
              pct: share(periodFeeTotal),
            },
            {
              label: 'Revenue',
              value: report.revenue,
              strong: true,
              pct: share(report.revenue),
            },
          ]}
        />
      </Section>

      <div className="gh-report-grid-2">
        <Section title="HARGA POKOK PENJUALAN (HPP)">
          <AmountRows
            rows={[
              ...report.hpp.byType.map((row) => ({
                label: `HPP ${row.code} (${row.label}) · ${formatNumber(row.units)} pcs`,
                value: row.total,
                pct: report.revenue ? row.total / report.revenue : null,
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
        <Section title="BIAYA OPERASIONAL MARKETING">
          <table className="gh-report-table gh-report-table-numeric">
            <tbody>
              {report.marketing.rows.map((row) => (
                <tr key={row.label}>
                  <th scope="row">{row.label}</th>
                  <td>{formatRupiah(row.value)}</td>
                  <td className="gh-report-pct">
                    {formatPercent(row.pct, 2)}
                  </td>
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

        <Section title="LABA BERSIH">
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

      <Section title="REKONSILIASI ARUS DANA">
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

      <footer className="gh-report-footer" aria-hidden="true" />
    </article>
  );
}
