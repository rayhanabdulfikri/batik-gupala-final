import EmptyState from '../EmptyState.jsx';
import SectionCard from '../SectionCard.jsx';
import StatCard from '../StatCard.jsx';
import { useLanguage } from '../../contexts/LanguageContext.jsx';
import {
  formatDateRange,
  formatNumber,
  formatPercent,
  formatRupiah,
} from '../../utils/format.js';

const formatTimes = (value) =>
  value === null || value === undefined || !Number.isFinite(value)
    ? '-'
    : `${value.toFixed(2).replace('.', ',')}x`;

function CoverageNotice({ coverage }) {
  const { t } = useLanguage();
  const tone =
    coverage.status === 'exact'
      ? 'gh-callout-up'
      : coverage.status === 'partial'
        ? 'gh-callout-gold'
        : 'gh-callout-down';
  const label =
    coverage.status === 'exact'
      ? t('Rentang biaya iklan dan Product List sama persis')
      : t('Rentang biaya iklan dan Product List tidak sama persis');

  return (
    <div className={`gh-callout ${tone} mb-3`}>
      <strong>{label}</strong>
      <div className="small mt-1">
        <div>
          {t('Invoice biaya iklan')}:{' '}
          <strong>
            {coverage.invoiceFrom
              ? formatDateRange(coverage.invoiceFrom, coverage.invoiceTo)
              : t('belum ada')}
          </strong>{' '}
          · {formatNumber(coverage.invoiceCount)} {t('invoice')}
        </div>
        <div>
          {t('Product List')}:{' '}
          <strong>
            {coverage.productFrom
              ? formatDateRange(coverage.productFrom, coverage.productTo)
              : t('belum ada')}
          </strong>
          {coverage.reportLabel ? ` · ${coverage.reportLabel}` : ''}
        </div>
        <div>
          {t('Periode metrik yang dipakai')}:{' '}
          <strong>{formatDateRange(coverage.alignedFrom, coverage.alignedTo)}</strong>
        </div>
        {coverage.status !== 'exact' && coverage.hasOverlap && (
          <div className="mt-1">
            {t(
              'Metrik iklan dihitung pada irisan kedua rentang agar biaya iklan dan revenue memakai periode yang sama. {outside} tanggal invoice berada di luar periode Product List dan tidak dihitung.',
              { outside: formatNumber(coverage.invoiceDaysOutside) },
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function AdvertisingPerformanceTab({ advertising, selectedProductName }) {
  const { t } = useLanguage();
  const coverage = advertising?.coverage;

  const subtitle = selectedProductName
    ? `${t('Filter produk')}: ${selectedProductName}`
    : t('Biaya iklan, ROAS, MER, ACoS, dan efisiensi per produk pada periode yang sama');

  const emptyState = (title, text) => (
    <SectionCard
      id="advertising-unavailable"
      title="Advertising Performance"
      subtitle={subtitle}
    >
      <EmptyState icon="alert" title={title} text={text} />
    </SectionCard>
  );

  if (!coverage || coverage.status === 'empty') {
    return emptyState(
      t('Data biaya iklan dan Product List belum tersedia.'),
      t(
        'Impor file Invoice (Biaya Iklan) dan Product List dengan rentang tanggal yang sama agar ROAS dapat dihitung.',
      ),
    );
  }

  if (coverage.status === 'noInvoice') {
    return emptyState(
      t('Data biaya iklan belum tersedia. ROAS belum dapat dihitung.'),
      t(
        'Product List tersedia untuk {range}, tetapi belum ada invoice biaya iklan pada rentang yang sama.',
        { range: formatDateRange(coverage.productFrom, coverage.productTo) },
      ),
    );
  }

  if (coverage.status === 'noProductList') {
    return emptyState(
      t('Product List belum tersedia. ROAS belum dapat dihitung.'),
      t(
        'Invoice biaya iklan tersedia untuk {range}, tetapi belum ada Product List pada rentang yang sama.',
        { range: formatDateRange(coverage.invoiceFrom, coverage.invoiceTo) },
      ),
    );
  }

  if (coverage.status === 'none') {
    return emptyState(
      t('Rentang biaya iklan dan Product List tidak beririsan.'),
      t(
        'Invoice: {invoice}. Product List: {productList}. Impor ulang file dengan rentang tanggal yang sama agar metrik iklan dapat dihitung.',
        {
          invoice: formatDateRange(coverage.invoiceFrom, coverage.invoiceTo),
          productList: formatDateRange(coverage.productFrom, coverage.productTo),
        },
      ),
    );
  }

  if (!advertising.available) {
    return emptyState(
      t('Tidak ada invoice biaya iklan pada periode yang sama dengan Product List.'),
      t('Periode metrik: {range}. Biaya iklan yang belum tersedia tidak dianggap nol.', {
        range: formatDateRange(coverage.alignedFrom, coverage.alignedTo),
      }),
    );
  }

  return (
    <SectionCard
      id="advertising-summary"
      title="Advertising Performance"
      subtitle={`${t('Periode')}: ${formatDateRange(advertising.from, advertising.to)}`}
    >
      <CoverageNotice coverage={coverage} />

      <div className="row g-3 mb-3">
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label={t('Biaya iklan')}
            value={formatRupiah(advertising.spend)}
            hint={t('{count} invoice · total dengan pajak', {
              count: formatNumber(advertising.invoiceCount),
            })}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label="Revenue"
            value={formatRupiah(advertising.revenue)}
            hint={t('Omzet periode sama dikurangi total fee')}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label="ROAS (blended)"
            value={formatTimes(advertising.roas)}
            hint={t('Revenue ÷ biaya iklan')}
            tone={advertising.roas !== null && advertising.roas < 1 ? 'warn' : ''}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label="MER"
            value={formatTimes(advertising.mer)}
            hint={t('Omzet ÷ biaya iklan')}
          />
        </div>
      </div>

      <div className="row g-3 mb-3">
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label="ACoS"
            value={advertising.acos === null ? '-' : formatPercent(advertising.acos)}
            hint={t('Biaya iklan ÷ revenue')}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label="CPA per order"
            value={advertising.cpa === null ? '-' : formatRupiah(advertising.cpa)}
            hint={t('Biaya iklan ÷ jumlah order')}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label="Cost/Product"
            value={
              advertising.costPerProduct === null
                ? '-'
                : formatRupiah(advertising.costPerProduct)
            }
            hint={t('Biaya iklan ÷ unit terjual')}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label="Revenue/Product"
            value={
              advertising.revenuePerProduct === null
                ? '-'
                : formatRupiah(advertising.revenuePerProduct)
            }
            hint={t('Revenue ÷ unit terjual')}
          />
        </div>
      </div>

      <div className="row g-3">
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label="Net Profit/Product"
            value={
              advertising.netProfitPerProduct === null
                ? '-'
                : formatRupiah(advertising.netProfitPerProduct)
            }
            hint={t('Laba kotor dikurangi biaya iklan, per unit')}
            tone={advertising.netProfitPerProduct < 0 ? 'warn' : ''}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label={t('Laba kotor')}
            value={formatRupiah(advertising.grossProfit)}
            hint={t('Revenue dikurangi HPP')}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label={t('Laba bersih setelah iklan')}
            value={formatRupiah(advertising.netProfit)}
            hint={t('Laba kotor dikurangi biaya iklan')}
            tone={advertising.netProfit < 0 ? 'warn' : ''}
          />
        </div>
        <div className="col-12 col-sm-6 col-xl-3">
          <StatCard
            label="BEP ROAS"
            value={formatTimes(advertising.bepRoas)}
            hint={t('ROAS minimum agar iklan tidak merugi (1 ÷ margin kotor)')}
          />
        </div>
      </div>

      <p className="gh-text-micro text-muted-gh mb-0 mt-3">
        {t(
          'ROAS di sini adalah ROAS blended: revenue seluruh pesanan pada periode yang sama dibagi biaya iklan invoice, bukan revenue yang diatribusikan khusus ke iklan oleh platform. Filter produk tidak mengubah angka blended karena invoice tidak teratribusi per produk.',
        )}
      </p>
    </SectionCard>
  );
}
